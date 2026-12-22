/** Grime on the front glass: algae film and dried marks, faded in with the tank's own state. */
import type Phaser from 'phaser';
import { Rng } from '../../core/rng';
import { makeTexture } from '../art/pixel';
import { RES } from '../res';

export function ensureGlassOverlays(s: Phaser.Scene, W: number, H: number): void {
  if (s.textures.exists('overlay-algae')) return;
    makeTexture(s, 'overlay-algae', W, H, (ctx) => {
      // Algae on the glass: a patchy green film thickest near the bottom and
      // corners, with darker spot algae dotted through it.
      const r = new Rng(77);
      const img = ctx.createImageData(W, H);
      const cell = 24 * RES;
      const gridW = Math.ceil(W / cell) + 2;
      const gridH = Math.ceil(H / cell) + 2;
      const grid = Array.from({ length: gridW * gridH }, () => r.next());
      const at = (gx: number, gy: number) => grid[Math.min(gridH - 1, gy) * gridW + Math.min(gridW - 1, gx)];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const fx = x / cell;
          const fy = y / cell;
          const xi = Math.floor(fx);
          const yi = Math.floor(fy);
          const u = fx - xi;
          const v = fy - yi;
          const su = u * u * (3 - 2 * u);
          const sv = v * v * (3 - 2 * v);
          const n = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * su + (at(xi, yi + 1) - at(xi, yi)) * sv + (at(xi, yi) - at(xi + 1, yi) - at(xi, yi + 1) + at(xi + 1, yi + 1)) * su * sv;
          const bias = (y / H) * 0.35 + Math.max(0, 1 - Math.min(x, W - x) / (W * 0.15)) * 0.3;
          const film = n * 0.7 + bias;
          if (film < 0.55) continue;
          const i = (y * W + x) * 4;
          const a = Math.min(0.5, (film - 0.55) * 1.4);
          img.data[i] = 78;
          img.data[i + 1] = 128 + Math.round(n * 30);
          img.data[i + 2] = 52;
          img.data[i + 3] = Math.round(a * 255);
        }
      }
      ctx.putImageData(img, 0, 0);
      // Spot algae: small hard green discs with a darker centre.
      for (let i = 0; i < 900; i++) {
        const x = r.range(0, W);
        const y = r.chance(0.6) ? r.range(H * 0.5, H) : r.range(0, H);
        const rad = r.range(0.4, 1.1) * RES;
        ctx.fillStyle = r.pick(['rgba(40,90,30,0.55)', 'rgba(60,110,40,0.45)']);
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    makeTexture(s, 'overlay-dirt', W, H, (ctx) => {
      const r = new Rng(91);
      // Dried spots and water marks on the glass, then soft wipe streaks.
      for (let i = 0; i < W * H * 0.006; i++) {
        ctx.fillStyle = r.pick(['rgba(120,110,80,0.2)', 'rgba(140,130,90,0.14)', 'rgba(200,200,190,0.1)']);
        ctx.beginPath();
        ctx.arc(r.range(0, W), r.range(0, H), r.range(0.3, 1.4) * RES, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < 70; i++) {
        const x = r.range(0, W);
        const y = r.range(0, H);
        const len = r.range(20, 80) * RES;
        ctx.strokeStyle = 'rgba(150,140,110,0.14)';
        ctx.lineWidth = r.range(1, 3) * RES;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < len; k += RES * 2) ctx.lineTo(x + k, y + Math.sin(k * 0.05) * 3);
        ctx.stroke();
      }
    });
}
