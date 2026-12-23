/**
 * Depth around the player's own aquascape: distant planting behind it, soft
 * leaves close to the glass in front of it, and photographic enclosure walls.
 *
 * None of it is decoration for its own sake. How lush the background is follows
 * the plants (or corals) actually growing in the tank, so a bare tank looks bare
 * and a mature one looks like a slice of river or reef.
 */
import type Phaser from 'phaser';
import { clamp } from '../../core/math';
import { getDecor } from '../../data/catalog';
import type { TankState } from '../../sim/types';
import { load } from '../observe/plates';
import thicketTall from './art/thicket_tall.webp';
import frontLeft from './art/front_left.webp';
import frontRight from './art/front_right.webp';
import thicketGreen from './art/thicket_green.webp';
import thicketMixed from './art/thicket_mixed.webp';
import carpet from './art/carpet.webp';
import reefLeft from './art/reef_left.webp';
import reefRight from './art/reef_right.webp';
import wallJungle from './art/wall_jungle.webp';
import wallDesert from './art/wall_desert.webp';
import wallCork from './art/wall_cork.webp';
import wallMoss from './art/wall_moss.webp';
import wallSandstone from './art/wall_sandstone.webp';

const FILES = { thicketTall, frontLeft, frontRight, thicketGreen, thicketMixed, carpet, reefLeft, reefRight } as const;
export type SceneryArt = keyof typeof FILES;
export const WALLS: Record<string, string> = { jungle_wall: wallJungle, desert_wall: wallDesert, cork_wall: wallCork, moss_wall: wallMoss, sandstone_wall: wallSandstone };

const textureKey = (name: string) => `scenery:${name}`;

/** Loads the shared layers (and an enclosure's wall) into the texture manager. Missing art is skipped. */
export async function prepareScenery(scene: Phaser.Scene, wallId?: string): Promise<void> {
  const jobs: Array<[string, string]> = wallId ? (WALLS[wallId] ? [[wallId, WALLS[wallId]]] : []) : Object.entries(FILES);
  await Promise.all(
    jobs.map(async ([name, url]) => {
      try {
        const im = await load(url);
        const key = textureKey(name);
        if (!scene.sys?.game || scene.textures.exists(key)) return;
        const tex = scene.textures.createCanvas(key, im.width, im.height)!;
        tex.getContext().drawImage(im, 0, 0);
        tex.refresh();
        tex.setFilter(0);
      } catch {
        /* The painted fallback stays. */
      }
    }),
  );
}

export function sceneryTexture(scene: Phaser.Scene, name: SceneryArt | string): string | null {
  const key = textureKey(name);
  return scene.textures.exists(key) ? key : null;
}

/** 0 (bare) .. 1 (a jungle, or a mature reef): how much healthy plant or coral is growing in the tank. */
export function lushness(tank: Pick<TankState, 'decor' | 'floating' | 'lengthCm'> & { waterType?: string }): number {
  let cover = 0;
  if (tank.waterType === 'marine') {
    for (const d of tank.decor) {
      const def = getDecor(d.defId);
      if (def.kind === 'coral') cover += Math.min(2, d.size ?? 1) * Math.max(0, d.health) * (1 - (d.bleach ?? 0));
      else if (def.marineOnly) cover += 0.5;
    }
    return clamp(cover / (5 * Math.pow(Math.max(0.5, tank.lengthCm / 60), 0.5)) - 0.12, 0, 1);
  }
  for (const d of tank.decor) {
    const def = getDecor(d.defId);
    if (def.kind === 'plant' && !def.land) cover += Math.min(1.5, d.size ?? 1) * Math.max(0, d.health) * (def.width / 60);
  }
  for (const c of Object.values(tank.floating ?? {})) cover += c * 0.6;
  return clamp((cover / Math.pow(Math.max(0.5, tank.lengthCm / 60), 0.6)) * 0.17 - 0.06, 0, 1);
}

interface Layer {
  obj: Phaser.GameObjects.Image;
  /** Lushness at which it starts to show, and is fully there. */
  from: number;
  full: number;
  alpha: number;
  sway: number;
  phase: number;
}

export interface SceneryView {
  left: number;
  right: number;
  surface: number;
  floor: number;
  bottom: number;
}

export class Scenery {
  private back: Layer[] = [];
  private front: Layer[] = [];
  private shown = -1;
  /** Hidden while aquascaping, so the player sees exactly what they place. */
  frontVisible = true;

  constructor(private scene: Phaser.Scene, private view: SceneryView, private seed: number, private marine = false, private planted = true) {
    if (marine) this.buildReef();
    else this.build();
  }

  private add(list: Layer[], name: SceneryArt, x: number, y: number, h: number, flip: boolean, depth: number, from: number, full: number, alpha: number, originX = 0.5): void {
    const key = sceneryTexture(this.scene, name);
    if (!key) return;
    const obj = this.scene.add.image(x, y, key).setOrigin(originX, 1).setFlipX(flip).setDepth(depth).setAlpha(0);
    obj.setScale(h / obj.height);
    list.push({ obj, from, full, alpha, sway: list === this.front ? 0.012 : 0.006, phase: list.length * 1.9 + this.seed });
  }

  private build(): void {
    const { left, right, surface, floor, bottom } = this.view;
    const w = right - left;
    const h = floor - surface;
    const base = floor + (bottom - floor) * 0.1;
    const f = this.seed % 2 === 0;
    const at = (t: number) => left + w * (f ? t : 1 - t);
    // Back row: a hedge along the whole tank, taller stems at the sides, then red stems among the green.
    this.add(this.back, 'thicketGreen', at(0.44), base, h * 0.6, !f, 0.7, 0.05, 0.4, 0.95);
    this.add(this.back, 'thicketTall', at(0.1), base, h * 0.98, f, 0.68, 0.16, 0.5, 0.8);
    this.add(this.back, 'thicketMixed', at(0.6), base, h * 0.74, f, 0.66, 0.34, 0.75, 0.85);
    // Low grass creeping along the back of the bed. Hidden with the front leaves while aquascaping.
    if (this.planted) {
      const edge = floor + (bottom - floor) * 0.2;
      this.add(this.front, 'carpet', at(0.3), edge, h * 0.13, f, 4.4, 0.3, 0.6, 0.95);
      this.add(this.front, 'carpet', at(0.52), edge + 3, h * 0.1, !f, 4.41, 0.45, 0.75, 0.95);
      this.add(this.front, 'carpet', at(0.86), edge, h * 0.12, !f, 4.4, 0.55, 0.85, 0.95);
    }
    // Leaves almost touching the glass, thrown out of focus.
    this.add(this.front, 'frontLeft', left, bottom + 2, h * 0.36, false, 27.2, 0.22, 0.6, 0.96, 0);
    this.add(this.front, 'frontRight', right, bottom + 2, h * 0.46, false, 27.2, 0.42, 0.8, 0.96, 1);
  }

  private buildReef(): void {
    const { left, right, surface, floor, bottom } = this.view;
    const h = floor - surface;
    const base = floor + (bottom - floor) * 0.14;
    this.add(this.back, 'reefLeft', left, base, h * 0.86, false, 0.7, 0.12, 0.5, 0.9, 0);
    this.add(this.back, 'reefRight', right, base, h * 1.0, false, 0.7, 0.3, 0.75, 0.9, 1);
  }

  /** Call every frame. `light` 0..1, `tint` for the water's colour cast. */
  update(time: number, dt: number, lush: number, light: number, flow: number, frontAllowed: boolean): void {
    this.shown = this.shown < 0 ? lush : this.shown + (lush - this.shown) * Math.min(1, dt * 0.8);
    const c = Math.round(255 * (0.3 + 0.7 * light));
    const tint = (c << 16) | (c << 8) | c;
    for (const list of [this.back, this.front]) {
      const on = list === this.back || (this.frontVisible && frontAllowed);
      for (const l of list) {
        const want = on ? l.alpha * clamp((this.shown - l.from) / (l.full - l.from), 0, 1) : 0;
        l.obj.alpha += (want - l.obj.alpha) * Math.min(1, dt * 4);
        l.obj.setVisible(l.obj.alpha > 0.01).setTint(tint);
        if (!this.marine) l.obj.rotation = Math.sin(time * 0.7 + l.phase) * l.sway * flow;
      }
    }
  }

  destroy(): void {
    for (const l of [...this.back, ...this.front]) l.obj.destroy();
    this.back = [];
    this.front = [];
  }
}
