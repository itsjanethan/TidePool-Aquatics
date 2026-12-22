import { catalogue } from '../../sim/projects';
import * as T from 'three';
import { clamp } from '../../core/math';
import type { GameController } from '../../game/GameController';
import type { TankRenderer } from '../tankRenderer';
import type { TankState } from '../../sim/types';
import { h } from '../../ui/dom';
import type { Screen } from '../../ui/ui';
import { getMorph } from '../../sim/fish';
import { animal } from './animals';
import { release } from './form';
import { habitat } from './habitat';

type Mode = 'Tank' | 'Follow' | 'Macro' | 'Tour' | 'Free';
type Model = ReturnType<typeof animal> & { detail: boolean; speed: number };
export function observe(c: GameController, tankScene: Phaser.Scene, live: TankRenderer, tank: TankState, demo = false) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  const scene = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 28);

  const drawHabitat = habitat(scene, tank);
  const models = new Map<string, Model>();
  const calm = document.body.classList.contains('reduce-motion');
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  const title = h('strong'),
    sub = h('div'),
    bar = h('div', { class: 'lens-bar' }),
    top = h('div', { class: 'lens-head' }, h('div', null, title, sub));
  const el = h('div', { class: 'lens' }, canvas, top, bar);
  let mode: Mode = demo ? 'Macro' : live.selectedId ? 'Follow' : 'Tank',
    focus = demo ? ([...live.agents].find(([, a]) => a.fish.speciesId === 'neon_tetra')?.[0] ?? null) : live.selectedId,
    light = false,
    elapsed = 0,
    tour = 0,
    w = 0,
    height = 0,
    span = 10.6,
    cx = 0,
    cy = 0,
    panX = 0,
    panY = 0,
    freeSpan = 5,
    snap = true,
    closed = false;
  const close = () => c.ui.remove(screen);
  const button = (name: string, fn: () => void) => h('button', { onclick: fn }, name);
  const modes = new Map<Mode, HTMLButtonElement>();
  function choose(next: Mode) {
    if (next === 'Macro' || next === 'Follow') snap = true;
    mode = next;
    tour = 0;
    if (mode === 'Free') {
      panX = cx;
      panY = cy;
      freeSpan = span;
    }
    if (mode !== 'Tank' && mode !== 'Free' && !focus) focus = [...live.agents.keys()][0] ?? null;
    for (const [name, b] of modes) b.setAttribute('aria-pressed', String(mode === name));
  }
  function cycle(dir: number) {
    const list = [...live.agents.keys()].filter((id) => live.agents.get(id)?.fish.alive);
    // A tour visits one of each species before repeating the shoal.
    if (mode === 'Tour' || demo) {
      const seen = new Set<string>();
      const rank = new Map<string, number>();
      for (const id of list) {
        const species = live.agents.get(id)!.fish.speciesId;
        rank.set(id, seen.has(species) ? 1 : 0);
        seen.add(species);
      }
      list.sort((a, b) => rank.get(a)! - rank.get(b)!);
    }
    if (!list.length) return;
    const at = focus ? list.indexOf(focus) : -1;
    snap = mode !== 'Tour';
    focus = list[(at + dir + list.length) % list.length];
    tour = 0;
    if (mode === 'Tank' || mode === 'Free') choose('Follow');
  }
  for (const name of ['Tank', 'Follow', 'Macro', 'Tour', 'Free'] as Mode[]) {
    const b = button(name, () => choose(name));
    modes.set(name, b);
    bar.append(b);
  }
  const vision = button('Night vision', () => {
    light = !light;
    canvas.style.filter = light ? 'brightness(1.18) saturate(.55) hue-rotate(-18deg)' : '';
    vision.setAttribute('aria-pressed', String(light));
  });
  const photo = button('Photo', () => {
    const selected = mode !== 'Tank' && mode !== 'Free' ? focus : null;
    renderer.render(scene, cam);
    canvas.toBlob((blob) => {
      if (!blob) return;
      if (!demo && selected && !closed) catalogue(c.state, selected);
      const url = URL.createObjectURL(blob),
        a = h('a', { download: 'TidePool-' + tank.id + '.png', href: url });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    });
  });
  const zoom = (factor: number) => {
    if (mode !== 'Free') choose('Free');
    freeSpan = clamp(freeSpan * factor, 0.42, 10.7);
  };
  top.append(
    button('Hide', () => el.classList.add('clear')),
    button('Back', close),
  );
  bar.append(
    button('Next', () => cycle(1)),
    button('−', () => zoom(1.3)),
    button('+', () => zoom(0.77)),
    vision,
    photo,
  );
  choose(mode);
  let drag: { x: number; y: number; dx: number; dy: number } | null = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, dx: cx, dy: cy };
  };
  canvas.onpointermove = (e) => {
    if (!drag || el.classList.contains('clear')) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (Math.hypot(x, y) < 5) return;
    if (mode !== 'Free') choose('Free');
    panX = clamp(drag.dx - (x * span) / w, -5, 5);
    panY = clamp(drag.dy + (y * span) / w, -2.2, 2.2);
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (e) => {
    if (el.classList.contains('clear')) {
      el.classList.remove('clear');
      drag = null;
      return;
    }
    if (!drag || Math.hypot(drag.x - e.clientX, drag.y - e.clientY) > 5) {
      drag = null;
      return;
    }
    drag = null;
    const rect = canvas.getBoundingClientRect();
    let best = Infinity,
      id: string | null = null;
    for (const [key, m] of models) {
      const v = m.root.position.clone().project(cam);
      const d = Math.hypot(((v.x + 1) * w) / 2 - e.clientX + rect.left, ((1 - v.y) * rect.height) / 2 - e.clientY + rect.top);
      if (d < best && d < Math.max(26, ((m.root.scale.x * w) / span) * 0.58)) {
        best = d;
        id = key;
      }
    }
    if (id) {
      focus = id;
      choose(mode === 'Follow' ? 'Macro' : 'Follow');
    }
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.14 : 0.87);
  };
  canvas.addEventListener('webglcontextlost', () => {
    if (!closed) {
      close();
      c.ui.toast('3D interrupted. Returned to tank view.', 'warn');
    }
  });
  function update(delta: number) {
    const dt = Math.min(0.1, delta);
    elapsed += dt;
    tour += dt;
    if (mode === 'Tour' && tour >= 10) cycle(1);
    if (focus && !live.agents.get(focus)?.fish.alive) focus = null;
    if (!focus && mode !== 'Tank' && mode !== 'Free')
      focus = [...live.agents.keys()].find((id) => live.agents.get(id)?.fish.alive) ?? null;
    const target = mode === 'Tank' || mode === 'Free' ? null : focus;
    if (w !== el.clientWidth || height !== el.clientHeight) {
      w = Math.max(1, el.clientWidth);
      height = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2200000 / (w * height))));
      canvas.style.height = '';
      snap = true;
    }
    for (const [id, m] of models)
      if (!live.agents.get(id)?.fish.alive) {
        release(m.root);
        models.delete(id);
      }
    let budget = 3;
    for (const [id, a] of live.agents) {
      if (!a.fish.alive) continue;
      const detail = id === target;
      let m = models.get(id);
      if (!m || m.detail !== detail) {
        if (!detail && budget-- <= 0) continue;
        const old = m?.root.rotation.y;
        if (m) release(m.root);
        m = { ...animal(a.fish, detail), detail, speed: 0 };
        models.set(id, m);
        scene.add(m.root);
        m.root.rotation.y = old ?? (a.heading > 0 ? 0 : -Math.PI);
      }
      const root = m.root;
      const len = clamp((a.fish.sizeCm * 12.6) / tank.lengthCm, 0.105, 2.65);
      const feet = a.sp.body.shape === 'gecko' ? 0.127 : a.sp.body.shape === 'frog' ? 0.237 : 0.26;
      const ground = -2.285 + feet * len;
      const x = (a.x - 480) / 90,
        y = a.y > 480 && 'kind' in a ? ground : Math.max(ground, (310 - a.y) / 90);
      const speed = Math.min(1, Math.hypot(root.position.x - x, root.position.y - y) / Math.max(0.002, dt * len * 2));
      m.speed += (speed - m.speed) * 0.14;
      root.position.set(x, y, detail ? 2.2 : 1.27 - a.z * 2.54);
      root.scale.setScalar(len);
      root.rotation.order = 'YXZ';
      const yaw = (a.heading > 0 ? 0 : -Math.PI) + 0.14 * Math.sin(elapsed * 0.91 + a.fish.temperament * 6 + x);
      root.rotation.y += (yaw - root.rotation.y) * Math.min(1, dt * 8);
      root.rotation.z = clamp(-a.sprite.rotation * a.heading, -0.42, 0.42);
      // Stop off-camera models submitting individual draw calls during close-ups.
      root.visible = detail || snap || (Math.abs(x - cx) < span * 0.6 + len * 2 && Math.abs(y - cy) < (span * height) / w + len);
      if (root.visible) m.animate(elapsed * (calm ? 0.45 : 1), m.speed);
    }
    const active = target ? models.get(target) : null,
      agent = target ? live.agents.get(target) : null;
    const portrait = height > w * 1.2;
    const aspect = portrait && mode === 'Tank' ? 1.36 : w / height;
    const viewHeight = Math.round(w / aspect);
    if (canvas.style.height !== viewHeight + 'px') {
      canvas.style.height = viewHeight + 'px';
      canvas.style.position = 'absolute';
      canvas.style.top = (height - viewHeight) / 2 + 'px';
      renderer.setSize(w, viewHeight, false);
    }
    const goal = active
      ? clamp(
          active.root.scale.x * (mode === 'Macro' ? 2.85 : mode === 'Tour' ? 4.4 : 5.6) * Math.max(1, aspect * 0.62),
          0.64,
          10.7,
        )
      : mode === 'Free'
        ? freeSpan
        : Math.max(10.7, 5.5 * aspect);
    const factor = snap || calm || mode === 'Macro' ? 1 : 1 - Math.exp(-dt * 12);
    span += (goal - span) * factor;
    const x = active?.root.position.x ?? (mode === 'Free' ? panX : 0),
      y = active?.root.position.y ?? (mode === 'Free' ? panY : 0);
    cx += (x - cx) * factor;
    cy += (y - (active ? 0.156 : 0) - cy) * factor;
    snap = false;
    cam.left = -span / 2;
    cam.right = span / 2;
    cam.top = span / (2 * aspect);
    cam.bottom = -cam.top;
    cam.position.set(cx, cy + 0.71, 10);
    cam.lookAt(cx, cy, 0);
    cam.updateProjectionMatrix();
    drawHabitat(calm ? 0 : elapsed, light, cam);
    renderer.render(scene, cam);
    const name = agent ? agent.sp.commonName + ' · ' + getMorph(agent.sp, agent.fish.morphId).name : tank.name;
    const note =
      (demo ? 'Preview · ' : c.idle ? 'Paused · ' : '') +
      (agent
        ? agent.fish.sizeCm.toFixed(1) + ' cm · Generation ' + agent.fish.generation
        : mode === 'Free'
          ? 'Drag to explore · Tap an animal'
          : 'Tap an animal to follow');
    if (title.textContent !== name) title.textContent = name;
    if (sub.textContent !== note) sub.textContent = note;
  }
  const screen: Screen = {
    el,
    blocking: false,
    handle(a) {
      if (a === 'menu' || a === 'back') close();
      else if (a === 'right' || a === 'tab') cycle(1);
      else if (a === 'left' || a === 'tabPrev') cycle(-1);
      else if (a === 'confirm') choose(mode === 'Macro' ? 'Follow' : 'Macro');
      return true;
    },
    update(dt) {
      try {
        update(dt);
      } catch (error) {
        console.error(error);
        close();
        c.ui.toast('3D unavailable. Returned to the tank.', 'warn');
      }
    },
    onClose() {
      closed = true;
      if (tankScene.sys.isActive()) c.layout?.setControls('none');
      release(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      if (!demo && focus && live.agents.has(focus)) live.selectedId = focus;
      if (demo) live.selectedId = null;
      tankScene.cameras.main.setVisible(false);
    },
  };
  c.layout?.setControls('none');
  c.ui.push(screen);
  tankScene.cameras.main.setVisible(false);
}
