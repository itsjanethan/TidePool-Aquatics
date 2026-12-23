"""Cuts depth layers for the tank view out of the existing scene art.

    python3 scripts/art/make_layers.py

Reads planted.webp and biomes.webp in src/render/observe and writes thicket_tall,
reef_left, reef_right, wall_jungle and wall_desert in src/render/tank/art. The other
layers there come from import_sheets.py. Needs Pillow, numpy and scipy. Re-run only when the source
art changes; the results are committed.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'src/render/observe'
OUT = ROOT / 'src/render/tank/art'
OUT.mkdir(parents=True, exist_ok=True)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def load(name):
    return np.asarray(Image.open(SRC / name).convert('RGB')).astype(np.float32) / 255


def save(name, rgb, alpha, quality=88):
    # Bleed colour outward under the soft edge so filtering never shows a dark fringe.
    a = np.clip(alpha, 0, 1)
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8))
    m = Image.fromarray((a * 255).astype(np.uint8))
    pad = im.copy()
    pre = Image.composite(im, Image.new('RGB', im.size), m)
    for r in (3, 9):
        num = np.asarray(pre.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)
        den = np.asarray(m.filter(ImageFilter.GaussianBlur(r))).astype(np.float32)[..., None] / 255
        fill = np.where(den > 0.02, num / np.maximum(den, 0.02), np.asarray(pad))
        pad = Image.fromarray(np.clip(fill, 0, 255).astype(np.uint8))
    out = Image.composite(im, pad, m.point(lambda v: 255 if v > 200 else 0))
    out.putalpha(m)
    out.save(OUT / f'{name}.webp', quality=quality, method=6)
    print(name, out.size, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


def plant_key(rgb, lo=0.015, hi=0.13):
    """Alpha for foliage in front of dark teal water: water always has blue >= green."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return smooth(lo, hi, np.maximum(g - b * 0.99, (r - b) * 0.8))


planted = load('textures/planted.webp')
H, W = planted.shape[:2]


def crop(x0, y0, x1, y1):
    return planted[y0:y1, x0:x1].copy()


# --- Distant planting: the tall stems at the left ----------------------------
def distant(name, box, fade_left, fade_right, base, clear):
    """`clear` is a line (xs, ys): anything above it (driftwood, hanging roots) is left out."""
    c = crop(*box)
    h, w = c.shape[:2]
    a = plant_key(c)
    yy, xx = np.mgrid[0:h, 0:w]
    a = a * smooth(0, 26, yy - np.interp(xx, *clear))
    x = np.arange(w)[None, :]
    y = np.arange(h)[:, None]
    a = a * smooth(0, fade_left, x) * smooth(0, fade_right, w - x) * smooth(0, base, h - y)
    im = Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))
    c = np.asarray(im).astype(np.float32) / 255
    # Water between us and the back of the tank takes the reds and the contrast.
    c = c * np.array([0.6, 0.8, 0.84]) + np.array([0.0, 0.035, 0.042])
    save(name, c, a * 0.96)


distant('thicket_tall', (232, 40, 640, 520), 120, 60, 60, ([0, 60, 200, 330, 408], [285, 232, 122, 26, 0]))

# --- Enclosure walls ----------------------------------------------------------
biomes = Image.open(SRC / 'biomes.webp').convert('RGB')
bw, bh = biomes.size[0] // 2, biomes.size[1] // 2


def wall(name, box, size, tone=(1, 1, 1), blur=0.6):
    im = biomes.crop(box).resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(blur))
    arr = np.asarray(im).astype(np.float32) * np.array(tone)
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    im.save(OUT / f'{name}.webp', quality=86, method=6)
    print(name, im.size, (OUT / f'{name}.webp').stat().st_size // 1024, 'KB')


wall('wall_jungle', (2, bh + 2, bw - 2, bh * 2 - 46), (1356, 822), (1.18, 1.2, 1.12))
wall('wall_desert', (bw + 2, bh + 2, bw * 2 - 2, bh * 2 - 46), (1356, 822))

# --- Reef flanks: coral and rock in front of deep blue water -------------------
reef = np.asarray(biomes.crop((bw, 0, bw * 2, bh))).astype(np.float32) / 255


def largest(a):
    """Keeps the reef itself and drops anything floating free of it, such as the lit surface."""
    lab, n = ndimage.label(a > 0.12)
    if n < 2:
        return a
    size = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
    keep = ndimage.binary_dilation(lab == 1 + int(np.argmax(size)), iterations=3)
    return a * keep


def flank(name, box, inner_left):
    x0, y0, x1, y1 = box
    c = reef[y0:y1, x0:x1].copy()
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h, w = r.shape
    # Open water is saturated blue: red stays far below blue.
    a = smooth(0.10, 0.26, r + 0.35 * g - 0.22 * b)
    m = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    a = np.asarray(m).astype(np.float32) / 255
    x = np.arange(w)[None, :]
    a = a * (smooth(0, 40, x) if inner_left else smooth(0, 40, w - x)) * smooth(0, 24, h - np.arange(h)[:, None])
    c = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    save(name, c * np.array([0.78, 0.9, 1.0]) + np.array([0, 0.02, 0.05]), largest(a))


flank('reef_left', (0, 84, 372, bh - 4), False)
flank('reef_right', (372, 24, bw, bh - 4), True)
