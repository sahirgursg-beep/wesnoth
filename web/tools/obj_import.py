#!/usr/bin/env python3
"""Turn a generated object picture (on a flat magenta/green/cyan key) into a
Wesnoth terrain overlay of the same canvas as the original image.

The key colour becomes transparent; darker pixels of the key's hue (the soft
shadow the generator paints under objects) become a semi-transparent black
shadow. The object is scaled to the original's opaque bounding box (by height
unless --by width) and placed bottom-centred on it.

usage: obj_import.py <picture> <original.png> <out.png> [--scale 1.0] [--flip]
"""
import argparse
import numpy as np
from PIL import Image, ImageFilter


def key_out(img):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    s = max(4, min(h, w) // 40)
    key = np.median(np.concatenate([a[:s, :s].reshape(-1, 3), a[:s, -s:].reshape(-1, 3)]), 0)
    kn = key / (np.linalg.norm(key) + 1e-6)
    v = np.linalg.norm(a, axis=2) + 1e-6
    cos = (a @ kn) / v                     # 1 where the colour has the key's hue
    bright = (a @ kn) / (np.linalg.norm(key) + 1e-6)   # 1 at full key, <1 in its shadow
    keyness = np.clip((cos - 0.93) / 0.05, 0, 1)        # hue match
    obj_alpha = 1 - keyness
    # shadow: key hue but darker than the key
    shadow = keyness * np.clip((1 - bright) * 1.6, 0, 0.75)
    alpha = np.clip(obj_alpha + shadow, 0, 1)
    rgb = np.where(obj_alpha[..., None] > 0.02,
                   (a - (1 - obj_alpha[..., None]) * key) / np.maximum(obj_alpha[..., None], 0.02), 0)
    # pixels that are only shadow are black
    rgb = np.where((shadow > obj_alpha)[..., None], 0, np.clip(rgb, 0, 255))
    out = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), "RGBA")
    # choke a hair to lose the key fringe
    al = out.getchannel("A").filter(ImageFilter.MinFilter(3))
    out.putalpha(al)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("picture"); ap.add_argument("original"); ap.add_argument("out")
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--flip", action="store_true")
    ap.add_argument("--by", choices=["height", "width"], default="height")
    ap.add_argument("--crop", type=int, default=0, help="square crop of the screenshot first")
    a = ap.parse_args()
    pic = Image.open(a.picture)
    if a.crop:
        pic = pic.crop((0, 0, a.crop, a.crop))
    obj = key_out(pic)
    obj = obj.crop(obj.getbbox())
    if a.flip:
        obj = obj.transpose(Image.FLIP_LEFT_RIGHT)
    orig = Image.open(a.original).convert("RGBA")
    x0, y0, x1, y1 = orig.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
    if a.by == "height":
        k = (y1 - y0) / obj.height
    else:
        k = (x1 - x0) / obj.width
    k *= a.scale
    obj = obj.resize((max(1, round(obj.width * k)), max(1, round(obj.height * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", orig.size, (0, 0, 0, 0))
    cx = (x0 + x1) // 2
    canvas.alpha_composite(obj, (max(0, cx - obj.width // 2), max(0, y1 - obj.height)))
    canvas.save(a.out)
    print(a.out, orig.size, obj.size)


if __name__ == "__main__":
    main()
