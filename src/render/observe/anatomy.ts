import { bodyAt, type pigment, type Kind } from './plates';
import { clamp } from '../../core/math';

// Coordinates in body lengths. Both flanks meet at the fin roots. Cross sections
// use a rounded belly for fish, broad shells and narrower articulated appendages.
export function section(kind: Kind, id: string, u: number, v: number, ratio: number) {
  const [a, b] = bodyAt(u, id);
  const fish = kind === 'fish' || kind === 'bottom';
  const middle = fish ? (a + b) / 2 : kind === 'gecko' ? 0.46 : kind === 'shell' ? 0.49 : kind === 'shrimp' ? 0.528 : 0.48;
  const radius = fish ? (b - a) / 2 : kind === 'gecko' ? 0.188 : kind === 'shrimp' ? 0.166 : 0.4;
  const q = (v - middle) / Math.max(radius, 0.0001);
  const thickness = fish
    ? radius * ratio * (kind === 'bottom' ? 0.8 : 0.62) * clamp((u - 0.18) * 11, 0, 1)
    : (kind === 'shell' ? 0.24 : kind === 'shrimp' ? 0.071 : kind === 'gecko' ? 0.069 : 0.197) *
      Math.sqrt(Math.max(0, 1 - ((u - 0.51) / 0.5) ** 2));
  return { q, z: thickness * Math.sqrt(Math.max(0, 1 - q * q)), middle };
}

// Software projection is shared by Safari and browsers without WebGL. Only the
// bounding box of each animal is rasterised. Vertices carry UVs and local light.
export function rig({ pixels, kind, id, look }: Awaited<ReturnType<typeof pigment>>) {
  const canvas = document.createElement('canvas');
  const w = pixels.width,
    h = pixels.height,
    ratio = h / w;
  const W = (canvas.width = Math.ceil(w * (look.lyre||look.extend?1.48:1.17))),
    H = (canvas.height = Math.ceil(h * (look.dorsal>1?1.84:1.27)));
  const ctx = canvas.getContext('2d')!,
    frame = ctx.createImageData(W, H),
    dst = frame.data,
    src = pixels.data;
  const depth = new Float32Array(W * H);
  const fish = kind === 'fish' || kind === 'bottom',
    high = w > 200;
  const n = high ? 54 : 21,
    m = high ? 32 : 15;
  const points = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => {
      const u = i / n,
        v = j / m;
      const { q, z, middle } = section(kind, id, u, v, ratio);
      // Local attachment points keep the skeleton continuous at fin roots.
      const tail=clamp(1-u/(id==='fancy_goldfish'?0.38:0.275),0,1);
      const belly=clamp((v-0.48)*4,0,1)*Math.exp(-((u-0.59)**2)*29);
      const dorsal=clamp((0.3-v)*3.4,0,1)*clamp(1.95-Math.abs(u-0.47)*6,0,1);
      const lyre=look.lyre ? 0.26-0.6*Math.abs(v-0.5):0;
      const length=clamp((look.p.caudalSize-1)*0.13,-0.052,0.055)+look.tail*0.022;
      const sail=(look.dorsal-1)*0.32*look.p.maturity;
      const eye=look.telescope?Math.exp(-(((u-0.855)**2)+((v-0.5)*ratio)**2)*80):0;
      const dx=fish?(-tail*(length+(look.extend?0.119:0)+(look.lyre?clamp(0.132-lyre*2.28,-0.081,0.145):0))-sail*0.17*dorsal+(u-0.855)*eye*0.88):0;
      const dy=fish?ratio*((v-0.5)*(look.flank-1 + tail*(look.tail*0.092+0.2*(look.p.maturity-1)) + eye*0.77)+belly*(look.p.gravid*0.139+look.p.plump*0.06)-dorsal*sail):0;
      return { x: 0, y: 0, z: 0, light: 1, u: u * (w - 1), v: v * (h - 1), rest: z, q, middle,dx,dy };
    }),
  );
  type Vertex = (typeof points)[number][number];
  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    const bx = b.x - a.x,
      by = b.y - a.y,
      cx = c.x - a.x,
      cy = c.y - a.y;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 0.00001) return;
    const x0 = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
      x1 = Math.min(W - 1, Math.floor(Math.max(a.x, b.x, c.x)));
    const y0 = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
      y1 = Math.min(H - 1, Math.floor(Math.max(a.y, b.y, c.y)));
    const dx = cy / det,
      ex = -by / det;
    for (let y = y0; y <= y1; y++) {
      let d = ((x0 - a.x) * cy - (y - a.y) * cx) / det,
        e = ((y - a.y) * bx - (x0 - a.x) * by) / det;
      for (let x = x0; x <= x1; x++, d += dx, e += ex) {
        const f = 1 - d - e;
        if (d < -0.00001 || e < -0.00001 || f < -0.00001) continue;
        const k = y * W + x,
          z = f * a.z + d * b.z + e * c.z;
        if (depth[k] >= z) continue;
        const u = f * a.u + d * b.u + e * c.u,
          v = f * a.v + d * b.v + e * c.v;
        const tx = u | 0,
          ty = v | 0,
          at = 4 * (ty * w + tx),
          o = k * 4;
        if (at < 0 || at >= src.length || !src[at + 3]) continue;
        depth[k] = z;
        const l = f * a.light + d * b.light + e * c.light;
        const fx = u - tx,
          fy = v - ty;
        const p = (1 - fx) * (1 - fy),
          q = fx * (1 - fy),
          r = (1 - fx) * fy,
          s = fx * fy;
        const bottom = at + w * 4;
        if (high && tx < w - 1 && ty < h - 1) {
          for (let i = 0; i < 4; i++)
            dst[o + i] =
              (src[at + i] * p + src[at + i + 4] * q + src[bottom + i] * r + src[bottom + i + 4] * s) * (i === 3 ? 1 : l);
        } else {
          dst[o] = src[at] * l;
          dst[o + 1] = src[at + 1] * l;
          dst[o + 2] = src[at + 2] * l;
          dst[o + 3] = src[at + 3];
        }
      }
    }
  }
  let phase = 0;
  /** `still` draws the animal straight and side on, as the texture for a strip that is bent live. */
  function frameAt(t: number, dt: number, speed: number, yaw: number, beat?: number, still = false) {
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw);
    const breath = Math.sin(t * (fish ? 5.6 : 3.4));
    phase += dt * (fish ? 7 + speed * 8 : kind === 'shell' ? 1.7 : 4 + speed * 6);
    if(beat!==undefined)phase=beat;
    depth.fill(-2);
    dst.fill(0);
    // Integrate a travelling wave backwards along a constant length spine.
    // Appendages branch off it and lag behind the vertebrae.
    let X = 0.5,
      Z = 0;
    for (let i = n; i >= 0; i--) {
      const u = i / n,
        tail = 1 - u,
        bend =
          (still ? 0 : fish ? 0.43 + speed * 0.46 : kind === 'gecko' ? 0.29 : kind === 'shrimp' ? 0.13 : 0) *
          tail ** 2 *
          Math.sin(phase - 5 * tail);
      const ca = Math.cos(bend),
        sa = Math.sin(bend);
      if (i < n) {
        X -= ca / n;
        Z -= sa / n;
      }
      const gill = Math.exp(-((u - 0.8) ** 2) * 380);
      const wave = Math.sin(t * 1.9 - u * 7);
      for (let j = 0; j <= m; j++) {
        const a = points[i][j],
          v = j / m;
        let z = a.rest * (1 + 0.064 * gill * breath),
          y = (v - 0.5) * ratio+a.dy,
          x = a.dx;
        if (fish) {
          const fin = clamp(Math.abs(a.q) - 1, 0, 1);
          const flap = Math.sin(phase * 1.49 - 6 * u + v) * fin;
          z += flap * 0.021;
          y += 0.012 * tail ** 2 * Math.sin(phase - tail * 4) + 0.006 * flap + 0.005 * breath * gill;
          if (u > 0.95 && v > a.middle) y += 0.007 * breath * (u - 0.95) * 20;
          x += 0.015 * flap;
        } else {
          const foot = clamp((v - 0.63) * 3, 0, 1);
          const step = Math.sin(phase + u * (kind === 'shrimp' ? 39 : 17));
          x += foot * step * (kind === 'shell' ? 0.006 : 0.012) * (0.22 + speed);
          y -= foot * Math.max(step, 0) * 0.015 * speed;
          y -= (1 - v) * breath * (kind === 'shell' ? 0.001 : 0.008);
          if (kind === 'shrimp') y += Math.max(u - 0.805, 0) * 0.11 * Math.sin(phase * 0.57 + u * 11);
        }
        const sx = X - z * sa + x,
          sz = Z + z * ca;
        a.x = W * 0.5 + w * (sx * cs - sz * sn);
        a.y = H * 0.5 + w * y;
        a.z = sx * sn + sz * cs;
        const glint = Math.max(0, 1 - 3.8 * Math.abs(a.q + 0.55 - 0.22 * wave)) * Math.max(0, Math.sin(8 * u + t * 2));
        a.light = 0.975 + 0.042 * wave + (0.12+0.52*look.metal) * glint + 0.068 * sa + 0.035 * Math.sin(t * 0.88 + v * 7 + u * 15);
      }
    }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const a = points[i],
          b = points[i + 1];
        triangle(a[j], b[j], a[j + 1]);
        triangle(a[j + 1], b[j], b[j + 1]);
      }
    ctx.putImageData(frame, 0, 0);
  }
  return {
    canvas,
    w,
    ratio,
    frameAt,
    dispose() {
      canvas.width = canvas.height = 1;
    },
  };
}
