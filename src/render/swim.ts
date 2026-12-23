/**
 * Swimming and swaying as pure maths (no Phaser), so it can be unit tested.
 *
 * A fish is a flexible strip from tail to nose. Each frame the spine is bent by
 * a wave that travels from head to tail and grows on the way, then turned about
 * the vertical axis and projected to the screen. Turning is the same maths: the
 * head leads and the tail follows, so a fish curves round instead of flipping.
 * Everything is continuous; there are no animation frames.
 */

/** Points along a fish strip (tail to nose). Enough for a smooth curve on a phone. */
export const SPINE = 17;

export interface SwimInput {
  /** Texture width divided by body length (fins and tails overhang the body). */
  overhang: number;
  /** Tail-beat angle, radians. Grows without limit. */
  phase: number;
  /** Tail-beat strength, radians of bend at the tail (0 = gliding straight). */
  amp: number;
  /** Heading before and after a turn: 0 faces right, PI (or -PI) faces left. */
  from: number;
  to: number;
  /** Progress of the turn, 0..1. 1 means settled on `to`. */
  turn: number;
  /** How far the tail lags the head through a turn (0..1 of the turn). */
  lag: number;
}

export interface SwimPose {
  /** Horizontal position of each spine point, in body lengths from the pivot. */
  x: Float32Array;
  /** Distance toward the viewer, in body lengths. */
  z: Float32Array;
  /** Height scale from perspective (1 = side on at the pivot's distance). */
  h: Float32Array;
  /** 0..1: how side-on each part is (1 = full profile). */
  side: Float32Array;
  /** Vertical fin ripple, -1..1, stronger toward the tail. */
  ripple: Float32Array;
}

export function newPose(n = SPINE): SwimPose {
  return { x: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), side: new Float32Array(n), ripple: new Float32Array(n) };
}

const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Fills `out` with the pose. Index 0 is the tail end, the last index the nose. */
export function swimPose(out: SwimPose, p: SwimInput): SwimPose {
  const n = out.x.length;
  const seg = p.overhang / (n - 1);
  let x = 0;
  let z = 0;
  for (let i = n - 1; i >= 0; i--) {
    // t: 0 at the nose, 1 at the end of the body, a little more along a long tail.
    const t = (1 - (i / (n - 1) - 0.5) * p.overhang) - 0.5;
    const tail = Math.max(0, Math.min(1.3, t));
    const yaw = p.from + (p.to - p.from) * ease(p.turn * (1 + p.lag) - p.lag * tail);
    // The head recoils slightly against the tail; the wave builds toward the tail.
    const bend = p.amp * (Math.pow(tail, 1.7) * Math.sin(p.phase - 5.2 * tail) - 0.13 * (1 - tail) * Math.sin(p.phase + 0.7));
    const a = yaw + bend;
    out.x[i] = x;
    out.z[i] = z;
    out.side[i] = Math.abs(Math.cos(a));
    out.ripple[i] = Math.sin(p.phase * 1.35 - 6.5 * tail) * (0.25 + 0.75 * tail);
    x -= Math.cos(a) * seg;
    z -= Math.sin(a) * seg;
  }
  // Turn about a point a little behind the head, where a fish's mass is.
  const k = Math.round((n - 1) * 0.6);
  const px = out.x[k];
  const pz = out.z[k];
  for (let i = 0; i < n; i++) {
    out.x[i] -= px;
    out.z[i] -= pz;
    out.h[i] = 1 / Math.max(0.55, 1 - out.z[i] * 0.42);
  }
  return out;
}

/** Points along a plant strip (top to base). */
export const STEM = 9;

/**
 * Sideways bend of a plant in the current, as a fraction of its height.
 * `v` is 0 at the root and 1 at the tip. Two slow waves travel up the plant, a
 * steady lean follows the flow, and `push` is a passing fish's wake (-1..1).
 */
export function plantBend(v: number, time: number, x: number, flow: number, limp: number, push: number): number {
  const lift = Math.pow(v, 1.6);
  const slow = Math.sin(time * 0.9 + x * 0.011 - v * 1.7);
  const quick = Math.sin(time * 2.1 + x * 0.023 - v * 3.1);
  return lift * limp * (flow * (0.05 + 0.075 * slow + 0.022 * quick) + push * 0.16);
}
