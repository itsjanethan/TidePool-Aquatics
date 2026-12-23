import { catalogue } from '../../sim/projects';
import { portrait, type SubjectAgent } from './portrait';
import { showcase } from './showcase';
import { clamp } from '../../core/math';
import type { GameController } from '../../game/GameController';
import type { TankRenderer } from '../tankRenderer';
import type { TankState } from '../../sim/types';
import { h } from '../../ui/dom';
import type { Screen } from '../../ui/ui';
import { lookName } from './looks';
import { comparison } from './compare';
type Mode = 'Tank' | 'Follow' | 'Macro' | 'Tour' | 'Free';
export function observe(c: GameController, tankScene: Phaser.Scene, live: TankRenderer, tank: TankState, demo = false, compareOnOpen=false) {
  const canvas = h('canvas');
  let view = portrait(canvas, tank, live, demo);
  const gallery = demo ? showcase(tank) : [];
  let subjects: ReadonlyMap<string, SubjectAgent> = live.agents;
  const species = h('select', { 'aria-label': 'Choose a species' });
  const picker = h('label', { class: 'species-picker' }, 'Species', species);
  if (demo) {
    species.append(h('option', { value: '' }, 'Display tank'));
    for (const entry of gallery) species.append(h('option', { value: entry.a.sp.id }, entry.name));
    species.onchange = () => visit(species.value);
  }
  canvas.style.touchAction = 'none';
  const title = h('strong'),
    sub = h('div'),
    bar = h('div', { class: 'lens-bar' }),
    top = h('div', { class: 'lens-head' }, h('div', null, title, sub));
  const el = h('div', { class: 'lens' }, canvas, top, bar);
  let mode: Mode = demo || live.selectedId || live.agents.size ? 'Macro' : 'Tank',
    focus = demo
      ? ([...live.agents].find(([, a]) => a.fish.speciesId === 'neon_tetra')?.[0] ?? null)
      : (live.selectedId ?? [...live.agents.keys()][0] ?? null),
    light = false,
    tour = 0,
    panX = 0.5,
    panY = 0.5,
    magnification = 1,
    closed = false;
  let panel:HTMLElement|null=null;
  const close = () => c.ui.remove(screen);
  function dismiss(){
    panel?.remove();
    panel=null;
    el.classList.remove('comparing');
    tour=0;
  }
  function compare(){
    const active=focus?subjects.get(focus):null;
    const entry=gallery.find(g=>g.a.sp.id===(active?.sp.id??'neon_tetra'));
    const options=entry?entry.examples:[...live.agents.values()].filter(a=>a.fish.alive).sort((a,b)=>a.sp.commonName.localeCompare(b.sp.commonName));
    if(!options.length){c.ui.toast('There are no residents to compare.');return;}
    if(mode==='Tour')choose('Macro');
    el.classList.add('comparing');
    panel=comparison(options,demo,focus,(a)=>{
      dismiss();
      if(demo)visit(a.sp.id,false,a);
      else if(live.agents.get(a.fish.id)?.fish.alive){focus=a.fish.id;choose('Macro');}
    },dismiss);
    el.append(panel);
    panel.querySelector('button')?.focus({preventScroll:true});
  }
  const button = (name: string, fn: () => void) => h('button', { onclick: fn }, name);
  const modes = new Map<Mode, HTMLButtonElement>();
  function visit(speciesId: string, autoplay = false, example?:SubjectAgent) {
    if (!demo || closed) return;
    const entry = gallery.find((g) => g.a.sp.id === speciesId);
    species.value = entry?.a.sp.id ?? '';
    const resident = [...live.agents.values()].find((a) => a.sp.id === speciesId);
    const individual = example??(entry && (!resident||speciesId!=='neon_tetra') ? entry.a : null);
    const next = individual ? new Map([[individual.fish.id, individual]]) : live.agents;
    if (next !== subjects) {
      view.dispose();
      subjects = next;
      view = portrait(canvas, individual && entry ? entry.display : tank, { agents: subjects }, true);
    }
    focus = individual?.fish.id ?? resident?.fish.id ?? null;
    choose(autoplay ? 'Tour' : entry ? 'Macro' : 'Tank');
  }
  function choose(next: Mode) {
    if (demo && next === 'Tank' && subjects !== live.agents) {
      visit('');
      return;
    }

    const previous = mode;
    mode = next;
    tour = 0;
    if (mode === 'Free') {
      const tracking = previous !== 'Tank' && focus ? subjects.get(focus) : undefined;
      panX = tracking ? tracking.x / 960 : 0.5;
      panY = tracking ? tracking.y / 640 : 0.5;
      magnification = tracking ? 2 : 1;
    }
    if (mode !== 'Tank' && mode !== 'Free' && !focus) focus = [...subjects.keys()][0] ?? null;
    for (const [name, b] of modes) b.setAttribute('aria-pressed', String(mode === name));
  }
  function cycle(dir: number) {
    if (demo) {
      const id = focus ? subjects.get(focus)?.sp.id : '';
      const i = gallery.findIndex((item) => item.a.sp.id === id);
      visit(gallery[(i + dir + gallery.length) % gallery.length].a.sp.id, mode === 'Tour');
      return;
    }
    const list = [...live.agents.keys()].filter((id) => live.agents.get(id)?.fish.alive);
    // A tour visits one of each species before repeating the shoal.
    if (mode === 'Tour') {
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
    if (!view.ready(selected)) {
      c.ui.toast('Still focusing. Try again in a moment.');
      return;
    }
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
    magnification = clamp(magnification / factor, 1, 6);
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
  const compareBtn=button('Compare',compare);
  compareBtn.className='compare-btn';
  bar.prepend(compareBtn);
  if (demo) bar.prepend(picker);
  if (!demo)
    bar.append(
      button('Layout', async () => {
        try {
          const layout = await import('./layout3d');
          if (!closed && c.ui.top() === screen) layout.observe(c, tankScene, live, tank);
        } catch {
          c.ui.toast('The layout needs WebGL 2. You can keep watching here.', 'warn');
        }
      }),
    );
  choose(mode);
  let drag: { x: number; y: number; dx: number; dy: number } | null = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, dx: panX, dy: panY };
  };
  canvas.onpointermove = (e) => {
    if (!drag || el.classList.contains('clear')) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (Math.hypot(x, y) < 5) return;
    if (mode !== 'Free') {
      choose('Free');
      drag.dx = panX;
      drag.dy = panY;
    }
    panX = clamp(drag.dx - x / canvas.clientWidth / magnification, 0, 1);
    panY = clamp(drag.dy - y / canvas.clientHeight / magnification, 0, 1);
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
    const id = view.pick((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height);
    if (id) {
      focus = id;
      choose(mode === 'Follow' ? 'Macro' : 'Follow');
    }
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.14 : 0.87);
  };
  function update(delta: number) {
    tour += Math.min(delta, 0.1);
    if (mode === 'Tour' && tour >= 10) cycle(1);
    if (focus && !subjects.get(focus)?.fish.alive) focus = null;
    if (!focus && mode !== 'Tank' && mode !== 'Free')
      focus = [...live.agents.keys()].find((id) => live.agents.get(id)?.fish.alive) ?? null;
    const target = mode === 'Tank' || mode === 'Free' ? null : focus;
    view.render(delta, { mode, focus: target, light, zoom: magnification, x: panX, y: panY });
    const agent = target ? subjects.get(target) : null;
    if (demo && document.activeElement !== species && species.value !== (agent?.sp.id ?? '')) species.value = agent?.sp.id ?? '';
    const name = agent ? (agent.fish.name||agent.sp.commonName) + ' · ' + lookName(agent.fish) : tank.name;
    compareBtn.hidden=demo&&!agent;
    const note =
      (demo ? 'Preview · ' : c.idle ? 'Paused · ' : '') +
      (agent
        ? (agent.fish.sex==='female'?'Female':'Male')+' · '+ agent.fish.sizeCm.toFixed(1) + ' cm'+(demo?'':' · Generation ' + agent.fish.generation)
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
      if(panel){if(a==='menu'||a==='back')dismiss();return true;}
      if (a === 'menu' || a === 'back') close();
      else if (a === 'right' || a === 'tab') cycle(1);
      else if (a === 'left' || a === 'tabPrev') cycle(-1);
      else if (a === 'confirm') choose(mode === 'Macro' ? 'Follow' : 'Macro');
      return true;
    },
    update(dt) {
      if(panel)return;
      try {
        update(dt);
      } catch (error) {
        console.error(error);
        close();
        c.ui.toast('The aquarium could not load. Please try again.', 'warn');
      }
    },
    onClose() {
      closed = true;
      if (tankScene.sys.isActive()) c.layout?.setControls(demo ? 'none' : 'minimal');
      view.dispose();
      if (!demo && focus && live.agents.has(focus)) live.selectedId = focus;
      if (demo) live.selectedId = null;
      tankScene.cameras.main.setVisible(true);
    },
  };
  c.layout?.setControls('none');
  c.ui.push(screen);
  tankScene.cameras.main.setVisible(false);
  if(compareOnOpen) compare();
}
