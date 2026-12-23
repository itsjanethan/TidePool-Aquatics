/**
 * Body language. The behaviour code decides where an animal goes; this adds
 * how it carries itself on the way: a clownfish waddles, a goldfish rolls, a
 * cory shuffles, a frog gathers itself before a jump. Pure functions of time,
 * so they are easy to test and cost nothing.
 */

interface Gait {
  /** Side-to-side roll in radians. */
  roll: number;
  /** Rise and fall, as a share of body height. */
  bob: number;
  /** Cycles per second. */
  hz: number;
  /** How much of it remains when hanging still (0..1). */
  still: number;
}

const PLAIN: Gait = { roll: 0, bob: 0, hz: 1, still: 0 };

const GAITS: Record<string, Gait> = {
  // Paddles with its side fins, so the whole fish wobbles even when it goes nowhere.
  clownfish: { roll: 0.1, bob: 0.13, hz: 1.7, still: 0.9 },
  // Round body, small tail: rolls like a boat.
  fancy_goldfish: { roll: 0.055, bob: 0.05, hz: 0.9, still: 0.45 },
  // Hangs in the water, barely rising and falling.
  banggai_cardinal: { roll: 0.012, bob: 0.07, hz: 0.45, still: 1 },
  royal_gramma: { roll: 0.07, bob: 0.04, hz: 0.35, still: 1 },
  // Shuffles along the bottom with its nose down.
  bronze_cory: { roll: 0.05, bob: 0.035, hz: 3.1, still: 0 },
  // Stops to look at things, nodding.
  german_blue_ram: { roll: 0.05, bob: 0.03, hz: 0.7, still: 0.8 },
  paradise_fish: { roll: 0.03, bob: 0.03, hz: 0.5, still: 0.9 },
  // Always hurrying.
  zebra_danio: { roll: 0.02, bob: 0.03, hz: 2.6, still: 0 },
};

/** Extra roll (radians) and lift (share of body height) for a fish right now. `effort` is 0..1 of top speed. */
export function fishGait(speciesId: string, time: number, seed: number, effort: number): { roll: number; lift: number } {
  const g = GAITS[speciesId] ?? PLAIN;
  if (g === PLAIN) return { roll: 0, lift: 0 };
  const much = g.still + (1 - g.still) * Math.min(1, effort * 1.6);
  const w = time * g.hz * Math.PI * 2 + seed;
  return { roll: Math.sin(w) * g.roll * much, lift: Math.sin(w * 0.5 + 1.3) * g.bob * much };
}

export interface Squash { x: number; y: number; roll: number }

export interface CritterMove {
  kind: 'shrimp' | 'snail' | 'crab' | 'frog' | 'gecko' | 'spider';
  moving: boolean;
  /** Progress through a leap 0..1, or null on the ground. */
  leap: number | null;
  /** Seconds until the next leap (small and positive while gathering for it). */
  crouch: number;
  time: number;
  seed: number;
}

/** Stretch and squash for animals on the ground. Volume is kept: taller means narrower. */
export function critterSquash(m: CritterMove): Squash {
  let y = 1;
  let roll = 0;
  if (m.kind === 'frog') {
    if (m.leap !== null) {
      // Long in flight, squashed for a moment on landing.
      y = m.leap < 0.82 ? 1 + 0.12 * Math.sin((m.leap / 0.82) * Math.PI) : 1 - 0.2 * Math.sin(((m.leap - 0.82) / 0.18) * Math.PI);
    } else if (m.crouch > 0 && m.crouch < 0.28) y = 1 - 0.16 * Math.sin((1 - m.crouch / 0.28) * Math.PI * 0.5);
    else y = 1 + 0.022 * Math.sin(m.time * 5.2 + m.seed);
  } else if (m.kind === 'snail') {
    // The foot ripples: long and low, then gathered up.
    if (m.moving) y = 1 - 0.05 * Math.sin(m.time * 1.6 + m.seed);
  } else if (m.kind === 'crab') {
    if (m.moving) {
      roll = 0.05 * Math.sin(m.time * 11 + m.seed);
      y = 1 + 0.03 * Math.abs(Math.sin(m.time * 11 + m.seed));
    }
  } else if (m.kind === 'gecko') {
    if (m.moving) roll = 0.035 * Math.sin(m.time * 7 + m.seed);
    else y = 1 + 0.014 * Math.sin(m.time * 2.1 + m.seed);
  } else if (m.kind === 'shrimp') {
    y = 1 + 0.025 * Math.sin(m.time * (m.moving ? 9 : 2.4) + m.seed);
  } else if (m.kind === 'spider' && !m.moving) y = 1 + 0.01 * Math.sin(m.time * 1.2 + m.seed);
  return { x: 1 / y, y, roll };
}
