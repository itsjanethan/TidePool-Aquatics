/**
 * Aquarium equipment: heater, filters, lily pipe, wavemaker, skimmer, reef
 * light, water bowl, basking dome. Photographs are used once `prepareKit` has
 * loaded them; until then (or if they are missing) each part is painted as a
 * smooth, lit object at twice its display size.
 */
import type Phaser from 'phaser';
import { Rng } from '../../core/rng';
import { load } from '../observe/plates';
import kitSheet from './art/kit.webp';

type Ctx = CanvasRenderingContext2D;
type PaintedPart = 'heater' | 'internal' | 'sponge' | 'hangon' | 'intake' | 'wavemaker' | 'reeflight' | 'bowl' | 'dome';
/** Parts that exist only as photographs: nothing is drawn if the sheet is missing. */
type PhotoOnlyPart = 'lily' | 'skimmer';
export type KitPart = PaintedPart | PhotoOnlyPart;

interface Photo {
  cut: [number, number, number, number];
  size: [number, number];
}
/** Where each part sits on the sheet, and its display size in tank canvas pixels. */
const PHOTOS: Partial<Record<KitPart, Photo>> & Record<PhotoOnlyPart, Photo> = {
  heater: { cut: [107, 13, 74, 358], size: [42, 203] },
  internal: { cut: [350, 17, 164, 350], size: [66, 141] },
  sponge: { cut: [623, 13, 194, 358], size: [66, 122] },
  lily: { cut: [911, 14, 193, 355], size: [58, 107] },
  wavemaker: { cut: [12, 428, 262, 295], size: [66, 74] },
  skimmer: { cut: [326, 398, 211, 356], size: [94, 159] },
  bowl: { cut: [588, 502, 265, 147], size: [106, 59] },
  dome: { cut: [876, 427, 264, 297], size: [80, 90] },
};
let sheet: HTMLImageElement | null = null;

/** Loads the equipment photographs. Resolves to whether they are there. */
export async function prepareKit(): Promise<boolean> {
  try {
    sheet ??= await load(kitSheet);
  } catch {
    /* The painted parts stay. */
  }
  return !!sheet;
}

const photoOf = (part: KitPart): Photo | null => (sheet ? (PHOTOS[part] ?? null) : null);

/** A part's display size, in tank canvas pixels. */
export const kitSize = (part: KitPart): [number, number] => photoOf(part)?.size ?? PAINTED_SIZE[part as PaintedPart] ?? [0, 0];

const PAINTED_SIZE: Record<PaintedPart, [number, number]> = {
  heater: [22, 236], internal: [58, 150], sponge: [54, 96], hangon: [96, 52], intake: [26, 330], wavemaker: [58, 58], reeflight: [250, 20], bowl: [104, 34], dome: [84, 62],
};

/** A cylinder's shading across its width: soft highlight left of centre, dark far edge. */
function tube(c: Ctx, x: number, w: number, base: [number, number, number], alpha = 1): CanvasGradient {
  const g = c.createLinearGradient(x, 0, x + w, 0);
  const k = (m: number) => `rgba(${base.map((v) => Math.min(255, Math.round(v * m))).join(',')},${alpha})`;
  g.addColorStop(0, k(0.45));
  g.addColorStop(0.18, k(0.9));
  g.addColorStop(0.34, k(1.9));
  g.addColorStop(0.5, k(1.05));
  g.addColorStop(0.82, k(0.55));
  g.addColorStop(1, k(0.75));
  return g;
}

function round(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  // Safari before 16 has no roundRect; square corners are fine there.
  if (typeof c.roundRect === 'function') c.roundRect(x, y, w, h, r);
  else c.rect(x, y, w, h);
}

const BLACK: [number, number, number] = [38, 42, 48];

const PAINT: Record<PaintedPart, (c: Ctx, w: number, h: number) => void> = {
  heater(c, w, h) {
    const cap = h * 0.13;
    round(c, 3, cap * 0.9, w - 6, h - cap, (w - 6) / 2);
    c.fillStyle = 'rgba(190,225,232,0.16)';
    c.fill();
    // Ceramic core with its element wound round it.
    round(c, w * 0.33, cap * 1.25, w * 0.34, h * 0.7, 3);
    c.fillStyle = tube(c, w * 0.33, w * 0.34, [168, 160, 148], 0.75);
    c.fill();
    c.strokeStyle = 'rgba(150,84,48,0.8)';
    c.lineWidth = 1.3;
    for (let y = cap * 1.5; y < h * 0.8; y += 4) {
      c.beginPath();
      c.ellipse(w / 2, y, w * 0.19, 1.7, 0.12, 0, Math.PI);
      c.stroke();
    }
    // Glass: bright streak, thin far reflection, rounded foot.
    const g = c.createLinearGradient(3, 0, w - 3, 0);
    g.addColorStop(0, 'rgba(235,250,255,0.55)');
    g.addColorStop(0.12, 'rgba(235,250,255,0.08)');
    g.addColorStop(0.24, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.34, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.88, 'rgba(235,250,255,0.05)');
    g.addColorStop(1, 'rgba(235,250,255,0.45)');
    round(c, 3, cap * 0.9, w - 6, h - cap, (w - 6) / 2);
    c.fillStyle = g;
    c.fill();
    round(c, 1, 0, w - 2, cap, 5);
    c.fillStyle = tube(c, 1, w - 2, BLACK);
    c.fill();
    c.fillStyle = 'rgba(255,120,60,0.95)';
    c.fillRect(w * 0.42, cap * 0.62, w * 0.16, 3);
    // Suction-cup holder.
    round(c, 0, h * 0.68, w, 9, 3);
    c.fillStyle = tube(c, 0, w, [24, 27, 31]);
    c.fill();
  },
  internal(c, w, h) {
    round(c, 4, 6, w - 8, h - 8, 9);
    c.fillStyle = tube(c, 4, w - 8, BLACK);
    c.fill();
    round(c, 9, h * 0.32, w - 18, h * 0.6, 5);
    c.fillStyle = 'rgba(8,10,12,0.8)';
    c.fill();
    for (let y = h * 0.35; y < h * 0.9; y += 6) {
      c.fillStyle = 'rgba(112,124,134,0.5)';
      c.fillRect(12, y, w - 24, 1.6);
      c.fillStyle = 'rgba(30,60,40,0.4)';
      c.fillRect(12, y + 2, w - 24, 2.6);
    }
    round(c, w * 0.28, 0, w * 0.44, 15, 4);
    c.fillStyle = tube(c, w * 0.28, w * 0.44, [54, 60, 68]);
    c.fill();
    c.fillStyle = 'rgba(140,230,245,0.8)';
    c.fillRect(w * 0.45, h * 0.2, w * 0.1, 2);
  },
  sponge(c, w, h) {
    const rng = new Rng(9);
    round(c, 3, h * 0.2, w - 6, h * 0.72, 13);
    c.fillStyle = tube(c, 3, w - 6, [46, 48, 52]);
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 1500; i++) {
      const x = rng.range(3, w - 3);
      const y = rng.range(h * 0.2, h * 0.92);
      c.fillStyle = rng.chance(0.6) ? 'rgba(4,5,7,0.5)' : 'rgba(150,156,160,0.13)';
      c.beginPath();
      c.arc(x, y, rng.range(0.5, 1.5), 0, 7);
      c.fill();
    }
    c.restore();
    round(c, w * 0.36, 0, w * 0.28, h * 0.24, 3);
    c.fillStyle = tube(c, w * 0.36, w * 0.28, [58, 62, 68]);
    c.fill();
    round(c, 0, h * 0.9, w, h * 0.1, 4);
    c.fillStyle = tube(c, 0, w, [30, 33, 37]);
    c.fill();
  },
  hangon(c, w, h) {
    round(c, 0, 0, w, h - 6, 7);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4c535d');
    g.addColorStop(0.18, '#2b3037');
    g.addColorStop(1, '#14171b');
    c.fillStyle = g;
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.12)';
    c.fillRect(6, 4, w - 12, 2);
    const o = c.createLinearGradient(0, h - 16, 0, h);
    o.addColorStop(0, 'rgba(200,240,250,0.75)');
    o.addColorStop(1, 'rgba(200,240,250,0)');
    c.fillStyle = o;
    c.fillRect(w * 0.14, h - 16, w * 0.6, 16);
  },
  intake(c, w, h) {
    const x = w * 0.3;
    const t = w * 0.4;
    const glass = c.createLinearGradient(x, 0, x + t, 0);
    glass.addColorStop(0, 'rgba(225,246,250,0.62)');
    glass.addColorStop(0.2, 'rgba(225,246,250,0.12)');
    glass.addColorStop(0.34, 'rgba(255,255,255,0.6)');
    glass.addColorStop(0.5, 'rgba(225,246,250,0.08)');
    glass.addColorStop(1, 'rgba(225,246,250,0.5)');
    round(c, x, 0, t, h * 0.82, 4);
    c.fillStyle = glass;
    c.fill();
    round(c, w * 0.16, h * 0.79, w * 0.68, h * 0.19, 9);
    c.fillStyle = 'rgba(20,34,38,0.55)';
    c.fill();
    c.strokeStyle = 'rgba(220,245,250,0.5)';
    c.lineWidth = 1.4;
    c.stroke();
    for (let y = h * 0.815; y < h * 0.96; y += 6) {
      c.strokeStyle = 'rgba(225,246,250,0.55)';
      c.beginPath();
      c.moveTo(w * 0.24, y);
      c.lineTo(w * 0.76, y);
      c.stroke();
    }
  },
  wavemaker(c, w, h) {
    const r = w / 2 - 2;
    const g = c.createRadialGradient(w * 0.36, h * 0.32, 2, w / 2, h / 2, r);
    g.addColorStop(0, '#6b747e');
    g.addColorStop(0.45, '#2d3238');
    g.addColorStop(1, '#0f1215');
    c.fillStyle = g;
    c.beginPath();
    c.arc(w / 2, h / 2, r, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(5,7,9,0.9)';
    c.lineWidth = 2.4;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.beginPath();
      c.moveTo(w / 2 + Math.cos(a) * r * 0.3, h / 2 + Math.sin(a) * r * 0.3);
      c.lineTo(w / 2 + Math.cos(a + 0.25) * r * 0.86, h / 2 + Math.sin(a + 0.25) * r * 0.86);
      c.stroke();
    }
    c.fillStyle = '#3a4149';
    c.beginPath();
    c.arc(w / 2, h / 2, r * 0.28, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(w / 2, h / 2, r - 1, Math.PI * 1.05, Math.PI * 1.6);
    c.stroke();
  },
  reeflight(c, w, h) {
    round(c, 0, 0, w, h - 5, 5);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3a4048');
    g.addColorStop(1, '#0d0f12');
    c.fillStyle = g;
    c.fill();
    for (let i = 0; i < 24; i++) {
      const x = 10 + (i * (w - 20)) / 23;
      const blue = i % 3 !== 1;
      const l = c.createRadialGradient(x, h - 5, 0, x, h - 5, 7);
      l.addColorStop(0, blue ? 'rgba(150,175,255,1)' : 'rgba(255,255,255,1)');
      l.addColorStop(1, 'rgba(90,120,255,0)');
      c.fillStyle = l;
      c.fillRect(x - 7, h - 12, 14, 12);
    }
  },
  bowl(c, w, h) {
    const rng = new Rng(31);
    // Rough stone: an irregular dish, lit from above, with a dark wet rim.
    c.beginPath();
    c.moveTo(3, h * 0.36);
    c.bezierCurveTo(2, h * 1.04, w * 0.2, h, w * 0.5, h);
    c.bezierCurveTo(w * 0.82, h, w - 2, h * 1.02, w - 3, h * 0.36);
    c.closePath();
    const g = c.createLinearGradient(0, h * 0.2, 0, h);
    g.addColorStop(0, '#a79c8b');
    g.addColorStop(0.5, '#6f665a');
    g.addColorStop(1, '#2e2a25');
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 420; i++) {
      c.fillStyle = rng.chance(0.5) ? `rgba(24,20,16,${rng.range(0.06, 0.3)})` : `rgba(226,214,196,${rng.range(0.05, 0.22)})`;
      c.beginPath();
      c.ellipse(rng.range(0, w), rng.range(h * 0.3, h), rng.range(0.6, 3.4), rng.range(0.5, 1.7), rng.range(0, 3), 0, 7);
      c.fill();
    }
    c.restore();
    c.fillStyle = '#8d8374';
    c.beginPath();
    c.ellipse(w / 2, h * 0.36, w / 2 - 2, h * 0.28, 0, 0, 7);
    c.fill();
    c.fillStyle = '#3b3730';
    c.beginPath();
    c.ellipse(w / 2, h * 0.4, w / 2 - 8, h * 0.21, 0, 0, 7);
    c.fill();
  },
  dome(c, w, h) {
    c.beginPath();
    c.moveTo(w * 0.36, h * 0.22);
    c.bezierCurveTo(w * 0.12, h * 0.34, w * 0.02, h * 0.66, 2, h - 6);
    c.lineTo(w - 2, h - 6);
    c.bezierCurveTo(w * 0.98, h * 0.66, w * 0.88, h * 0.34, w * 0.64, h * 0.22);
    c.closePath();
    c.fillStyle = tube(c, 0, w, [62, 66, 72]);
    c.fill();
    round(c, w * 0.36, 0, w * 0.28, h * 0.26, 4);
    c.fillStyle = tube(c, w * 0.36, w * 0.28, [120, 112, 100]);
    c.fill();
    const g = c.createLinearGradient(0, h - 9, 0, h);
    g.addColorStop(0, 'rgba(255,214,140,0.95)');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    c.fillStyle = g;
    c.fillRect(5, h - 9, w - 10, 9);
  },
};

export function kitTexture(scene: Phaser.Scene, part: KitPart): string | null {
  const photo = photoOf(part);
  if (photo) {
    const key = `kit:photo:${part}`;
    if (scene.textures.exists(key)) return key;
    const [x, y, w, h] = photo.cut;
    const tex = scene.textures.createCanvas(key, w, h)!;
    tex.getContext().drawImage(sheet!, x, y, w, h, 0, 0, w, h);
    tex.refresh();
    tex.setFilter(0);
    return key;
  }
  const paint = PAINT[part as PaintedPart];
  if (!paint) return null;
  const key = `kit:${part}`;
  if (scene.textures.exists(key)) return key;
  const [w, h] = kitSize(part);
  const S = 2;
  const tex = scene.textures.createCanvas(key, w * S, h * S)!;
  const c = tex.getContext();
  c.scale(S, S);
  paint(c, w, h);
  tex.refresh();
  tex.setFilter(0);
  return key;
}

/** Adds a piece of equipment, or nothing if there is no picture of it. (x, y) is its top centre. */
export function addKit(scene: Phaser.Scene, part: KitPart, x: number, y: number, depth: number, opts: { flip?: boolean; height?: number; tint?: number } = {}): Phaser.GameObjects.Image | null {
  const key = kitTexture(scene, part);
  if (!key) return null;
  const [w, h] = kitSize(part);
  const height = opts.height ?? h;
  return scene.add
    .image(x, y, key)
    .setOrigin(0.5, 0)
    // A photograph keeps its proportions; painted tubes stretch to fit.
    .setDisplaySize(photoOf(part) ? (w * height) / h : w, height)
    .setFlipX(!!opts.flip)
    .setDepth(depth)
    .setTint(opts.tint ?? 0xffffff);
}

/** The light unit across the top of an aquarium: brushed metal with a warm LED strip under it. */
export function ensureHood(scene: Phaser.Scene, w: number, h: number): string {
  const key = `kit:hood:${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const S = 2;
  const tex = scene.textures.createCanvas(key, w * S, h * S)!;
  const c = tex.getContext();
  c.scale(S, S);
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#59636b');
  g.addColorStop(0.08, '#3a434a');
  g.addColorStop(0.55, '#1f262b');
  g.addColorStop(1, '#0c1013');
  round(c, 0, 0, w, h, 6);
  c.fillStyle = g;
  c.fill();
  const rng = new Rng(4);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = `rgba(255,255,255,${rng.range(0.004, 0.02)})`;
    c.fillRect(rng.range(0, w), rng.range(1, h * 0.7), rng.range(30, 200), 0.6);
  }
  for (let x = w * 0.3; x < w * 0.71; x += 9) {
    c.fillStyle = 'rgba(4,7,9,0.55)';
    round(c, x, h * 0.3, 5, h * 0.2, 1.5);
    c.fill();
  }
  const l = c.createLinearGradient(0, h - 6, 0, h);
  l.addColorStop(0, 'rgba(255,238,200,0.05)');
  l.addColorStop(0.5, 'rgba(255,248,226,1)');
  l.addColorStop(1, 'rgba(255,240,205,0.5)');
  c.fillStyle = l;
  round(c, w * 0.035, h - 6, w * 0.93, 5, 2.5);
  c.fill();
  tex.refresh();
  tex.setFilter(0);
  return key;
}
