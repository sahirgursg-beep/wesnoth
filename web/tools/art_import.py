#!/usr/bin/env python3
"""Bring generated art into web/art, ready for the art-new package.

  art_import.py <image>... [--campaign DIR] [--target data/...] [--key auto|#RRGGBB|none]

Each <image> replaces the original game image with the same base name
(konrad-adult.png replaces .../portraits/konrad-adult.webp). --campaign
limits the search to one folder (e.g. Heir_To_The_Throne); --target gives
the original's path explicitly (one image only).

Processing, so the new picture drops in where the old one was:
  * the flat background the generator was asked for (default: detected from
    the corners) becomes transparent, with soft edges and the colour spill
    removed;
  * the figure is scaled to the height of the original's figure and placed on
    the original's canvas with the same bottom and horizontal centre;
  * saved in the original's format and size under web/art/<original path>.
The originals in data/ are never touched.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def find_original(name, campaign):
    base = os.path.splitext(os.path.basename(name))[0]
    roots = [os.path.join(REPO, "data", "campaigns", campaign)] if campaign else [os.path.join(REPO, "data")]
    hits = []
    for root in roots:
        for d, _, files in os.walk(root):
            for f in files:
                stem, ext = os.path.splitext(f)
                if stem == base and ext.lower() in (".webp", ".png", ".jpg"):
                    hits.append(os.path.relpath(os.path.join(d, f), REPO))
    return hits


def remove_background(im, key):
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    rgb, alpha = a[..., :3], a[..., 3]
    if key == "none":
        return Image.fromarray(a.astype(np.uint8), "RGBA")
    if key == "auto":
        h, w = alpha.shape
        s = max(4, min(h, w) // 40)
        # top corners only: generated figures often reach the bottom edge
        corners = np.concatenate([rgb[:s, :s].reshape(-1, 3), rgb[:s, -s:].reshape(-1, 3)])
        color = np.median(corners, axis=0)
    else:
        color = np.array([int(key[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    dist = np.sqrt(((rgb - color) ** 2).sum(axis=2))
    # fully transparent near the key colour, opaque far from it, soft between
    lo, hi = 40.0, 110.0
    new_alpha = np.clip((dist - lo) / (hi - lo), 0, 1) * 255
    alpha = np.minimum(alpha, new_alpha)
    # remove the key colour that bleeds into edge pixels
    t = (alpha / 255.0)[..., None]
    with np.errstate(divide="ignore", invalid="ignore"):
        unmixed = np.where(t > 0.05, (rgb - (1 - t) * color) / np.maximum(t, 0.05), rgb)
    rgb = np.clip(unmixed, 0, 255)
    # pull the matte 2px inward: the cel-shade outline is thick and dark, so the
    # key-tinted fringe goes away and the black line becomes the edge
    am = Image.fromarray(alpha.astype(np.uint8), "L").filter(ImageFilter.MinFilter(5))
    alpha = np.asarray(am.filter(ImageFilter.GaussianBlur(0.7))).astype(np.float32)
    out = np.dstack([rgb, alpha]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def fit(new, original):
    ow, oh = original.size
    obox = original.getchannel("A").getbbox() if original.mode == "RGBA" else None
    if not obox:
        obox = (0, 0, ow, oh)
    nbox = new.getchannel("A").getbbox()
    if not nbox:
        raise SystemExit("the new image is empty after removing the background")
    fig = new.crop(nbox)
    target_h = obox[3] - obox[1]
    scale = target_h / fig.height
    # never wider than the canvas
    scale = min(scale, ow / fig.width)
    fig = fig.resize((max(1, round(fig.width * scale)), max(1, round(fig.height * scale))), Image.LANCZOS)
    canvas = Image.new("RGBA", (ow, oh), (0, 0, 0, 0))
    cx = (obox[0] + obox[2]) / 2
    x = int(round(cx - fig.width / 2))
    x = max(0, min(ow - fig.width, x))
    y = obox[3] - fig.height
    canvas.alpha_composite(fig, (x, max(0, y)))
    return canvas


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("images", nargs="+")
    ap.add_argument("--campaign")
    ap.add_argument("--target")
    ap.add_argument("--key", default="auto")
    args = ap.parse_args()
    if args.target and len(args.images) != 1:
        sys.exit("--target needs exactly one image")
    for path in args.images:
        if args.target:
            rel = args.target
        else:
            hits = find_original(path, args.campaign)
            if len(hits) != 1:
                print("%s: %s" % (path, "no original found" if not hits else "several originals: " + ", ".join(hits)))
                continue
            rel = hits[0]
        original = Image.open(os.path.join(REPO, rel)).convert("RGBA")
        new = remove_background(Image.open(path), args.key)
        out = fit(new, original)
        dst = os.path.join(REPO, "web", "art", rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if rel.lower().endswith(".webp"):
            out.save(dst, "WEBP", quality=90, method=6)
        elif rel.lower().endswith(".jpg"):
            out.convert("RGB").save(dst, "JPEG", quality=90)
        else:
            out.save(dst, "PNG", optimize=True)
        print("%s -> web/art/%s" % (path, rel))


if __name__ == "__main__":
    main()
