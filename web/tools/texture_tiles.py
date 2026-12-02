"""Make a tileable texture from a generated image and cut Wesnoth terrain
tiles from it, reusing each original tile's alpha (hex shape / transition)."""
import sys, glob, os, numpy as np, random
from PIL import Image

def seamless(img):
    a = np.asarray(img.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    sh = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    # weight: 1 at centre of original, 0 at its edges (where the seams are)
    y = np.minimum(np.arange(h), h - 1 - np.arange(h)) / (h / 2)
    x = np.minimum(np.arange(w), w - 1 - np.arange(w)) / (w / 2)
    wgt = np.clip(np.minimum.outer(y, x) * 2.2, 0, 1)[..., None]
    return Image.fromarray((a * wgt + sh * (1 - wgt)).astype(np.uint8))

def make_tiles(src, size, originals, outdir, seed=1):
    tex = seamless(Image.open(src)).resize((size, size), Image.LANCZOS)
    big = Image.new("RGB", (size * 2, size * 2))
    for i in range(2):
        for j in range(2):
            big.paste(tex, (i * size, j * size))
    rnd = random.Random(seed)
    for f in originals:
        o = Image.open(f).convert("RGBA")
        x, y = rnd.randrange(size), rnd.randrange(size)
        patch = big.crop((x, y, x + o.width, y + o.height)).convert("RGBA")
        patch.putalpha(o.getchannel("A"))
        dst = os.path.join(outdir, f)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        patch.save(dst)
    return tex
