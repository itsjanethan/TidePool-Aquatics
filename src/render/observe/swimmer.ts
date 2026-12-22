import * as T from 'three';
import { bodyPattern, geometry, patternColour } from '../art/fishPainter';
import type { Phenotype } from '../../sim/phenotype';
import { eyes, oval, rgb, skin, surface, tau, thread, type Motion } from './form';

// Albedo only. The same genetic pattern functions drive the shop portraits.
// Offset rows of scales carry a thin rim and specular speck on the flank.
function scales(p: Phenotype, detail: boolean) {
  const w = detail ? 512 : 128,
    h = w / 2,
    data = new Uint8Array(w * h * 4);
  const colours = [p.back, p.body, p.belly].map(rgb);
  const layers = p.patterns.filter((l) => l.region === 'all' || l.region === 'body');
  const c = new T.Color(),
    tmp = new T.Color();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h,
        i = 4 * (x + y * w);
      c.copy(colours[1]).lerp(colours[v < 0.5 ? 0 : 2], Math.pow(Math.abs(2 * v - 1), 1.4));
      for (const l of layers) {
        const a = bodyPattern(l.type, u, v, x, y, w, h, p.variant * 977 + 13, 0) * l.strength;
        if (a > 0) {
          const [r, g, b] = patternColour(l.type, l.colour, u, v, p);
          c.lerp(tmp.setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace), Math.min(1, a));
        }
      }
      const rows = p.shape === 'goldfish' ? 14 : 19,
        row = v * rows;
      const dx = (u * 41 + Math.floor(row) * 0.5) % 1,
        dy = (row % 1) - 0.5;
      const edge = dx - 0.68 + dy * dy * 1.65;
      const fleck = Math.sin(Math.floor(row) * 147 + Math.floor(u * 41) * 77);
      if (u < 0.76 && p.shape !== 'catfish')
        c.multiplyScalar(0.98 + 0.055 * fleck + (Math.abs(edge) < 0.06 ? -0.24 : Math.abs(edge - 0.12) < 0.06 ? 0.22 : 0));
      if (detail) {
        const grain = Math.sin(x * 14.382 + y * 52.733) * Math.cos(x * 38.13 + y * 14.78);
        c.multiplyScalar(1 + grain * (u < 0.76 ? 0.139 : 0.052));
        if (Math.abs(edge - 0.13) < 0.056 && u < 0.76 && Math.abs(dy) < 0.27) c.addScalar(0.032 * (1 + fleck));
        if (
          layers.some((l) => l.type === 'neon') &&
          u > 0.085 &&
          u < 0.893 &&
          Math.abs(v - 0.42 + 0.03 * Math.sin(u * Math.PI)) < 0.051
        ) {
          c.multiplyScalar(1.16 + 0.32 * grain + 0.25 * fleck);
        }
      }
      c.convertLinearToSRGB();
      data[i] = Math.min(255, c.r * 255);
      data[i + 1] = Math.min(255, c.g * 255);
      data[i + 2] = Math.min(255, c.b * 255);
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, w, h);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function swimmer(p: Phenotype, detail: boolean) {
  const root = new T.Group(),
    g = geometry(p, 390),
    L = g.bodyLen;
  const mat = skin(0xffffff, 46);
  mat.map = scales(p, detail);
  mat.specular.setRGB(0.06 + p.metallic * 0.16, 0.1 + p.metallic * 0.22, 0.12 + p.metallic * 0.24);
  const bottom = p.shape === 'catfish' || p.shape === 'pleco',
    round = p.shape === 'goldfish';
  const cross = (u: number) => {
    const i = Math.round(u * (L - 1)),
      a = g.top[i] / L,
      b = g.bot[i] / L;
    const r = (a + b) * 0.5;
    return { y: (a - b) * 0.5, r, z: r * (bottom ? 1.06 : round ? 0.78 : 0.59) * Math.min(1, Math.sqrt((1 - u) * 25)) };
  };
  const body = surface(
    root,
    mat,
    detail ? 64 : 24,
    detail ? 40 : 16,
    (u, v) => {
      const { y, r, z } = cross(u);
      return [u - 0.5, y + Math.cos(v * tau) * r * Math.min(1, Math.sqrt((1 - u) * 60)), Math.sin(v * tau) * z];
    },
    (u, v) => [u, 0.5 - 0.5 * Math.cos(tau * v)],
  );
  const moving = [body];
  const fin = skin(rgb(p.fin), 36);
  fin.transparent = true;
  fin.depthWrite = false;
  fin.opacity = 0.89 - 0.53 * p.finClarity;
  const ray = fin.clone();
  ray.opacity = 0.8;
  ray.color.lerp(rgb(p.belly), 0.35);
  // The ray ridges are built into each membrane, moving with the spine.
  const caudal = fin.clone();
  const marks = p.patterns.filter((l) => l.region === 'tail' || l.region === 'all' || l.region === 'fins');
  const resolution = detail ? 128 : 32;
  const pixels = new Uint8ClampedArray(resolution * resolution * 4);
  const colour = new T.Color(),
    pigment = rgb(p.fin);
  for (let i = 0; i < resolution * resolution; i++) {
    const u = (i % resolution) / resolution,
      v = Math.floor(i / resolution) / resolution;
    const ray = Math.abs(Math.sin(14 * Math.PI * v + 0.8 * u * u)) ** 16;
    colour.copy(pigment);
    for (const l of marks) {
      const a = bodyPattern(l.type, u, v, u * 128, v * 128, 128, 128, p.variant * 977 + 13, 0);
      if (a > 0) colour.lerp(rgb(l.colour), Math.min(1, a * l.strength));
    }
    colour
      .multiplyScalar(1 - 0.27 * ray)
      .lerp(rgb(p.belly), 0.21 * ray)
      .convertLinearToSRGB();
    pixels.set([colour.r * 255, colour.g * 255, colour.b * 255, 255 * (1 - 0.32 * u + 0.23 * ray * u)], 4 * i);
  }
  caudal.color.set(0xffffff);
  caudal.map = new T.DataTexture(new Uint8Array(pixels.buffer), resolution, resolution);
  caudal.map.colorSpace = T.SRGBColorSpace;
  caudal.map.minFilter = caudal.map.magFilter = T.LinearFilter;
  caudal.map.needsUpdate = true;
  const fork = p.caudal === 'fork',
    twin = p.caudal === 'twin';
  const h = g.tailHalf / L,
    tail = g.tailLen / L;
  for (const s of twin ? [-1, 1] : [0]) {
    moving.push(
      surface(root, caudal, detail ? 12 : 6, detail ? 48 : 16, (u, v) => {
        const d = 2 * v - 1;
        const sword = p.caudal === 'sword' ? Math.max(0, -d) : p.caudal === 'double_sword' || p.caudal === 'lyre' ? Math.abs(d) : 0;
        const t = tail * u * ((fork ? 0.56 + 0.54 * Math.pow(Math.abs(d), 1.2) : 1 - 0.26 * d * d) + 0.58 * sword ** 9);
        return [
          -0.465 - t,
          d * (0.027 * (1 - u) + h * Math.pow(u, 0.76)) + (p.caudal === 'veil' ? -0.06 * u : 0),
          s * 0.095 * u + 0.003 * Math.cos(v * tau * 12) * u + 0.023 * Math.sin(5 * u) * d,
        ];
      }),
    );
  }
  for (const s of [1, -1]) {
    const dorsal = s === 1;
    moving.push(
      surface(root, fin, 32, 8, (u, v) => {
        const t = (dorsal ? 0.29 : 0.15) + u * (dorsal ? 0.37 : 0.28);
        const q = cross(t);
        return [
          t - 0.5 - 0.12 * v,
          q.y + s * (q.r * 0.77 + (v * Math.sin(Math.PI * u ** 1.45) * (dorsal ? g.dorsalH : g.analH)) / L),
          0.006 * v * Math.cos(12 * tau * u),
        ];
      }),
    );
  }
  const flap: T.Group[] = [];
  for (const s of [-1, 1]) {
    const joint = new T.Group();
    joint.position.set(0.205, -0.035, s * cross(0.7).z * 0.88);
    root.add(joint);
    flap.push(joint);
    surface(joint, fin, 10, 24, (u, v) => [
      -0.19 * u * (1 - 0.55 * v * v) * p.finSize,
      -u * (v * 0.122 - 0.025),
      s * (u * 0.07 + 0.005 * Math.sin(7 * tau * v) * u),
    ]);
    if (detail)
      for (let k = 0; k < 6; k++)
        thread(
          joint,
          ray,
          0.0014,
          [0, 0, 0],
          [-0.09, -k * 0.009, s * 0.035],
          [-0.19 * (1 - 0.55 * (k / 6) ** 2) * p.finSize, 0.025 - k * 0.02, s * 0.07],
        );
    if (detail) {
      const q = cross(0.755);
      const seam = skin(rgb(p.back));
      seam.transparent = true;
      seam.opacity = 0.45;
      thread(
        root,
        seam,
        0.0024,
        [0.28, q.r * 0.58, s * q.z * 0.83],
        [0.245, 0, s * q.z * 1.03],
        [0.29, -q.r * 0.65, s * q.z * 0.75],
      );
    }
    if (bottom)
      for (let k = 0; k < 3; k++)
        thread(root, ray, 0.004, [0.46, -0.04, s * 0.02], [0.49 - k * 0.04, -0.086, s * 0.07], [0.54 - k * 0.09, -0.105, s * 0.13]);
  }
  const e = cross(0.865),
    r = Math.min(0.056, (g.bodyH / L) * 0.133) * (p.telescope ? 1.3 : 1);
  eyes(root, [0.365, e.y + 0.22 * e.r, e.z], r, rgb(p.iris).lerp(new T.Color(0xf9d479), 0.38));
  const lip = oval(root, skin(rgb(p.back)), [0.493, cross(1).y, 0], [0.012, 0.009, 0.027]);
  if (p.wen)
    for (let i = 0; i < 12; i++)
      oval(
        root,
        skin(rgb(p.accent)),
        [0.32 + 0.042 * (i % 4), cross(0.82 + 0.042 * (i % 4)).r * 0.91, 0.051 * (Math.floor(i / 4) - 1)],
        [0.062, 0.063, 0.056],
      );
  const rigs = moving.map((mesh) => ({
    pos: mesh.geometry.getAttribute('position'),
    base: mesh.geometry.getAttribute('position').array.slice(),
  }));
  let phase = p.variant;
  let previous = 0;
  const animate: Motion = (t, speed) => {
    phase += Math.min(0.12, t - previous) * (round ? 4 : 7) * (1 + speed);
    previous = t;
    for (const { pos, base } of rigs) {
      for (let i = 0; i < pos.count; i++) {
        const x = base[3 * i],
          a = Math.max(0, 0.25 - x);
        pos.setZ(i, base[3 * i + 2] + Math.sin(phase + 5 * x) * a * a * (0.058 + speed * 0.125));
      }
      pos.needsUpdate = true;
    }
    if (detail) body.geometry.computeVertexNormals();
    flap.forEach((j, i) => (j.rotation.y = (i ? 1 : -1) * (0.4 + 0.29 * Math.sin(phase * 1.7))));
    lip.scale.y = 0.009 + 0.005 * Math.sin(phase * 0.67);
  };
  return { root, animate };
}
