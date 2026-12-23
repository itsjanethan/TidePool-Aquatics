import * as T from 'three';
import { Rng } from '../../core/rng';
import { getMorph } from '../../sim/fish';
import { getSpecies } from '../../data/species';
import { phenotypeOf } from '../../sim/phenotype';
import type { FishEntity } from '../../sim/types';
import { isCritterShape } from '../art/critterArt';
import { eyes, oval, skin, thread, type Motion, type Point, tau } from './form';
import { swimmer } from './swimmer';

export function animal(f: FishEntity, detail: boolean) {
  const sp = getSpecies(f.speciesId),
    p = phenotypeOf(f),
    k = p.shape;
  if (!isCritterShape(k)) return swimmer(p, detail);
  const m = getMorph(sp, f.morphId);
  const root = new T.Group(),
    body = skin(m.body),
    belly = skin(m.belly),
    dark = skin(m.accent),
    foot = skin(m.fin);
  const rng = new Rng(p.variant + 43),
    limbs: T.Group[] = [],
    feelers: T.Group[] = [];
  function joint(pos: Point, list = limbs) {
    const part = new T.Group();
    part.position.set(...pos);
    root.add(part);
    list.push(part);
    return part;
  }
  const frog = k === 'frog',
    gecko = k === 'gecko',
    shrimp = k === 'shrimp',
    snail = k === 'snail',
    spider = k === 'spider';
  if (frog || gecko) {
    const q = gecko ? 0.53 : 1,
      neck = gecko ? 0.32 : 0.21;
    const hide = document.createElement('canvas');
    hide.width = 512;
    hide.height = 256;
    const ctx = hide.getContext('2d')!;
    ctx.fillStyle = m.body;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = m.accent;
    for (let i = 0; i < (gecko ? 128 : 54); i++) {
      ctx.beginPath();
      ctx.ellipse(rng.next() * 512, rng.next() * 256, rng.range(4, 17), rng.range(3, 9), rng.next() * tau, 0, tau);
      ctx.fill();
    }
    const spotted = skin(0xffffff, gecko ? 9 : 57);
    spotted.map = new T.CanvasTexture(hide);
    spotted.map.colorSpace = T.SRGBColorSpace;
    oval(root, spotted, [gecko ? 0.05 : -0.1, 0.04 * q, 0], [0.34, 0.195 * q, 0.196 * q]);
    oval(root, belly, [0.06, -0.036 * q, 0], [0.31, 0.12 * q, 0.17 * q]);
    oval(root, spotted, [neck, 0.13 * q, 0], [0.23 * q, 0.16 * q, 0.195 * q]);
    oval(root, belly, [neck + 0.075 * q, 0.067 * q, 0], [0.178 * q, 0.057 * q, 0.159 * q]);
    eyes(root, [neck + 0.025 * q, 0.222 * q, 0.151 * q], 0.065 * q, new T.Color(0xcbb775), gecko);
    if (gecko) {
      const tail = joint([-0.22, 0.02, 0], feelers);
      for (let i = 0; i < 14; i++) {
        const r = 0.075 * (1 - (i / 14) ** 2);
        oval(tail, i % 4 === 2 ? dark : spotted, [-i * 0.037, -0.027 * Math.sin(i * 0.23), i * i * 0.0007], [0.068, r, r]);
      }
    }
    for (const s of [-1, 1])
      for (const back of [false, true]) {
        const hip = joint([back ? -0.21 : neck - 0.07, -0.012 * q, s * 0.12 * q]);
        const knee: Point = [back ? -0.148 * q : -0.09 * q, -0.046 * q, s * 0.157 * q],
          toe: Point = [back ? 0.025 * q : 0.092 * q, -0.212 * q, s * 0.224 * q];
        thread(hip, spotted, 0.055 * q, [0, 0, 0], knee, toe);
        if (back) oval(hip, spotted, [-0.052 * q, 0, s * 0.05 * q], [0.138 * q, 0.113 * q, 0.111 * q]);
        if (detail)
          for (let i = -1; i <= 1; i++) {
            const pad: Point = [toe[0] + q * (0.094 - 0.012 * Math.abs(i)), toe[1], toe[2] + i * 0.048 * q];
            thread(hip, foot, 0.01 * q, toe, pad);
            oval(hip, foot, pad, [0.017 * q, 0.009 * q, 0.015 * q]);
          }
      }
  } else if (shrimp) {
    body.transparent = true;
    body.opacity = 0.84;
    for (let i = 0; i < 7; i++)
      oval(root, body, [0.14 - i * 0.081, 0.056 - 0.004 * i * i, 0], [0.103, 0.096 - i * 0.007, 0.079 - i * 0.005]);
    oval(root, body, [0.21, 0.031, 0], [0.183, 0.12, 0.092]);
    eyes(root, [0.338, 0.092, 0.07], 0.035, new T.Color(0x9c7740));
    for (const s of [-1, 1]) {
      oval(root, foot, [-0.402, -0.107, s * 0.05], [0.092, 0.023, 0.064]);
      const antenna = joint([0.32, 0.08, s * 0.04], feelers);
      thread(antenna, belly, 0.003, [0, 0, 0], [0.22, 0.135, s * 0.073], [0.57, 0.17, s * 0.24]);
      for (let i = 0; i < 6; i++)
        thread(
          joint([0.27 - i * 0.065, 0, s * 0.06]),
          foot,
          0.009,
          [0, 0, 0],
          [-0.043, -0.115, s * 0.037],
          [0.021, -0.19, s * 0.075],
        );
    }
  } else {
    if (snail || k === 'crab') {
      oval(root, body, [-0.1, 0.07, 0], [0.34, 0.32, 0.275]);
      if (detail)
        for (const s of [-1, 1]) {
          const path: Point[] = [];
          for (let j = 0; j < 48; j++) {
            const r = j * 0.0059;
            path.push([-0.1 + Math.cos(j * 0.35) * r, 0.07 + Math.sin(j * 0.35) * r, s * 0.278 * Math.sqrt(1 - (r / 0.33) ** 2)]);
          }
          thread(root, dark, 0.015, ...path);
        }
    }
    oval(root, foot, [0.063, -0.144, 0], [0.397, 0.127, 0.156]);
    if (spider) oval(root, body, [-0.217, -0.075, 0], [0.25, 0.18, 0.202]);
    eyes(root, [0.343, -0.09, 0.105], 0.042, new T.Color(0xd8b479));
    for (const s of [-1, 1]) {
      if (snail) thread(joint([0.32, -0.09, s * 0.082], feelers), foot, 0.014, [0, 0, 0], [0.13, 0.21, s * 0.06]);
      else
        for (let i = 0; i < 4; i++)
          thread(
            joint([0.26 - 0.12 * i, -0.094, s * 0.105]),
            foot,
            0.028,
            [0, 0, 0],
            [0.12 - 0.08 * i, 0.194, s * 0.243],
            [0.25 - 0.16 * i, -0.22, s * 0.426],
          );
    }
  }
  const animate: Motion = (time, speed) => {
    root.scale.y = root.scale.x * (1 + 0.023 * Math.sin(time * 3 + p.variant));
    limbs.forEach((l, i) => (l.rotation.z = Math.sin(time * (shrimp ? 13 : 7) + i * 2.6) * (0.022 + speed * 0.36)));
    feelers.forEach((l, i) => (l.rotation.y = Math.sin(time * 2.3 + i * 1.7) * 0.21));
  };
  return { root, animate };
}
