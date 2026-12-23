/**
 * Aquarium inspection view. Renders the persistent fish of one tank in
 * detail. Game time keeps running while viewing.
 */
import Phaser from 'phaser';
import { controller } from '../../game/GameController';
import { eat } from '../../sim/fish';
import { feedTank } from '../../sim/tank';
import { enclosureFeeder, isEnclosure, isLandOnly, isPaludarium } from '../../sim/terrarium';
import { AMMONIA_PER_FOOD_EATEN } from '../../sim/water';
import { TankRenderer } from '../tankRenderer';
import { TankViewScreen } from '../../ui/screens/tankView';
import { AquascapeScreen } from '../../ui/screens/aquascape';
import { CANVAS_H, CANVAS_W } from '../res';
import { TankCamera } from '../tankCamera';
import { view } from '../view';

export class TankScene extends Phaser.Scene {
  tankRenderer!: TankRenderer;
  tankId = '';
  private overlay: TankViewScreen | null = null;

  constructor() {
    super('Tank');
  }

  init(data: { tankId: string; mode?: 'view' | 'aquascape' }): void {
    this.tankId = data.tankId;
    this.registry.set('tankMode', data.mode ?? 'view');
  }

  create(): void {
    const c = controller;
    const tank = c.state.tanks[this.tankId];
    tank.viewActive = true;
    this.tankRenderer = new TankRenderer(this, () => controller.state, this.tankId, {
      onEat: (fish, units) => {
        // Idle Mode: hunger and water are frozen; fish only mime eating.
        if (controller.idle) return 0;
        const t = controller.state.tanks[this.tankId];
        const took = eat(fish, units);
        t.food = Math.max(0, t.food - took);
        // Land-only enclosures have no water to foul.
        if (!isLandOnly(t)) t.water.ammonia += (took * AMMONIA_PER_FOOD_EATEN) / t.litres;
        return took;
      },
      onSelect: () => this.overlay?.refreshFish(),
    });
    // A tap that misses every sprite selects the nearest animal within about a fingertip (26 CSS px).
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length || this.tankRenderer.editing) return;
      if (!this.tankRenderer.selectNearest(p.worldX, p.worldY, (26 * view.k) / this.cameras.main.zoom)) this.tankRenderer.tapGlass(p.worldX, p.worldY);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.tankRenderer.attract(p.worldX, p.worldY));
    this.look = new TankCamera(this, () => !this.tankRenderer.editing, () => this.tankRenderer.selectedSpot());
    // Show any leftover food already in the water as settled pellets.
    this.overlay = new TankViewScreen(c, this);
    c.ui.push(this.overlay);
    // Immersive on touch devices: the tank view has its own buttons, so the
    // d-pad and action buttons step aside and the tank gets the whole screen.
    c.layout?.setControls('minimal');
    this.fit();
    c.hud.show(false);
    c.hud.setPrompt(null);
    // The overlay screen sits on the UI stack and receives all input.
    c.worldInput = null;
    if (this.registry.get('tankMode') === 'aquascape') this.openAquascape();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      const t = controller.sim ? controller.state.tanks[this.tankId] : null;
      if (t) t.viewActive = false;
      if (controller.inGame) controller.hud.show(true);
      controller.layout?.setControls('full');
      this.lastFit = '';
      this.tankRenderer.destroy();
      if (this.overlay) controller.ui.remove(this.overlay);
      this.overlay = null;
    });
  }

  openAquascape(): void {
    const blocked = controller.lockReason('aquascape');
    if (blocked) {
      controller.ui.toast(blocked, 'warn');
      return;
    }
    controller.ui.push(new AquascapeScreen(controller, this));
  }

  feed(amount: 'light' | 'normal' | 'heavy'): void {
    const c = controller;
    const blocked = c.lockReason('maintenance');
    if (blocked) {
      c.ui.toast(blocked, 'warn');
      return;
    }
    const t = c.state.tanks[this.tankId];
    const before = t.food;
    const res = c.perform(feedTank(c.state, t, amount), true);
    if (res.ok) {
      const added = Math.max(0, t.food - before);
      if (!isEnclosure(t)) this.tankRenderer.dropFood(added);
      else {
        // Food left loose (insects on land, flakes in a paludarium pool) carries its units;
        // hungry land animals ate straight away in the sim, so show a cosmetic handful too.
        if (added > 0.01) this.tankRenderer.dropFood(added);
        if (enclosureFeeder(c.state, t) && (isPaludarium(t) || added <= 0.01)) this.tankRenderer.dropFeeders(6);
      }
      c.ui.toast(res.message, 'good', 2000);
    }
  }

  exit(): void {
    controller.closeTankView();
  }

  private lastFit = '';
  private look!: TankCamera;

  /** The zoom button. */
  zoomStep(): void {
    this.look.step();
  }

  /**
   * Fits the tank to the canvas. Landscape: as large as fits, centred.
   * Portrait: full width under the top bar, so the fish card and buttons sit
   * below the tank instead of over it. Publishes --tank-top / --tank-bottom
   * (CSS px) for the overlay layout.
   */
  fit(): void {
    const cam = this.cameras.main;
    const cw = this.scale.width;
    const ch = this.scale.height;
    const k = view.k;
    const ui = document.querySelector('.tank-view-ui');
    const topPx = ((ui?.querySelector('.tv-top') as HTMLElement | null)?.offsetHeight ?? 0) * k;
    const barCss = (ui?.querySelector('.tv-bar') as HTMLElement | null)?.offsetHeight ?? 0;
    const portrait = ch > cw * 1.05;
    // While decorating on a wide screen the list stands beside the tank, not over it.
    const side = !portrait && this.tankRenderer.editing ? (document.querySelector('.aquascape-ui') as HTMLElement | null)?.dataset.side : undefined;
    const sidePx = side ? Number(side) * k : 0;
    const key = `${cw}x${ch}|${k}|${topPx}|${barCss}|${portrait}|${sidePx}|${this.look.key}`;
    if (key === this.lastFit) return;
    this.lastFit = key;
    if (cam.width !== cw || cam.height !== ch) cam.setSize(cw, ch);
    let z: number;
    let top: number;
    if (portrait) {
      z = Math.min(cw / CANVAS_W, (ch - topPx) / CANVAS_H);
      top = -topPx / z;
    } else {
      z = Math.min((cw - sidePx) / CANVAS_W, ch / CANVAS_H);
      top = CANVAS_H / 2 - ch / (2 * z);
    }
    // Zoom and pan (pinch, wheel, drag) sit on top of the resting view.
    const rest = { x: CANVAS_W / 2 + sidePx / (2 * z), y: top + ch / (2 * z) };
    // On a tall screen the tank may grow downwards over part of the card's space.
    const strip = Math.min((CANVAS_H * z) * this.look.zoom, ch * 0.66 - topPx);
    const at = this.look.apply(rest, { w: cw / z, h: ch / z }, portrait ? { top: topPx / z, h: strip / z } : null);
    cam.setZoom(z * this.look.zoom);
    cam.centerOn(at.x, at.y);
    const root = document.documentElement.style;
    root.setProperty('--tank-top', `${Math.round((-top * z) / k)}px`);
    root.setProperty('--tank-bottom', `${Math.round((portrait ? topPx + strip : (CANVAS_H - top) * z) / k)}px`);
    root.setProperty('--tv-bar-h', `${barCss}px`);
  }

  override update(_t: number, deltaMs: number): void {
    if (!controller.sim) return;
    this.look.update(Math.min(0.1, deltaMs / 1000));
    this.fit();
    this.tankRenderer.update(Math.min(0.1, deltaMs / 1000));
    this.overlay?.tick(Math.min(0.1, deltaMs / 1000));
  }
}
