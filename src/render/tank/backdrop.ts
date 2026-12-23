/** The painted backgrounds behind a tank: gradients, blurred rock, and fallback enclosure walls. */
import Phaser from 'phaser';
import { landWallPixel, paintLandWall } from '../art/enclosureArt';
import { RES } from '../res';

/** Photographic walls with no painting of their own borrow the nearest one until they load. */
const PAINTED_AS: Record<string, string> = { moss_wall: 'jungle_wall', sandstone_wall: 'desert_wall' };

export function ensureBackground(s: Phaser.Scene, id: string, W: number, height: number): string {
  const key = `tankbg4:${id}:${height}`;
  if (s.textures.exists(key)) return key;
  const waterH = height;
  const tex = s.textures.createCanvas(key, W, waterH)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(W, waterH);
  const d = img.data;
  const pal: Record<string, [string, string]> = {
    none: ['#5a8a94', '#1e3a44'],
    cork_wall: ['#5a4636', '#241a12'],
    desert_wall: ['#c8955a', '#5a3a22'],
    jungle_wall: ['#3a5a2a', '#101a0c'],
    black: ['#1a2a32', '#04070a'],
    blue: ['#3f8ccc', '#0f2e5e'],
    rocky: ['#3e5a60', '#141f24'],
  };
  const wall = paintLandWall(PAINTED_AS[id] ?? id, W, waterH, RES);
  if (wall) {
    ctx.putImageData(new ImageData(wall, W, waterH), 0, 0);
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return key;
  }
  const [top, bot] = pal[id] ?? pal.none;
  const tc = hexRgb(top);
  const bc = hexRgb(bot);
  const n2 = (x: number, y: number, seed: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const f = (a: number, b: number) => {
      let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + seed * 1442695041) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const u = x - xi;
    const v = y - yi;
    const su = u * u * (3 - 2 * u);
    const sv = v * v * (3 - 2 * v);
    const a = f(xi, yi), b = f(xi + 1, yi), c = f(xi, yi + 1), e = f(xi + 1, yi + 1);
    return a + (b - a) * su + (c - a) * sv + (a - b - c + e) * su * sv;
  };
  for (let y = 0; y < waterH; y++) {
    const t = y / waterH;
    for (let x = 0; x < W; x++) {
      // Depth gradient with a soft pool of light under the lamp and darker corners.
      const cx = (x / W - 0.5) * 2;
      const pool = Math.max(0, 1 - Math.hypot(cx * 0.8, t * 1.6)) * 0.22;
      const r = tc[0] + (bc[0] - tc[0]) * t;
      const g = tc[1] + (bc[1] - tc[1]) * t;
      const b = tc[2] + (bc[2] - tc[2]) * t;
      let k = 1 + pool - Math.abs(cx) * 0.08;
      const wall = landWallPixel(id, x, y, t, W, RES);
      if (wall) {
        if ((x + y) % 2 === 0) k += 0.012;
        const i = (y * W + x) * 4;
        d[i] = Math.min(255, wall[0] * k);
        d[i + 1] = Math.min(255, wall[1] * k);
        d[i + 2] = Math.min(255, wall[2] * k);
        d[i + 3] = 255;
        continue;
      }
      if (id === 'rocky') {
        // Out-of-focus rock wall: jittered cells, each a rounded stone lit from above.
        const cw = 70 * RES;
        const ch = 46 * RES;
        const gx = x / cw;
        const gy = (y + n2(x / (50 * RES), 0, 2) * 30 * RES) / ch;
        let d1 = 9;
        let d2 = 9;
        let id1 = 0;
        let dyc = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
          const cx2 = Math.floor(gx) + ox;
          const cy2 = Math.floor(gy) + oy;
          const px2 = cx2 + n2(cx2 * 3.1, cy2 * 1.7, 11);
          const py2 = cy2 + n2(cx2 * 1.3, cy2 * 2.9, 12);
          const dd = Math.hypot((gx - px2) * 1.2, gy - py2);
          if (dd < d1) {
            d2 = d1;
            d1 = dd;
            id1 = cx2 * 17 + cy2 * 31;
            dyc = gy - py2;
          } else if (dd < d2) d2 = dd;
        }
        const wallTop = 0.18 + n2(x / (120 * RES), 7, 13) * 0.25;
        if (t > wallTop) {
          const tone = 0.75 + n2(id1, 1, 14) * 0.3;
          const edge = Math.min(1, (d2 - d1) * 3);
          k *= tone * (0.7 + 0.3 * edge) * (1 - dyc * 0.25) * (1 - (t - wallTop) * 0.3);
        }
      } else if (id === 'none') {
        // The shop wall behind the clear glass: soft panels, out of focus.
        if (Math.floor((x / RES + 20) / 110) % 2 === 0) k *= 0.96;
        if (t < 0.08) k *= 1.08;
      } else if (id === 'blue') {
        k *= 0.94 + n2(x / (40 * RES), y / (40 * RES), 8) * 0.12;
      }
      // A whisper of grain so long gradients never band.
      k += (n2(x * 0.9, y * 0.9, 31) - 0.5) * 0.02;
      const i = (y * W + x) * 4;
      d[i] = Math.min(255, r * k);
      d[i + 1] = Math.min(255, g * k);
      d[i + 2] = Math.min(255, b * k);
      d[i + 3] = 255;
    }
  }
  // Depth of field: the back wall sits well behind the focal plane, so it is soft.
  if (id === 'rocky' || id === 'none' || id === 'blue') boxBlur(d, W, waterH, id === 'rocky' ? 2 * RES : RES, 2);
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

/** In-place separable box blur of RGBA data (radius r px, `passes` times). */
function boxBlur(d: Uint8ClampedArray, w: number, h: number, r: number, passes: number): void {
  const tmp = new Float32Array(Math.max(w, h) * 4);
  for (let p = 0; p < passes; p++) {
    for (const horizontal of [true, false]) {
      const lines = horizontal ? h : w;
      const len = horizontal ? w : h;
      for (let l = 0; l < lines; l++) {
        const idx = (k: number) => (horizontal ? l * w + k : k * w + l) * 4;
        for (let k = 0; k < len; k++) {
          let rr = 0;
          let gg = 0;
          let bb = 0;
          let n = 0;
          for (let o = -r; o <= r; o++) {
            const kk = Math.min(len - 1, Math.max(0, k + o));
            const i = idx(kk);
            rr += d[i];
            gg += d[i + 1];
            bb += d[i + 2];
            n++;
          }
          tmp[k * 4] = rr / n;
          tmp[k * 4 + 1] = gg / n;
          tmp[k * 4 + 2] = bb / n;
        }
        for (let k = 0; k < len; k++) {
          const i = idx(k);
          d[i] = tmp[k * 4];
          d[i + 1] = tmp[k * 4 + 1];
          d[i + 2] = tmp[k * 4 + 2];
        }
      }
    }
  }
}

function hexRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
