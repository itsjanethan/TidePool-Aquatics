"""Turns the 0.8.1 picture set into game art.

    python3 scripts/art/import_sheets.py <folder with the nine PNGs>

Expects backplants, frontplants, floaters, kit, junglewall, corkwall, desertwall,
flora2 and scape2 (.png). Writes src/render/tank/art/*.webp and the two decoration
sheets in src/render/observe/textures. The PNGs are about 19 MB, so they are not in
the repository; the results are. Needs Pillow and numpy.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'src/render/tank/art'
SHEETS = ROOT / 'src/render/observe/textures'
SRC = Path(sys.argv[1])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def load(name):
    a = np.asarray(Image.open(SRC / f'{name}.png').convert('RGBA')).astype(np.float32) / 255
    return a[..., :3], a[..., 3]


def bleed(rgb, a):
    """Carries solid colour out under the soft edge, so no pale or dark fringe shows in the water."""
    solid = (a > 0.9).astype(np.float32)
    out = rgb * solid[..., None]
    done = solid.copy()
    for r in (2, 5, 12, 30):
        m = Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
        c = Image.fromarray((np.clip(rgb * solid[..., None], 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
        den = np.asarray(m).astype(np.float32) / 255
        num = np.asarray(c).astype(np.float32) / 255
        fill = num / np.maximum(den, 1e-3)[..., None]
        take = (done < 0.5) & (den > 0.02)
        out[take] = fill[take]
        done[take] = 1
    out[done < 0.5] = rgb[done < 0.5]
    # Keep real detail where the picture is mostly there; use the carried colour only at the fringe.
    k = smooth(0.35, 0.95, a)[..., None]
    return rgb * k + out * (1 - k)


def save(path, rgb, a, size=None, quality=88):
    im = Image.fromarray((np.clip(np.dstack([rgb, np.clip(a, 0, 1)]), 0, 1) * 255).round().astype(np.uint8), 'RGBA')
    if size:
        im = im.resize(size, Image.LANCZOS)
    im.save(path, quality=quality, method=6, exact=True)
    print(path.name, im.size, path.stat().st_size // 1024, 'KB')


def box(a, x0, y0, x1, y1, pad=3):
    ys, xs = np.where(a[y0:y1, x0:x1] > 0.06)
    return max(0, x0 + xs.min() - pad), max(0, y0 + ys.min() - pad), min(a.shape[1], x0 + xs.max() + pad + 1), min(a.shape[0], y0 + ys.max() + pad + 1)


# --- Second look for each plant, rock and piece of wood -------------------------
for name in ('flora2', 'scape2'):
    rgb, a = load(name)
    save(SHEETS / f'{name}.webp', bleed(rgb, a), smooth(0.06, 0.96, a), quality=86)

# --- Distant thickets, seen through a tank's length of water --------------------
rgb, a = load('backplants')
rgb = bleed(rgb, a)
for name, y0, y1 in (('thicket_green', 0, 512), ('thicket_mixed', 512, 1024)):
    l, t, r, b = box(a, 0, y0, 1536, y1)
    c, m = rgb[t:b, l:r], smooth(0.2, 0.96, a[t:b, l:r])
    h, w = m.shape
    x = np.arange(w)[None, :]
    y = np.arange(h)[:, None]
    m = m * smooth(0, 90, x) * smooth(0, 90, w - x) * smooth(0, 40, h - y)
    c = np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.7))).astype(np.float32) / 255
    # Water takes the reds and the contrast first.
    c = c * np.array([0.36, 0.48, 0.5]) + np.array([0.0, 0.034, 0.046])
    save(ART / f'{name}.webp', c, m * 0.97, (1100, round(1100 * h / w)), 84)

# --- Leaves almost touching the front glass -------------------------------------
rgb, a = load('frontplants')
rgb = bleed(rgb, a)
for name, x0, x1 in (('front_left', 0, 768), ('front_right', 768, 1536)):
    l, t, r, b = box(a, x0, 0, x1, 1024)
    c, m = rgb[t:b, l:r], a[t:b, l:r]
    h, w = m.shape
    # The rim light is meant for a bright backdrop: pull it in and let the leaves fall into shade.
    m = smooth(0.3, 0.62, m)
    lum = c.mean(axis=2, keepdims=True)
    c = c * (1 - 0.45 * smooth(0.25, 0.6, lum)) * np.array([0.4, 0.5, 0.4])
    c = np.asarray(Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) / 255
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32) / 255
    save(ART / f'{name}.webp', c, m, (round(w * 0.6), round(h * 0.6)), 84)

# --- Floating plants and equipment stay as sheets; the game cuts them up --------
rgb, a = load('floaters')
rgb = bleed(rgb, a)
# Leaves catch the light above the water; the roots hang into shade and fade out.
for y0 in (0, 512):
    for x0 in (0, 512, 1024):
        l, t, r, b = box(a, x0, y0, x0 + 512, y0 + 512)
        v = ((np.arange(t, b) - t) / (b - t))[:, None]
        deep = smooth(0.12, 0.45, v)
        c = rgb[t:b, l:r]
        lum = c.mean(axis=2, keepdims=True)
        # Pale roots: most of the orange goes, then a green cast from the water around them.
        root = (c * 0.55 + lum * 0.45) * np.array([0.66, 0.8, 0.68])
        rgb[t:b, l:r] = c + (root - c) * deep[..., None]
        a[t:b, l:r] *= 1 - 0.5 * smooth(0.45, 1, v)
save(ART / 'floaters.webp', rgb, smooth(0.05, 0.9, a), (1152, 768), 86)
rgb, a = load('kit')
save(ART / 'kit.webp', bleed(rgb, a), a, (1152, 768), 88)

# --- Enclosure walls ------------------------------------------------------------
yy, xx = np.mgrid[0:822, 0:1356].astype(np.float32)
u, v = xx / 1355, yy / 821
# Lit from the lid and falling into shade at the sides and foot, so animals stand out against them.
shade = (1.08 - 0.5 * smooth(0.05, 1, v)) * (1 - 0.42 * smooth(0.45, 1.0, np.abs(u - 0.5) * 2)) * (1 - 0.3 * smooth(0.12, 0, v))
for src, name, tone in (('corkwall', 'wall_cork', (0.62, 0.57, 0.52)), ('junglewall', 'wall_moss', (0.6, 0.66, 0.62)), ('desertwall', 'wall_sandstone', (0.8, 0.76, 0.72))):
    im = Image.open(SRC / f'{src}.png').convert('RGB')
    # The back wall is 1356 x 822: trim a little height rather than stretch.
    h = round(1536 * 822 / 1356)
    im = im.crop((0, (1024 - h) // 2, 1536, (1024 - h) // 2 + h)).resize((1356, 822), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.9))
    arr = np.asarray(im).astype(np.float32) * np.array(tone) * shade[..., None]
    p = ART / f'{name}.webp'
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(p, quality=80, method=6)
    print(p.name, im.size, p.stat().st_size // 1024, 'KB')

# --- A low carpet along the back of the bed, from the foreground grass ----------
rgb, a = load('flora2')
l, t, r, b = box(a, 836, 836, 1254, 1254)
c, m = bleed(rgb, a)[t:b, l:r], smooth(0.1, 0.95, a[t:b, l:r])
h, w = m.shape
y = np.arange(h)[:, None] / h
c = c * np.array([0.62, 0.74, 0.62]) * (1.05 - 0.45 * y[..., None])
save(ART / 'carpet.webp', c, m * smooth(0, 0.16, 1 - y), quality=86)
