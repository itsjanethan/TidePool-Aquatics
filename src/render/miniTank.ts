/**
 * The inside of a tank as seen from the shop floor. Drawn at half-pixel detail
 * so even a 30 pixel wide window shows light, depth, planting and fish that
 * read as fish. The tank view draws the same tank at full size.
 */
import type Phaser from 'phaser';
import { getBackground, getDecor, getSubstrate } from '../data/catalog';
import type { TankState } from '../sim/types';
import { hexToInt, mix } from './art/pixel';

type G = Phaser.GameObjects.Graphics;
interface Rect { x: number; y: number; w: number; h: number }

const lerpInt = (a: string, b: string, k: number): number => hexToInt(mix(a, b, k));

/** Water, back wall and light, brightest under the lamp and deeper towards the bed. */
export function drawMiniWater(g: G, r: Rect, tank: TankState, t: number): void {
  const reef = tank.waterType === 'marine' && (tank.reef?.light ?? 'standard') !== 'standard';
  const night = !tank.lightOn;
  const tone = (c: string): string => {
    let v = mix(c, '#5f9a52', Math.min(0.75, tank.algae * 0.7));
    v = mix(v, '#cdd6c6', Math.min(0.75, tank.water.cloudiness * 0.85));
    return night ? mix(v, '#081226', 0.62) : v;
  };
  const top = tone(reef ? '#4f8df0' : tank.waterType === 'marine' ? '#4aa6e2' : '#6cc4d2');
  let deep = tone(reef ? '#13277a' : tank.waterType === 'marine' ? '#155a96' : '#1c6676');
  const bg = getBackground(tank.backgroundId) as { colour?: string; color?: string };
  const back = bg.colour ?? bg.color;
  if (back) deep = mix(deep, back, 0.3);
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    const y0 = r.y + (r.h * i) / bands;
    g.fillStyle(lerpInt(top, deep, (i / (bands - 1)) ** 0.8), 1).fillRect(r.x, y0, r.w, r.h / bands + 0.5);
  }
  if (!night) {
    // Slanting shafts that drift, and a bright broken line at the surface.
    for (let i = 0; i < 3; i++) {
      const cx = r.x + r.w * (0.2 + 0.3 * i) + Math.sin(t * 0.35 + i * 2.1) * 2;
      const a = 0.09 + 0.05 * Math.sin(t * 0.8 + i * 1.7);
      g.fillStyle(0xf2fff4, a).fillTriangle(cx, r.y, cx + 3, r.y, cx - 3, r.y + r.h * 0.9);
      g.fillTriangle(cx + 3, r.y, cx + 1.5, r.y + r.h * 0.9, cx - 3, r.y + r.h * 0.9);
    }
  }
  g.fillStyle(0xffffff, night ? 0.12 : 0.5).fillRect(r.x, r.y, r.w, 0.5);
  if (!night) for (let i = 0; i < r.w; i += 3) g.fillStyle(0xffffff, 0.25 + 0.25 * Math.sin(t * 2 + i * 1.3)).fillRect(r.x + i, r.y + 0.5, 1.5, 0.5);
}

/** The bed, then rock, wood, corals and plants from back to front. */
export function drawMiniScape(g: G, r: Rect, tank: TankState, t: number): void {
  const night = tank.lightOn ? 0 : 0.6;
  const dark = (c: string, k = 0): number => lerpInt(mix(c, '#0a1a2c', k), '#081226', night);
  const sub = getSubstrate(tank.substrateId);
  const floor = r.y + r.h;
  const bedAt = (x: number): number => floor - 2.2 - 0.7 * Math.sin(x * 0.21 + r.x);
  for (let i = 0; i < r.w; i += 1.5) {
    const y = bedAt(i);
    g.fillStyle(dark(sub.colourA ?? sub.colourB, 0.05), 1).fillRect(r.x + i, y, 1.5, floor - y);
    g.fillStyle(dark(mix(sub.colourA ?? sub.colourB, '#ffffff', 0.28)), 1).fillRect(r.x + i, y, 1.5, 0.5);
    if ((i * 7) % 4 < 1.5) g.fillStyle(dark(sub.colourB, 0.2), 1).fillRect(r.x + i + 0.5, y + 1, 0.5, 0.5);
  }
  for (const d of [...tank.decor].sort((a, b) => a.layer - b.layer)) {
    const def = getDecor(d.defId);
    const depth = d.layer === 0 ? 0.32 : d.layer === 1 ? 0.12 : 0;
    const cx = r.x + 2 + d.x * (r.w - 4);
    const by = bedAt(cx - r.x) + (d.layer - 1) * 0.6;
    if (def.kind === 'plant') {
      const tall = Math.max(3, Math.min(r.h - 3, (def.height / 9) * Math.min(1.2, 0.5 + (d.size ?? 1) * 0.5)));
      const red = /rotala|ludwigia|alternanthera/.test(def.id);
      const leaf = red ? '#b8503e' : '#3f9a45';
      const stems = tall > 6 ? 5 : 4;
      for (let k = 0; k < stems; k++) {
        const h = tall * (1 - 0.13 * Math.abs(k - (stems - 1) / 2));
        for (let j = 0; j < h; j += 1) {
          // Tips move most, a little after the base.
          const lean = (k - (stems - 1) / 2) * (0.9 + (j / h) * 0.9) + Math.sin(t * 1.5 + d.x * 10 + k - j * 0.25) * 0.9 * (j / h);
          g.fillStyle(dark(mix(leaf, red ? '#ffb09a' : '#a6e070', (j / h) * 0.55), depth), 1).fillRect(cx + lean, by - j - 1, j % 2 ? 1 : 0.8, 1);
        }
      }
      continue;
    }
    if (def.kind === 'coral' && def.coral) {
      const bleach = (d.bleach ?? 0) * 0.85;
      const y = floor - (d.layer === 0 ? 8.5 : d.layer === 1 ? 6 : 3);
      const s = 0.8 + Math.min(1.4, d.size) * 0.6;
      g.fillStyle(dark(mix(def.coral.colours.base, '#f4f2ee', bleach), depth), 1).fillEllipse(cx, y, 4.4 * s, 2.6 * s);
      for (let k = -1; k <= 1; k++) g.fillStyle(dark(mix(def.coral.colours.tip, '#f4f2ee', bleach)), 1).fillRect(cx + k * 1.3 * s + Math.sin(t * 1.8 + d.x * 20 + k) * 0.3, y - 1.7 * s, 0.9, 1.1 * s);
      continue;
    }
    const wood = def.kind === 'wood';
    const base = def.id === 'live_rock' ? '#a88f86' : wood ? '#7a5636' : def.art === 'slate' ? '#5c616c' : '#7d7d80';
    if (wood) {
      for (let k = 0; k < 9; k++) g.fillStyle(dark(mix(base, '#e0b888', k / 26), depth), 1).fillRect(cx - 4 + k, by - 0.6 - Math.sin(k * 0.42) * 3.4, 1.4, 1.3);
      for (let k = 0; k < 4; k++) g.fillStyle(dark(base, depth), 1).fillRect(cx + 1 + k * 0.7, by - 3.4 - k, 0.9, 1.2);
    } else {
      g.fillStyle(dark(base, depth + 0.18), 1).fillEllipse(cx, by - 0.6, 8, 4.6);
      g.fillStyle(dark(mix(base, '#ffffff', 0.2), depth), 1).fillEllipse(cx - 0.8, by - 1.5, 5, 2.2);
      if (def.id === 'live_rock') g.fillStyle(dark('#c45a9a', depth), 1).fillEllipse(cx + 1, by - 2.2, 3, 1);
      if (def.cave) g.fillStyle(0x0c1016, 0.85).fillEllipse(cx + 0.8, by, 2.6, 1.6);
    }
  }
}

export interface MiniFish { vx: number; len: number; tall: number; colour: number; accent: number; phase: number }

/** A tiny fish: tapered body, pale back, beating tail and an eye. */
export function drawMiniFish(g: G, x: number, y: number, f: MiniFish, t: number): void {
  const face = f.vx >= 0 ? 1 : -1;
  // Turning fish are seen end-on, so they shorten with speed.
  const turn = Math.min(1, Math.abs(f.vx) / 2.2);
  const len = f.len * (0.45 + 0.55 * turn);
  const h = Math.max(0.9, f.len * f.tall);
  const wag = Math.sin(t * (5 + Math.abs(f.vx)) + f.phase) * h * 0.4;
  const tail = x - face * len * 0.5;
  g.fillStyle(f.colour, 0.85).fillTriangle(tail + face * 0.4, y, tail - face * len * 0.32, y - h * 0.5 + wag, tail - face * len * 0.32, y + h * 0.5 + wag);
  g.fillStyle(f.colour, 1).fillEllipse(x, y, len, h);
  g.fillStyle(f.accent, 0.8).fillEllipse(x + face * len * 0.06, y - h * 0.2, len * 0.62, h * 0.32);
  g.fillStyle(0x10141c, 1).fillRect(x + face * len * 0.32 - 0.25, y - h * 0.18, 0.5, 0.5);
}
