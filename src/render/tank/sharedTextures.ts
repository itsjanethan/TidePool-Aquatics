/** Small textures every tank view shares: the air bubble and the older caustic pattern. */
import Phaser from 'phaser';
import { makeTexture } from '../art/pixel';
import { RES } from '../res';

export function ensureSharedTextures(s: Phaser.Scene): void {
  if (!s.textures.exists('bubble')) {
    // An air bubble seen in water: nearly clear centre, a bright refracting rim
    // (brighter below, where it focuses light from above), a window glint.
    const B = 8 * RES * 3;
    const tex = makeTexture(s, 'bubble-hd', B, B, (ctx) => {
      const r = B / 2 - 1;
      const g = ctx.createRadialGradient(B / 2, B / 2, r * 0.2, B / 2, B / 2, r);
      g.addColorStop(0, 'rgba(225,245,255,0.06)');
      g.addColorStop(0.7, 'rgba(225,245,255,0.16)');
      g.addColorStop(0.92, 'rgba(235,250,255,0.85)');
      g.addColorStop(1, 'rgba(200,230,245,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(B / 2, B / 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(B / 2, B / 2 + r * 0.55, r * 0.5, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(B / 2 - r * 0.35, B / 2 - r * 0.38, r * 0.2, r * 0.13, -0.6, 0, Math.PI * 2);
      ctx.fill();
    });
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    // Same display size as before: a frame a third of the painted size.
    tex.add('__ds', 0, 0, 0, B, B);
    makeTexture(s, 'bubble', 8 * RES, 8 * RES, (ctx) => {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(tex.getSourceImage() as HTMLCanvasElement, 0, 0, B, B, 0, 0, 8 * RES, 8 * RES);
    }).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  if (!s.textures.exists('caustics')) {
    const TW = 160 * RES;
    const TH = 80 * RES;
    makeTexture(s, 'caustics', TW, TH, (ctx) => {
      const img = ctx.createImageData(TW, TH);
      const k1 = (Math.PI * 2) / TW;
      const k2 = (Math.PI * 2) / TH;
      for (let y = 0; y < TH; y++) {
        for (let x = 0; x < TW; x++) {
          // Tileable warped interference: thin bright lines where the field crosses zero.
          const a = Math.sin(x * k1 * 3 + Math.sin(y * k2 * 2) * 1.8) + Math.sin(y * k2 * 3 + Math.sin(x * k1 * 4) * 1.6);
          const b = Math.sin((x * k1 * 5 + y * k2 * 2) + Math.cos(y * k2 * 3) * 1.2);
          const v = Math.max(0, 1 - Math.abs(a) * 2.6) * 0.75 + Math.max(0, 1 - Math.abs(b) * 3.2) * 0.45;
          const i = (y * TW + x) * 4;
          // Quantise for a pixel-art look.
          const q = Math.round(Math.min(1, v) * 4) / 4;
          img.data[i] = 255;
          img.data[i + 1] = 252;
          img.data[i + 2] = 225;
          img.data[i + 3] = q * 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    });
  }
}
