/**
 * A textured strip whose corners are placed by hand each frame (a Phaser Rope
 * with its own geometry switched off). Fish bend along one and plants sway on
 * one. WebGL only: `stripsAvailable` is false on the Canvas renderer, where
 * callers keep using plain images.
 */
import Phaser from 'phaser';

export function stripsAvailable(scene: Phaser.Scene): boolean {
  return scene.game.config.renderType === Phaser.WEBGL;
}

export class Strip {
  readonly rope: Phaser.GameObjects.Rope;

  /** `along`: 'x' runs left to right through the texture, 'y' runs top to bottom. */
  constructor(scene: Phaser.Scene, key: string, readonly points: number, along: 'x' | 'y') {
    const pts = Array.from({ length: points }, (_, i) => new Phaser.Math.Vector2(i, 0));
    this.rope = scene.add.rope(0, 0, key, undefined, pts, along === 'x');
    this.rope.dirty = false;
  }

  setTexture(key: string): void {
    if (this.rope.texture.key === key) return;
    this.rope.setTexture(key);
    this.rope.updateUVs();
    this.rope.dirty = false;
  }

  /**
   * Places point i: (ax, ay) is the top (or right) edge and (bx, by) the bottom
   * (or left) edge, relative to the strip's position, with a tint for each edge.
   */
  place(i: number, ax: number, ay: number, bx: number, by: number, tintA: number, tintB: number): void {
    const v = this.rope.vertices;
    const o = i * 4;
    v[o] = ax;
    v[o + 1] = ay;
    v[o + 2] = bx;
    v[o + 3] = by;
    this.rope.colors[i * 2] = tintA;
    this.rope.colors[i * 2 + 1] = tintB;
  }

  destroy(): void {
    this.rope.destroy();
  }
}

/** Scales a colour (0xRRGGBB) by separate red, green and blue amounts. */
export function rgb(r: number, g: number, b: number): number {
  const c = (v: number) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}
