/** How long a careful player takes to reach each milestone. Guards the early game against becoming a grind. */
import { describe, expect, it } from 'vitest';
import { runBot } from './helpers/bot';
import { EXPANSIONS } from '../src/data/expansions';
import { buyExpansion } from '../src/sim/expansion';
import { checkObjectives } from '../src/sim/progression';
import { approveSafe, makeStockProposal } from '../src/sim/proposals';
import type { StaffEntity } from '../src/sim/types';
import { dayOf } from '../src/sim/time';

function pace(seed: number, days: number) {
  const built: Record<string, number> = {};
  const money: number[] = [];
  runBot(days, seed, {
    breedingTanks: ['A1', 'B1'],
    // The bot cannot decorate, so give it the decorating goal.
    setup: (sim) => { sim.state.objectives.aquascape = { done: true, doneDay: 1, progress: 1 }; },
    onDay: (sim) => {
      const s = sim.state;
      money.push(Math.round(s.money));
      checkObjectives(s);
      const next = EXPANSIONS.find((e) => !s.unlocks.floors.includes(e.floor));
      if (next && buyExpansion(s, next.id).ok) built[next.id] = dayOf(s.minute);
      // A sensible player fills the new tanks: borrow the stock team's judgement for what to buy.
      if (s.shopLevel < 2 || s.money < 250) return;
      const adviser = { id: 'adviser', skills: { cleaning: 50, service: 50, speed: 50, knowledge: 85 } } as StaffEntity;
      for (let i = 0; i < 3; i++) {
        const p = makeStockProposal(s, sim.rng, adviser);
        if (p) s.proposals.push(p);
      }
      approveSafe(s);
      s.proposals = [];
    },
  });
  return { built, money };
}

describe('early-game pacing', () => {
  it('opens a second new floor within the first six weeks', () => {
    const { built, money } = pace(77, 60);
    console.log(`pace 77: ${JSON.stringify(built)} money ${money.filter((_, i) => i % 5 === 0).join(' ')}`);
    expect(built.advanced).toBeLessThanOrEqual(42);
    expect(built.advanced).toBeGreaterThan(built.coldwater + 6);
  }, 60_000);

  it('reaches the first expansion within the first dozen days', () => {
    for (const seed of [11, 404]) {
      const { built, money } = pace(seed, 24);
      console.log(`pace ${seed}: ${JSON.stringify(built)} money ${money.filter((_, i) => i % 3 === 0).join(' ')}`);
      expect(built.coldwater, 'first new floor').toBeLessThanOrEqual(14);
      expect(built.coldwater, 'still a goal to work towards').toBeGreaterThanOrEqual(5);
    }
  }, 60_000);
});
