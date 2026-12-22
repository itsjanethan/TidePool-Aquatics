/** Title screen: a live demo aquarium behind the HTML title menu. */
import Phaser from 'phaser';
import { controller } from '../../game/GameController';
import { newGame } from '../../sim/newGame';
import type { GameState } from '../../sim/types';
import { TankRenderer } from '../tankRenderer';
import { showTitle } from '../../ui/screens/title';
import { CANVAS_H, CANVAS_W } from '../res';

export class TitleScene extends Phaser.Scene {
  private tankRenderer: TankRenderer | null = null;
  private demo!: GameState;

  constructor() {
    super('Title');
  }

  create(): void {
    controller.layout?.setControls('none');
    this.demo = newGame({ seed: 20240611 });
    const t = this.demo.tanks.B1;
    t.algae = 0;
    t.glassDirt = 0;
    t.decor.push(
      { uid: 'demo1', defId: 'vallisneria', x: 0.05, layer: 0, flip: false, health: 1, size: 1.2 },
      { uid: 'demo2', defId: 'vallisneria', x: 0.95, layer: 0, flip: false, health: 1, size: 1.1 },
      { uid: 'demo3', defId: 'hornwort', x: 0.55, layer: 0, flip: false, health: 1, size: 1 },
      { uid: 'demo4', defId: 'river_stone', x: 0.5, layer: 2, flip: false, health: 1, size: 1 },
    );
    // A colourful mix of the starter fish for the title tank.
    for (const f of Object.values(this.demo.fish)) {
      if (['A1', 'A4', 'A5'].includes(f.tankId ?? '')) {
        f.tankId = 'B1';
        f.sizeCm = Math.max(f.sizeCm, f.adultSizeCm * 0.85);
      }
      f.hunger = 0;
      f.stress = 0;
    }
    this.tankRenderer = new TankRenderer(this, () => this.demo, 'B1');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      controller.layout?.setControls('full');
      this.tankRenderer?.destroy();
      this.tankRenderer = null;
    });
    controller.worldInput = null;
    void controller.ready.then(() => {
      if (!this.sys.isActive()) return;
      void showTitle(controller).then(async () => {
        const menu = controller.ui.top();
        if (!menu || !this.tankRenderer || !menu.el.classList.contains('title-screen')) return;
        const canvas = document.createElement('canvas');
        canvas.className = 'title-water';
        try {
          const { portrait } = await import('../observe/portrait');
          if (!this.tankRenderer || !menu.el.isConnected) return;
          const view = portrait(canvas, t, this.tankRenderer, true, true);
          const focus = [...this.tankRenderer.agents.values()].find((a) => a.fish.speciesId === 'neon_tetra')?.fish.id ?? null;
          menu.el.prepend(canvas);
          menu.update = (dt) => {
            try {
              view.render(dt, { focus, mode: 'Macro', light: false, x: 0.5, y: 0.5, zoom: 1 });
              if (view.ready(focus)) canvas.classList.add('loaded');
            } catch {
              menu.update = undefined;
              canvas.remove();
              view.dispose();
            }
          };
          menu.onClose = () => view.dispose();
        } catch {
          canvas.remove();
        }
      });
      if (__DEV_TOOLS__) {
        // Developer builds only: #gallery[=species] opens the morph gallery, ?sandbox starts the sandbox.
        const m = /#gallery(?:=(\w+))?/.exec(location.hash);
        if (m) void import('../../dev/gallery').then((g) => setTimeout(() => g.openGallery(controller, m[1]), 400));
        else if (/[?&]sandbox\b/.test(location.search))
          void import('../../dev/sandboxScreen').then((sb) => sb.startSandbox(controller));
      }
    });
  }

  async preview(): Promise<void> {
    const previous = controller.ui.top();
    if (!previous) return;
    previous.el.classList.add('loading-lens');
    try {
      const { observe } = await import('../observe/viewer');
      if (this.tankRenderer && previous === controller.ui.top()) {
        observe(controller, this, this.tankRenderer, this.demo.tanks.B1, true);
      }
    } catch {
      controller.ui.toast('Could not load the display tank. Please try again.', 'warn');
    } finally {
      previous.el.classList.remove('loading-lens');
    }
  }

  /** The demo tank fills the screen behind the title menu (cover, centred). */
  private fit(): void {
    const cam = this.cameras.main;
    const cw = this.scale.width;
    const ch = this.scale.height;
    if (cam.width !== cw || cam.height !== ch) cam.setSize(cw, ch);
    const z = Math.max(cw / CANVAS_W, ch / CANVAS_H);
    if (cam.zoom !== z) cam.setZoom(z);
    cam.centerOn(CANVAS_W / 2, CANVAS_H / 2);
  }

  override update(_t: number, deltaMs: number): void {
    this.fit();
    this.tankRenderer?.update(Math.min(0.1, deltaMs / 1000));
  }
}
