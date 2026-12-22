/**
 * What makes the shop feel lived in: light spilling out of the tanks, shadows
 * and small movements under everyone, little reactions people have, and the
 * arrow that shows a new player where to go. Purely visual.
 */
import Phaser from 'phaser';
import { TILE, type FloorLayout, type PropPlacement } from '../data/shopLayout';
import type { TankState } from '../sim/types';
import { makeTexture } from './art/pixel';
import { sunOf, windowsOf } from './art/shopRoom';

export type Emote = 'heart' | 'coin' | 'cross' | 'note' | 'star';

const EMOTES: Record<Emote, { rows: string[]; pal: Record<string, string> }> = {
  heart: { rows: ['.oo.oo.', 'ohrorho', 'orrrrro', '.orrro.', '..oro..', '...o...'], pal: { o: '#5a1428', r: '#f0506a', h: '#ffc0cc' } },
  coin: { rows: ['.oooo..', 'oyhyyo.', 'oyhyyo.', 'oyyyyo.', 'oyyydo.', '.oooo..'], pal: { o: '#6a4210', y: '#ffce4a', h: '#fff4b8', d: '#d8962a' } },
  cross: { rows: ['oo..oo.', 'oboobo.', '.obbo..', '.obbo..', 'oboobo.', 'oo..oo.'], pal: { o: '#2a2a48', b: '#8aa0d8' } },
  note: { rows: ['..oooo.', '..onno.', '..o..o.', '..o..o.', 'ooo.oo.', 'ono.no.'], pal: { o: '#1c4a5a', n: '#7ae0f0' } },
  star: { rows: ['...o...', '..oyo..', 'oohyhoo', '.oyyyo.', '.oyoyo.', '.oo.oo.'], pal: { o: '#7a4a10', y: '#ffd85a', h: '#fff6c8' } },
};

/** Soft round light, drawn once and tinted per use. */
function glowKey(scene: Phaser.Scene): string {
  const key = 'shop-glow';
  if (!scene.textures.exists(key)) {
    const t = scene.textures.createCanvas(key, 64, 64)!;
    const c = t.getContext();
    const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    t.refresh();
    t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
  return key;
}

function emoteKey(scene: Phaser.Scene, e: Emote): string {
  const key = `emote-${e}`;
  if (!scene.textures.exists(key)) {
    const { rows, pal } = EMOTES[e];
    makeTexture(scene, key, 7, 6, (ctx) => {
      rows.forEach((r, y) => [...r].forEach((ch, x) => {
        if (!pal[ch]) return;
        ctx.fillStyle = pal[ch];
        ctx.fillRect(x, y, 1, 1);
      }));
    });
  }
  return key;
}

interface Glow { id: string; spill: Phaser.GameObjects.Image; halo: Phaser.GameObjects.Image; seed: number }
interface Floater { img: Phaser.GameObjects.Image; age: number; life: number; x: number; y: number; drift: number }

export interface Walker { sprite: Phaser.GameObjects.Sprite; walking: boolean; seed: number }

export class ShopLife {
  private glows: Glow[] = [];
  private shadows = new Map<Phaser.GameObjects.Sprite, Phaser.GameObjects.Image>();
  private floaters: Floater[] = [];
  private puffs: Floater[] = [];
  private arrow: Phaser.GameObjects.Image;
  private t = 0;
  private sun: Phaser.GameObjects.Graphics | null = null;
  private windows: number[];
  private sunTint = 0xffe8aa;

  constructor(private scene: Phaser.Scene, layout: FloorLayout, private tank: (id: string) => TankState | undefined) {
    for (const p of layout.props) if (p.kind === 'tank' && tank(p.id)) this.addGlow(p);
    this.windows = windowsOf(layout);
    const sun = sunOf(layout);
    if (sun && this.windows.length) {
      const [r, g, b] = sun.split(',').map(Number);
      this.sunTint = (r << 16) | (g << 8) | b;
      this.sun = scene.add.graphics().setDepth(-59).setBlendMode(Phaser.BlendModes.ADD);
    }
    this.arrow = scene.add.image(0, 0, arrowKey(scene)).setOrigin(0.5, 1).setDepth(8998).setVisible(false);
  }

  private addGlow(p: PropPlacement): void {
    const key = glowKey(this.scene);
    const cx = (p.x + p.w / 2) * TILE;
    const add = Phaser.BlendModes.ADD;
    // Light on the floor in front, and a halo on the wall and glass around the tank.
    const spill = this.scene.add.image(cx, (p.y + p.h) * TILE + 5, key).setDisplaySize(p.w * TILE * 1.9, 34).setBlendMode(add).setDepth(-60);
    const halo = this.scene.add.image(cx, p.y * TILE + 11, key).setDisplaySize(p.w * TILE * 1.9, 46).setBlendMode(add).setDepth(9001);
    this.glows.push({ id: p.id, spill, halo, seed: cx * 0.37 });
  }

  /** `dark` is how dim the room is (0 day, 0.5 night). */
  update(dt: number, dark: number, people: Walker[], calm: boolean, hour: number): void {
    this.t += dt;
    this.daylight(hour);
    for (const g of this.glows) {
      const t = this.tank(g.id);
      if (!t) continue;
      const reef = t.waterType === 'marine' && (t.reef?.light ?? 'standard') !== 'standard';
      const tint = !t.lightOn ? 0x5a7cff : t.habitat ? 0xffc27a : reef ? 0x6a8cff : t.waterType === 'marine' ? 0x6ac4ff : 0x9adcf0;
      // Water light shimmers slightly; the light goes off with the tank's timer.
      const shimmer = calm ? 1 : 1 + 0.08 * Math.sin(this.t * 1.9 + g.seed) + 0.05 * Math.sin(this.t * 3.1 + g.seed * 2);
      // Moonlight mode after hours: the tanks still glow a little.
      const on = t.lightOn ? 1 : 0.7;
      g.spill.setTint(tint).setAlpha((0.16 + dark * 0.75) * on * shimmer);
      g.halo.setTint(tint).setAlpha((0.05 + dark * 0.62) * on * shimmer);
    }
    const seen = new Set<Phaser.GameObjects.Sprite>();
    for (const w of people) {
      seen.add(w.sprite);
      let s = this.shadows.get(w.sprite);
      if (!s) {
        s = this.scene.add.image(0, 0, glowKey(this.scene)).setTint(0x1a1020).setDisplaySize(15, 6);
        this.shadows.set(w.sprite, s);
      }
      s.setPosition(w.sprite.x, w.sprite.y - 0.5).setDepth(w.sprite.depth - 0.2).setAlpha(0.55).setVisible(w.sprite.visible);
      // Standing people breathe; walking ones have their own steps.
      const breath = w.walking || calm ? 0 : Math.max(0, Math.sin(this.t * 2.2 + w.seed)) * 0.035;
      w.sprite.setScale(1 - breath * 0.5, 1 + breath);
    }
    for (const [sp, sh] of this.shadows) if (!seen.has(sp)) { sh.destroy(); this.shadows.delete(sp); }
    this.floaters = this.step(this.floaters, dt, (f, k) => f.img.setPosition(f.x + Math.sin(k * 7 + f.drift) * 1.6, f.y - 14 * (1 - (1 - k) ** 2)).setAlpha(k > 0.65 ? (1 - k) / 0.35 : 1).setScale(k < 0.12 ? 0.4 + k * 5 : 1));
    this.puffs = this.step(this.puffs, dt, (f, k) => f.img.setPosition(f.x + f.drift * k, f.y - 3 * k).setAlpha(0.4 * (1 - k)).setScale(0.05 + 0.09 * k));
    if (this.arrow.visible) this.arrow.y = this.arrow.getData('y') - (calm ? 0 : Math.abs(Math.sin(this.t * 3.4)) * 5);
  }

  /** Sun through the windows, sliding across the floor as the day goes on. */
  private daylight(hour: number): void {
    const g = this.sun;
    if (!g) return;
    g.clear();
    const up = Math.max(0, Math.sin(((hour - 6.5) / 13) * Math.PI));
    if (hour < 6.5 || hour > 19.5 || up <= 0) return;
    const lean = (12.5 - hour) * 9;
    const warm = hour > 16.5 ? 0xffb070 : this.sunTint;
    for (const wx of this.windows) {
      for (const half of [-1, 1]) {
        const x = wx + (half < 0 ? -11 : 1);
        for (const [spread, a] of [[0, 0.11], [3, 0.07]] as const) {
          const top = 60;
          const bottom = 122;
          g.fillStyle(warm, a * up);
          g.fillPoints([
            { x: x - spread + lean * 0.6, y: top }, { x: x + 10 + spread + lean * 0.6, y: top },
            { x: x + 14 + spread + lean * 1.5, y: bottom + spread }, { x: x - 2 - spread + lean * 1.5, y: bottom + spread },
          ], true);
        }
      }
    }
  }

  private step(list: Floater[], dt: number, draw: (f: Floater, k: number) => void): Floater[] {
    return list.filter((f) => {
      f.age += dt;
      if (f.age < 0) return true;
      if (f.age >= f.life) {
        f.img.destroy();
        return false;
      }
      f.img.setVisible(true);
      draw(f, f.age / f.life);
      return true;
    });
  }

  /** A small reaction floating up from world position (x, y). */
  emote(e: Emote, x: number, y: number, count = 1): void {
    if (this.floaters.length > 24) return;
    for (let i = 0; i < count; i++) {
      const img = this.scene.add.image(x, y, emoteKey(this.scene, e)).setDepth(9100).setVisible(false);
      this.floaters.push({ img, age: -i * 0.12, life: 1.3, x: x + (i - (count - 1) / 2) * 5, y, drift: i * 2 });
    }
  }

  /** Dust kicked up by running feet. */
  puff(x: number, y: number): void {
    if (this.puffs.length > 10) return;
    const img = this.scene.add.image(x, y, glowKey(this.scene)).setTint(0xf4ead2).setDepth(y - 1);
    this.puffs.push({ img, age: 0, life: 0.35, x, y, drift: Math.sin(this.t * 40) * 4 });
  }

  /** Points the guide arrow at a spot, or hides it. */
  guide(at: { x: number; y: number } | null): void {
    this.arrow.setVisible(!!at);
    if (at) this.arrow.setX(at.x).setData('y', at.y);
  }

  destroy(): void {
    for (const g of this.glows) { g.spill.destroy(); g.halo.destroy(); }
    for (const s of this.shadows.values()) s.destroy();
    for (const f of [...this.floaters, ...this.puffs]) f.img.destroy();
    this.shadows.clear();
    this.glows = [];
    this.floaters = [];
    this.puffs = [];
    this.arrow.destroy();
    this.sun?.destroy();
  }
}

function arrowKey(scene: Phaser.Scene): string {
  const key = 'guide-arrow';
  if (!scene.textures.exists(key)) {
    const rows = ['...oooooo...', '...oyhhyo...', '...oyhhyo...', '...oyyyyo...', 'oooyyyyyyooo', 'oyyyyyyyyyyo', '.oyyyyyyyyo.', '..oyyyyyyo..', '...oyyyyo...', '....oyyo....', '.....oo.....'];
    const pal: Record<string, string> = { o: '#5a3408', y: '#ffc93a', h: '#fff2b0' };
    makeTexture(scene, key, 12, 11, (ctx) => rows.forEach((r, y) => [...r].forEach((ch, x) => {
      if (!pal[ch]) return;
      ctx.fillStyle = pal[ch];
      ctx.fillRect(x, y, 1, 1);
    })));
  }
  return key;
}
