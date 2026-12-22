import { clamp } from '../../core/math';
import type { TankState } from '../../sim/types';

import {lookKey} from './looks';
import { rig } from './anatomy';
import { pigment, plateFor, scenery } from './plates';
import type { FishAgent } from '../fishBehaviour';

export type SubjectAgent = Pick<FishAgent, 'x' | 'y' | 'z' | 'heading' | 'fish' | 'sp'> & {
  sprite: { rotation: number };
  mode: string;
  vx?: number;
  vy?: number;
};
type Agent = SubjectAgent;
type Body = ReturnType<typeof rig>;
type Slot = { key:string; checked:number; body?: Body; detail: number; time: number; heading: number; turn: number; phase: number };
type Subject = { a: Agent; x: number; y: number; len: number; depth: number; pitch: number; heading: number; ground: boolean };
export type Camera = {
  mode: 'Tank' | 'Follow' | 'Macro' | 'Tour' | 'Free';
  focus: string | null;
  light: boolean;
  zoom: number;
  x: number;
  y: number;
};
const { sin, cos, PI } = Math;

// The demonstration has a choreographed camera path through the title shoal.
// In a player's tank use only the actual residents and live simulation positions.
export function portrait(
  canvas: HTMLCanvasElement,
  tank: TankState,
  live: { agents: ReadonlyMap<string, Agent> },
  demo: boolean,
  cover = false,
) {
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const calm = document.body.classList.contains('reduce-motion');
  const models = new Map<string, Slot>();
  const back = scenery(tank);
  let background: Awaited<typeof back> | undefined,
    bed: Awaited<typeof back> | undefined,
    requestedBed = false,
    failed = false,
    closed = false;
  back.then(
    (v) => (background = v),
    () => (failed = true),
  );
  let time = 0,
    last = -1,
    width = 0,
    height = 0;
  let subjects: Subject[] = [];
  const add = (a: Agent, x: number, y: number, len: number, depth: number, pitch: number, heading: number, ground: boolean) => {
    if (x + len * 0.61 < 0 || x - len * 0.61 > 1 || y + (len * width) / height < 0 || y - (len * width) / height > 1) return;
    subjects.push({ a, x, y, len, depth, pitch, heading, ground });
  };
  const progress = (p: number) => p - Math.floor(p);
  const isGround = (a: Agent) => ['bottom', 'shell', 'gecko', 'frog', 'spider', 'shrimp'].includes(plateFor(a.fish)[5] || 'fish');
  function compose(cam: Camera) {
    const agents = Array.from(live.agents.values()).filter((a) => a.fish.alive && plateFor(a.fish));
    const tracked = agents.find((a) => a.fish.id === cam.focus);
    const active = cam.mode === 'Tank' || cam.mode === 'Free' ? undefined : tracked;
    const tall = height >= width,
      aspect = width / height;
    const t = time;
    subjects = [];
    if (demo && active && !tank.habitat && tank.waterType !== 'marine') {
      const group = agents.filter((a) => a !== active && a.fish.speciesId === 'neon_tetra');
      // Independent schools at different focal distances. A fish crossing the
      // side leaves the frame entirely before it can re-enter at the other side.
      const places = [
        [0.25, 0.21, 0.096],
        [0.58, 0.148, 0.109],
        [0.86, 0.235, 0.117],
        [0.665, 0.315, 0.085],
        [0.81, 0.399, 0.084],
        [0.707, 0.49, 0.131],
        [0.57, 0.576, 0.112],
        [0.49, 0.25, 0.058],
        [0.97, 0.61, 0.088],
      ];
      for (const [i, a] of group.slice(0, places.length).entries()) {
        const [x, y, size] = places[i];
        const heading = i === 4 || i === 7 ? -1 : 1;
        const xx = progress((x + 0.15) / 1.3 + heading * t * (0.024 + 0.008 * sin(i * 5))) * 1.3 - 0.15;
        add(
          a,
          xx,
          y + 0.037 * sin(0.58 * t + i * 2.69),
          size * (tall ? 1.65 : 1),
          0.45 + (i % 4) * 0.136,
          0.14 * sin(0.57 * t + i * 1.5),
          heading,
          false,
        );
      }
      if (!isGround(active)) {
        const cory = agents.find((a) => a.fish.speciesId === 'bronze_cory');
        if (cory)
          add(
            cory,
            (tall ? 0.58 : 0.81) - 0.069 * sin(t * 0.28),
            tall ? 0.77 : 0.8,
            tall ? 0.41 : 0.211,
            0.91,
            -0.17 + 0.035 * sin(t * 3.6),
            -1,
            true,
          );
      }
    }
    const depth = active ? 1.68 : cam.mode === 'Free' ? cam.zoom : 1;
    const centerX = active ? active.x / 960 : cam.mode === 'Free' ? cam.x : 0.5;
    const centerY = active ? active.y / 640 : cam.mode === 'Free' ? cam.y : 0.5;
    if (!demo || !active)
      for (const a of agents) {
        if (a === active) continue;
        const ground = isGround(a) && a.y > 417;
        const l = clamp((a.fish.sizeCm / tank.lengthCm) * 1.7, 0.033, 0.255) * (tall ? 1.61 : 1) * depth * (0.79 + 0.21 * a.z);
        const X = 0.5 + (a.x / 960 - centerX) * depth;
        const Y = 0.46 + (a.y / 640 - centerY) * depth;
        const r = plateFor(a.fish);
        const resting = 0.82 + 0.083 * a.z - ((l * aspect * r[4]) / r[3]) * 0.47;
        add(
          a,
          X,
          ground && !active && cam.mode === 'Tank' ? resting : Math.min(Y, resting),
          l,
          (active ? 0.45 : 0.68) + a.z * 0.28,
          clamp(a.sprite.rotation, -1.42, 1.42),
          a.heading,
          ground,
        );
      }
    if (active) {
      const a = active,
        ground = isGround(a),
        r = plateFor(a.fish);
      const scale = cam.mode === 'Macro' ? 1 : cam.mode === 'Follow' ? 0.57 : 0.78;
      const ratio = r[4] / r[3];
      const length = a.fish.sizeCm/a.sp.adultSizeCm;
      const len = Math.min(tall ? 0.794 : ground ? 0.414 : 0.392, 0.526 / aspect / ratio) * scale * clamp(0.64+length*0.36,0.65,1.055);
      const x =
        cover && !tall
          ? 0.683 + 0.066 * sin(t * 0.45)
          : tall
            ? 0.5 + 0.043 * sin(t * 0.64)
            : demo && !ground
              ? 0.494 - 0.101 * cos(t * 0.43)
              : 0.5 + (ground ? 0.013 : 0.056) * sin(t * 0.61);
      const y =
        cover && tall
          ? 0.307 + 0.029 * sin(t * 0.56)
          : ground
            ? Math.min(tall ? 0.68 : 0.739, 0.786 - (len * ratio * aspect) / 2)
            : (tall ? 0.44 : 0.427) + 0.052 * sin(t * 0.61 - 0.5);
      const yaw = demo ? 1 : a.heading;
      add(a, x, y, len, 1, demo ? (ground ? 0.009 : 0.057) * sin(t * 0.84) : clamp(a.sprite.rotation, -0.31, 0.31), yaw, ground);
    }
    subjects.sort((a, b) => a.depth - b.depth);
    return active;
  }
  function getBody(s: Subject, focus: boolean) {
    const { a, len } = s;
    const id = a.fish.id;
    let slot = models.get(id);
    const detail = focus
      ? cover
        ? 538
        : Math.min(860, Math.max(460, Math.ceil((width * len) / 64) * 64))
      : len > 0.18
        ? 176
        : Math.min(140, Math.max(50, Math.round((len * width) / 18) * 18));
    const changed = slot && time-slot.checked>1.4;
    const key=(!slot||changed)?lookKey(a.fish):slot.key;
    if(changed && slot)slot.checked=time;
    if (!slot || key!==slot.key || Math.abs(detail - slot.detail) > 46) {
      const now: Slot = { key,checked:time,body: slot?.body, detail, time: -1, heading: s.heading, turn: 0, phase: a.fish.temperament * 5 };
      models.set(id, now);
      pigment(a.fish, detail).then(
        (texture) => {
          if (closed || models.get(id) !== now) return;
          now.body?.dispose();
          now.body = rig(texture);
          now.time = -1;
        },
        () => (failed = true),
      );
      slot = now;
    }
    if (!slot.body) return;
    const dt = slot.time < 0 ? 0.03 : time - slot.time;
    if (slot.heading !== s.heading) {
      slot.turn = 1;
      slot.heading = s.heading;
    }
    if (dt > (focus ? 0.028 : 0.079) || slot.time < 0) {
      slot.time = time;
      slot.turn = Math.max(0, slot.turn - dt * 2.35);
      const speed = a.vx !== undefined ? clamp(Math.hypot(a.vx, a.vy ?? 0) / 85, 0.16, 1) : a.mode === 'walk' ? 0.65 : 0.06;
      const yaw = (slot.turn > 0.5 ? 1 - slot.turn : slot.turn) * PI;
      const angle = yaw + (focus ? 0.116 : 0.25) * sin(time * 1.12 + slot.phase) * (1 - yaw / 1.58);
      slot.body.frameAt(time + slot.phase, dt, speed, angle);
    }
    return slot;
  }
  function draw(s: Subject, focus: boolean) {
    const slot = getBody(s, focus),
      body = slot?.body;
    if (!slot || !body) return;
    const l = s.len * width;
    const size = l / body.w;
    ctx.save();
    ctx.translate(s.x * width, s.y * height);
    ctx.rotate(s.pitch);
    ctx.scale((slot.turn > 0.5 ? -s.heading : s.heading) * size, size);
    if (s.ground) {
      ctx.save();
      ctx.translate(0, body.w * body.ratio * 0.455);
      ctx.scale(body.w * 0.55, body.w * 0.084);
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shadow.addColorStop(0, 'rgba(7,12,5,.82)');
      shadow.addColorStop(0.61, 'rgba(8,10,3,.45)');
      shadow.addColorStop(1, 'rgba(7,12,5,0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    ctx.globalAlpha = s.depth;
    ctx.drawImage(body.canvas, -body.canvas.width / 2, -body.canvas.height / 2);
    ctx.restore();
  }
  function render(dt: number, cam: Camera) {
    if (closed) return;
    time += Math.min(0.1, dt) * (calm ? 0.27 : 1);
    if (time - last < (cover ? 0.05 : 0.026) * (calm ? 0.27 : 1)) return;
    last = time;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const factor = Math.min(cover ? 1.35 : 2, window.devicePixelRatio || 1, Math.sqrt((cover ? 1150000 : 2050000) / (w * h)));
    width = Math.round(w * factor);
    height = Math.round(h * factor);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (failed) throw new Error('The habitat images did not load');
    if (!background) return;
    const active = compose(cam);
    const floor = !!active && isGround(active);
    if (floor && !background.floor && !requestedBed) {
      requestedBed = true;
      scenery(tank, true).then(
        (v) => {
          bed = v;
        },
        () => {
          requestedBed = false;
        },
      );
    }
    const bg = floor && bed ? bed : background;
    const scale = Math.max(width / bg.width, height / bg.height) * (bg.floor ? 1.025 : 1.036 + 0.014 * sin(time * 0.23));
    const x = (bg.width * scale - width) * (bg.floor ? 0.5 : 0.466 + 0.048 * sin(time * 0.178)),
      y = (bg.height * scale - height) * (bg.floor ? 0.745 : 0.54 + 0.065 * cos(time * 0.27));
    ctx.drawImage(bg.im, bg.x + 1, bg.y + 1, bg.width - 2, bg.height - 2, -x, -y, bg.width * scale, bg.height * scale);
    for (const s of subjects) draw(s, s.a === active);
    for (const [id, slot] of models)
      if (!live.agents.get(id)?.fish.alive) {
        slot.body?.dispose();
        models.delete(id);
      }
    if (!tank.habitat) {
      for (let i = 1; i <= 95; i++) {
        const x = progress(i * 0.618 + 0.014 * sin(i * 4 + time * 0.19) + 0.002 * time) * width;
        const y = progress(i * 0.739 - time * (0.0022 + 0.00044 * (i % 9))) * height;
        ctx.fillStyle = 'rgba(203,255,229,' + (0.125 + 0.093 * sin(time * 0.75 + i)) + ')';
        ctx.beginPath();
        ctx.arc(x, y, ((0.24 + (i % 9) * 0.135) * width) / 1120, 0, 2 * PI);
        ctx.fill();
      }
    }
    const veil = clamp(tank.water.cloudiness * 0.39 + tank.glassDirt * 0.25 + tank.algae * 0.17, 0, 0.68);
    if (!demo && veil > 0.005) {
      ctx.fillStyle = 'rgba(90,115,76,' + veil + ')';
      ctx.fillRect(0, 0, width, height);
    }
    if (!demo && !tank.lightOn && !cam.light) {
      ctx.fillStyle = 'rgba(0,14,37,.67)';
      ctx.fillRect(0, 0, width, height);
    }
    if (cam.light) {
      ctx.fillStyle = 'rgba(65,162,117,.14)';
      ctx.fillRect(0, 0, width, height);
    }
  }
  return {
    render,
    ready(id: string | null) {
      return !!background && (!id || !!models.get(id)?.body);
    },
    pick(x: number, y: number) {
      let match: string | null = null,
        dist = Infinity;
      for (const s of subjects) {
        const d = Math.hypot((s.x - x) * width, (s.y - y) * height * 1.42);
        if (d < Math.max(25, s.len * width * 0.52) && d < dist) {
          match = s.a.fish.id;
          dist = d;
        }
      }
      return match;
    },
    dispose() {
      closed = true;
      for (const slot of models.values()) slot.body?.dispose();
      models.clear();
      canvas.width = canvas.height = 1;
    },
  };
}
