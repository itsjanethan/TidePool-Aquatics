import { describe, expect, it } from 'vitest';
import { critterSquash, fishGait } from '../src/render/gait';
import { newPose, plantBend, SPINE, STEM, swimPose } from '../src/render/swim';

describe('swimming pose', () => {
  const base = { overhang: 1.2, phase: 1.2, amp: 0.9, from: 0, to: 0, turn: 1, lag: 0.4 };

  it('moves the tail more than the head', () => {
    let head = 0;
    let tail = 0;
    for (let i = 0; i < 24; i++) {
      const p = swimPose(newPose(), { ...base, phase: (i / 24) * Math.PI * 2 });
      head = Math.max(head, Math.abs(p.z[SPINE - 1]));
      tail = Math.max(tail, Math.abs(p.z[0]));
    }
    expect(tail).toBeGreaterThan(head * 1.5);
  });

  it('turns through every angle without a break', () => {
    let last: number[] | null = null;
    for (let t = 0; t <= 1.0001; t += 0.02) {
      const p = swimPose(newPose(), { ...base, amp: 0, from: 0, to: Math.PI, turn: t });
      const x = [...p.x];
      for (const v of x) expect(Number.isFinite(v)).toBe(true);
      if (last) for (let i = 0; i < x.length; i++) expect(Math.abs(x[i] - last[i])).toBeLessThan(0.16);
      last = x;
    }
  });
});

describe('gaits', () => {
  it('a clownfish waddles on the spot, a cory only when it moves, and most fish not at all', () => {
    const swing = (id: string, effort: number) => Math.max(...Array.from({ length: 60 }, (_, i) => Math.abs(fishGait(id, i * 0.05, 0, effort).roll)));
    expect(swing('clownfish', 0)).toBeGreaterThan(0.06);
    expect(swing('bronze_cory', 0)).toBeLessThan(0.001);
    expect(swing('bronze_cory', 1)).toBeGreaterThan(0.03);
    expect(swing('neon_tetra', 1)).toBe(0);
  });

  it('squash and stretch keeps the same volume and stays subtle', () => {
    for (const kind of ['shrimp', 'snail', 'crab', 'frog', 'gecko', 'spider'] as const) for (const leap of [null, 0.2, 0.5, 0.9, 1]) for (let t = 0; t < 4; t += 0.13) {
      const q = critterSquash({ kind, moving: t % 1 > 0.5, leap: kind === 'frog' ? leap : null, crouch: t % 0.3, time: t, seed: 1 });
      expect(q.x * q.y).toBeCloseTo(1);
      expect(Math.abs(q.y - 1)).toBeLessThan(0.21);
    }
  });
});

describe('plants', () => {
  it('stay rooted while their tips sway', () => {
    const out = new Array(STEM).fill(0);
    const bend = (v: number, t: number) => plantBend(v, t, 0.4, 1, 1, 0);
    for (let i = 0; i < STEM; i++) out[i] = bend(i / (STEM - 1), 2.2);
    expect(Math.abs(out[0])).toBeLessThan(0.02);
    const tips = Array.from({ length: 40 }, (_, k) => bend(1, k * 0.2));
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.01);
  });
});
