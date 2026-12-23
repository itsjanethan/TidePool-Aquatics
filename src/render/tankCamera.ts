/**
 * Looking closer: pinch, mouse wheel or double tap to zoom the tank view, drag
 * to look around. Select a fish while zoomed in and the view follows it.
 */
import Phaser from 'phaser';
import { clamp } from '../core/math';
import { CANVAS_H, CANVAS_W } from './res';

const MAX_ZOOM = 3.2;
const DOUBLE_TAP_MS = 380;

export class TankCamera {
  /** Times closer than the resting view (1 = whole tank). */
  zoom = 1;
  private goal = 1;
  /** World point at the centre of the view (only used when zoomed in). */
  private x = CANVAS_W / 2;
  private y = CANVAS_H / 2;
  private pinch: { dist: number; zoom: number } | null = null;
  private drag: { x: number; y: number } | null = null;
  /** Seconds before following resumes after the player looks around by hand. */
  private hands = 0;
  private lastTap = { t: -1e9, x: 0, y: 0 };

  constructor(private scene: Phaser.Scene, private allowed: () => boolean, private follow: () => { x: number; y: number } | null) {
    scene.input.addPointer(1);
    const on = scene.input;
    on.on('wheel', (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (allowed()) this.zoomTo(this.goal * Math.exp(-dy * 0.0016), p.worldX, p.worldY);
    });
    on.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!allowed()) return;
      const now = p.downTime;
      if (now - this.lastTap.t < DOUBLE_TAP_MS && Math.hypot(p.x - this.lastTap.x, p.y - this.lastTap.y) < 40) {
        this.zoomTo(this.goal > 1.3 ? 1 : 2.2, p.worldX, p.worldY);
        this.lastTap.t = -1e9;
      } else this.lastTap = { t: now, x: p.x, y: p.y };
      this.drag = { x: p.x, y: p.y };
    });
    on.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    on.on('pointerup', () => {
      this.drag = null;
      this.pinch = null;
    });
  }

  /** Changes whenever the view does, so the scene knows to refit. */
  get key(): string {
    return this.zoom === 1 ? '1' : `${this.zoom.toFixed(3)}|${this.x.toFixed(1)}|${this.y.toFixed(1)}`;
  }

  /** Zoom button: closer, closer still, then back to the whole tank. */
  step(): void {
    this.zoomTo(this.goal < 1.5 ? 1.8 : this.goal < 2.4 ? 2.8 : 1, this.zoom === 1 ? CANVAS_W / 2 : this.x, this.zoom === 1 ? CANVAS_H * 0.52 : this.y);
    this.hands = 0.2;
  }

  private zoomTo(z: number, x: number, y: number): void {
    const next = clamp(z, 1, MAX_ZOOM);
    // Keep the point under the finger or cursor where it is.
    if (this.zoom === 1) {
      this.x = this.scene.cameras.main.worldView.centerX;
      this.y = Math.min(CANVAS_H / 2, this.scene.cameras.main.worldView.centerY);
    }
    const k = 1 - this.goal / next;
    this.x += (x - this.x) * k;
    this.y += (y - this.y) * k;
    this.goal = next;
    this.hands = 1.5;
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.allowed()) return;
    const { pointer1: a, pointer2: b } = this.scene.input;
    if (a?.isDown && b?.isDown) {
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (!this.pinch) this.pinch = { dist, zoom: this.goal };
      else this.zoomTo((this.pinch.zoom * dist) / Math.max(20, this.pinch.dist), (a.worldX + b.worldX) / 2, (a.worldY + b.worldY) / 2);
      this.drag = null;
      return;
    }
    if (!this.drag || !p.isDown || this.goal <= 1.01) return;
    const cz = this.scene.cameras.main.zoom;
    this.x -= (p.x - this.drag.x) / cz;
    this.y -= (p.y - this.drag.y) / cz;
    this.drag = { x: p.x, y: p.y };
    this.hands = 3;
  }

  update(dt: number): void {
    if (!this.allowed()) this.goal = 1;
    this.zoom += (this.goal - this.zoom) * Math.min(1, dt * 10);
    if (Math.abs(this.zoom - this.goal) < 0.004) this.zoom = this.goal;
    this.hands = Math.max(0, this.hands - dt);
    const spot = this.zoom > 1.15 && this.hands <= 0 && !this.drag ? this.follow() : null;
    if (spot) {
      const k = 1 - Math.exp(-dt * 1.6);
      this.x += (spot.x - this.x) * k;
      this.y += (spot.y - this.y) * k;
    }
  }

  /**
   * The centre to show: the resting one, or the zoomed one kept inside the tank.
   * Sizes are world units at the resting zoom. `window` is the strip the tank
   * has to itself on a tall screen (top bar above it, card below), or null.
   */
  apply(rest: { x: number; y: number }, view: { w: number; h: number }, window: { top: number; h: number } | null): { x: number; y: number } {
    if (this.zoom <= 1) return rest;
    const w = view.w / this.zoom;
    const h = view.h / this.zoom;
    const inside = (v: number, lo: number, hi: number, size: number, fallback: number) => (hi - lo <= size ? fallback : clamp(v, lo + size / 2, hi - size / 2));
    this.x = inside(this.x, 0, CANVAS_W, w, rest.x);
    if (!window) {
      this.y = inside(this.y, 0, CANVAS_H, h, rest.y);
      return { x: this.x, y: this.y };
    }
    const seen = window.h / this.zoom;
    this.y = inside(this.y, 0, CANVAS_H, seen, CANVAS_H / 2);
    return { x: this.x, y: this.y - seen / 2 - window.top / this.zoom + h / 2 };
  }
}
