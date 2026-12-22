import { describe, expect, it } from 'vitest';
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
