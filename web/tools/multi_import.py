#!/usr/bin/env python3
"""Replace a multi-piece terrain object (e.g. mountains/basic_range3_1..5,
all on one shared canvas) with one generated picture.

The picture is keyed (as obj_import), fitted to the bounding box of the
union of the original pieces, and split back into pieces: every pixel goes to
the piece whose original shape is nearest.

usage: multi_import.py <picture> <outdir> <piece.png>... [--crop N] [--scale K] [--flip]
"""
import argparse, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(__file__))
from obj_import import key_out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("picture"); ap.add_argument("outdir"); ap.add_argument("pieces", nargs="+")
    ap.add_argument("--crop", type=int, default=0)
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--flip", action="store_true")
    a = ap.parse_args()
    pic = Image.open(a.picture)
    if a.crop:
        pic = pic.crop((0, 0, a.crop, a.crop))
    obj = key_out(pic)
    obj = obj.crop(obj.getbbox())
    if a.flip:
        obj = obj.transpose(Image.FLIP_LEFT_RIGHT)
    origs = [Image.open(p).convert("RGBA") for p in a.pieces]
    size = origs[0].size
    alphas = np.stack([np.asarray(o.getchannel("A")) > 20 for o in origs])
    union = alphas.any(0)
    ys, xs = np.nonzero(union)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    kx, ky = (x1 - x0) / obj.width, (y1 - y0) / obj.height
    k = min(kx, ky) * a.scale
    obj = obj.resize((max(1, round(obj.width * k)), max(1, round(obj.height * k))), Image.LANCZOS)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.alpha_composite(obj, (max(0, (x0 + x1) // 2 - obj.width // 2), max(0, y1 - obj.height)))
    # nearest original piece for every pixel
    dists = np.stack([ndimage.distance_transform_edt(~al) for al in alphas])
    owner = dists.argmin(0)
    arr = np.asarray(canvas)
    os.makedirs(a.outdir, exist_ok=True)
    for i, p in enumerate(a.pieces):
        piece = arr.copy()
        piece[owner != i, 3] = 0
        Image.fromarray(piece, "RGBA").save(os.path.join(a.outdir, os.path.basename(p)))
        print(os.path.join(a.outdir, os.path.basename(p)))


if __name__ == "__main__":
    main()
