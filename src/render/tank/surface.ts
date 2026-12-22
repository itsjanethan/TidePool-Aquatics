/** The waterline: a smooth moving meniscus, its bright underside, and any scum film. */
import type Phaser from 'phaser';
import { RES } from '../res';

export interface SurfaceLook {
  left: number;
  right: number;
  /** Resting height of the waterline. */
  y: number;
  /** Dark air gap above the water, from this y; null in a paludarium's pool. */
  airTop: number | null;
  time: number;
  /** Wave height multiplier (flow, reduced motion). */
  amp: number;
  /** 0..1 lights. */
  lit: number;
  /** 0..1 protein film. */
  film: number;
}

/** Height of the water at x: three waves of different length so it never visibly repeats. */
export function waveAt(x: number, time: number, amp: number): number {
  return (Math.sin(x * 0.012 + time * 1.6) * 1.1 + Math.sin(x * 0.0052 - time * 0.9) + Math.sin(x * 0.031 + time * 2.3) * 0.35) * RES * amp;
}

export function drawSurface(g: Phaser.GameObjects.Graphics, s: SurfaceLook): void {
  const y0 = s.y;
  const mix = (on: number, off: number) => off + (on - off) * s.lit;
  if (s.airTop !== null) g.fillStyle(0x0b1218, 0.6).fillRect(s.left, s.airTop, s.right - s.left, y0 - s.airTop);
  const step = 7 * RES;
  const n = Math.ceil((s.right - s.left) / step);
  const at = (i: number) => {
    const x = Math.min(s.right, s.left + i * step);
    return { x, y: y0 + waveAt(x, s.time, s.amp) };
  };
  const line = (width: number, colour: number, alpha: number, dy: number) => {
    g.lineStyle(width, colour, alpha).beginPath();
    for (let i = 0; i <= n; i++) {
      const p = at(i);
      if (i === 0) g.moveTo(p.x, p.y + dy);
      else g.lineTo(p.x, p.y + dy);
    }
    g.strokePath();
  };
  // Soft underside glow, then the bright meniscus, then a thin highlight on top.
  line(9 * RES, 0x9fd8ee, mix(0.05, 0.02), 5 * RES);
  line(4 * RES, 0xbfeaf4, mix(0.1, 0.03), 2.4 * RES);
  line(1.6 * RES, 0xd8f4ff, mix(0.5, 0.18), 0.4 * RES);
  line(0.7 * RES, 0xffffff, mix(0.55, 0.16), -0.4 * RES);
  // Glints ride the crests.
  for (let i = 1; i < n; i++) {
    const p = at(i);
    const crest = Math.sin(p.x * 0.04 - s.time * 1.2) * Math.sin(p.x * 0.013 + s.time * 0.7);
    if (crest > 0.72) g.fillStyle(0xffffff, (crest - 0.72) * 2.4 * mix(1, 0.2)).fillEllipse(p.x, p.y, 7 * RES, 1.4 * RES);
  }
  if (s.film > 0.02) {
    for (let i = 0; i < n; i++) {
      const p = at(i);
      const k = Math.sin(p.x * 0.021 + s.time * 0.15) + Math.sin(p.x * 0.047 - s.time * 0.1);
      if (k < 0.4 - s.film) continue;
      g.fillStyle([0xc8b8e8, 0xb8e0d0, 0xe8d8a8][i % 3], s.film * 0.3 * (0.4 + 0.6 * s.lit)).fillEllipse(p.x + step / 2, p.y + RES, step * 1.3, 1.8 * RES);
    }
  }
}
