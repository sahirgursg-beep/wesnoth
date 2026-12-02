"""'Vivid' restyle for Wesnoth terrain: keeps the painted detail, adds life.
Per-pixel colour work (seam-safe) plus a small-radius sharpen."""
import sys, numpy as np, cv2
from PIL import Image

def restyle(im, vib=0.45, contrast=0.22, warm=0.06, sharpen=0.6, outline=False):
    a = np.asarray(im.convert("RGBA")).astype(np.float32)
    alpha = a[..., 3]
    rgb = a[..., :3] / 255.0
    # small-radius unsharp mask for crisper detail
    if sharpen:
        blur = cv2.GaussianBlur(rgb, (0, 0), 1.0)
        rgb = np.clip(rgb + sharpen * (rgb - blur), 0, 1)
    # S-curve contrast around mid grey
    rgb = np.clip(rgb + contrast * (rgb - 0.5) * (1 - np.abs(rgb - 0.5) * 2) * 2, 0, 1)
    # vibrance: boost low-saturation colours more than saturated ones
    mx, mn = rgb.max(2, keepdims=True), rgb.min(2, keepdims=True)
    sat = mx - mn
    mean = rgb.mean(2, keepdims=True)
    rgb = np.clip(mean + (rgb - mean) * (1 + vib * (1 - sat)), 0, 1)
    # warm sunlight on highlights, cooler shadows
    lum = (0.3 * rgb[..., :1] + 0.59 * rgb[..., 1:2] + 0.11 * rgb[..., 2:])
    tint = np.concatenate([lum - 0.5] * 3, 2) * np.array([1.0, 0.45, -0.8]) * warm * 2
    rgb = np.clip(rgb + tint, 0, 1)
    out = rgb * 255
    if outline and alpha.min() < 10 and (alpha > 128).mean() < 0.55:
        m = (alpha > 128).astype(np.uint8)
        edge = (m - cv2.erode(m, np.ones((3, 3), np.uint8))).astype(bool)
        out[edge] *= 0.45
    return Image.fromarray(np.dstack([out, alpha]).astype(np.uint8), "RGBA")

if __name__ == "__main__":
    for src, dst in zip(sys.argv[1::2], sys.argv[2::2]):
        restyle(Image.open(src)).save(dst)
