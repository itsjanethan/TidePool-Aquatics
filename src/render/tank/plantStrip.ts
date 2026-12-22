/**
 * One photographic plant that bends in the current. The picture is drawn on a
 * vertical strip rooted in the bed; a darker, smaller copy behind it gives the
 * clump some volume and keeps two plants of the same species from looking alike.
 */
import type Phaser from 'phaser';
import { rgb, Strip } from '../strip';
import { plantBend, STEM } from '../swim';

/** How freely each species moves: ribbon leaves stream, anubias barely stirs. */
const LIMP: Record<string, number> = {
  vallisneria: 1.7, hornwort: 1.15, rotala: 1, amazon_sword: 0.6, java_fern: 0.55, cryptocoryne: 0.5, anubias: 0.22, java_moss: 0.16,
  bromeliad: 0.12, boston_fern: 0.3, pothos: 0.25,
};

export interface PlantSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  flip: boolean;
  depth: number;
}

interface Copy {
  strip: Strip;
  dx: number;
  k: number;
  flip: boolean;
  shade: number;
  phase: number;
}

export class PlantStrip {
  private copies: Copy[] = [];
  private limp: number;
  /** Wake of passing fish, decaying (-1..1). */
  push = 0;

  constructor(scene: Phaser.Scene, key: string, id: string, readonly spot: PlantSpot, seed: number) {
    this.limp = LIMP[id] ?? 0.6;
    const r = (n: number) => ((seed >>> n) & 255) / 255;
    const side = r(3) > 0.5 ? 1 : -1;
    const low = id === 'java_moss';
    const make = (dx: number, k: number, flip: boolean, shade: number, depth: number, phase: number) => {
      const strip = new Strip(scene, key, STEM, 'y');
      strip.rope.setPosition(spot.x + dx, spot.y).setDepth(depth);
      this.copies.push({ strip, dx, k, flip, shade, phase });
    };
    make(side * spot.w * (low ? 0.42 : 0.24), 0.78 + r(6) * 0.12, !spot.flip, 0.62, spot.depth - 0.05, 2.1);
    make(0, 1, spot.flip, 1, spot.depth, 0);
  }

  /** `tint` is the plant's own colour (health), `light` 0..1 at the crown. */
  update(time: number, dt: number, flow: number, tint: [number, number, number], light: number, alpha: number): void {
    this.push += (0 - this.push) * Math.min(1, dt * 1.6);
    const { x, w, h } = this.spot;
    for (const c of this.copies) {
      const H = h * c.k;
      const W = (w * c.k) / 2;
      for (let i = 0; i < STEM; i++) {
        const v = 1 - i / (STEM - 1);
        const bend = plantBend(v, time + c.phase, x + c.dx, flow, this.limp, this.push) * H;
        const y = -H * v * (1 - Math.min(0.12, Math.abs(bend / H) * 0.18));
        // Bright crown, shaded base; the copy behind is dimmer throughout.
        const k = c.shade * light * (0.5 + 0.55 * v);
        const col = rgb(tint[0] * k * (0.94 + 0.08 * v), tint[1] * k, tint[2] * k * (1.06 - 0.1 * v));
        const l = bend - W;
        const r = bend + W;
        c.strip.place(i, c.flip ? l : r, y, c.flip ? r : l, y, col, col);
      }
      c.strip.rope.setAlpha(alpha);
    }
  }

  destroy(): void {
    for (const c of this.copies) c.strip.destroy();
    this.copies = [];
  }
}
