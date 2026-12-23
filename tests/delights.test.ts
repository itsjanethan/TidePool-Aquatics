import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { birthFry } from '../src/sim/breeding';
import { COLLECTION_STEPS, claimCollection, nextCollectionStep, TOTAL_VARIETIES, varietiesFound } from '../src/sim/collection';
import { comingUp } from '../src/sim/comingUp';
import { createFish, varietyName } from '../src/sim/fish';
import { familyOf } from '../src/sim/lineage';
import { newGame } from '../src/sim/newGame';
import { catalogue } from '../src/sim/projects';
import { deserialize, serialize } from '../src/sim/save';
import { Simulation } from '../src/sim/simulation';
import { acceptVisitor, rollVisitor } from '../src/sim/visitor';
import { SPECIES } from '../src/data/species';

describe('collection', () => {
  it('reports each new variety once and pays each step once', () => {
    const s = newGame({ seed: 5 });
    expect(catalogue(s)).toEqual([]);
    createFish(s, new Rng(1), { speciesId: 'neon_tetra', morphId: 'gold', origin: 'supplier', tankId: 'A1' });
    const sp = SPECIES.find((x) => x.id === 'neon_tetra')!;
    const extra = sp.morphs.map((m) => m.id).filter((m) => !s.collection!.neon_tetra?.morphs.includes(m));
    for (const m of extra) createFish(s, new Rng(1), { speciesId: 'neon_tetra', morphId: m, origin: 'supplier', tankId: 'A1' });
    expect(catalogue(s).length).toBeGreaterThan(0);
    expect(catalogue(s)).toEqual([]);
    s.collection = Object.fromEntries(SPECIES.map((x) => [x.id, { morphs: x.morphs.map((m) => m.id), bred: false, raised: false, photographed: false }]));
    expect(varietiesFound(s)).toBe(TOTAL_VARIETIES);
    const money = s.money;
    expect(claimCollection(s)).toHaveLength(COLLECTION_STEPS.length);
    expect(s.money - money).toBeCloseTo(COLLECTION_STEPS.reduce((n, x) => n + x.reward, 0));
    expect(claimCollection(s)).toHaveLength(0);
    expect(nextCollectionStep(s)).toBeNull();
  });

  it('never repeats a word in a variety name', () => {
    for (const sp of SPECIES) for (const m of sp.morphs) {
      const words = varietyName(sp.id, m.id).toLowerCase().split(' ');
      expect(words[0], varietyName(sp.id, m.id)).not.toBe(words[1]);
    }
  });
});

describe('family records', () => {
  it('remembers parents and grandparents after they have gone, through a save', () => {
    let s = newGame({ seed: 9 });
    const rng = new Rng(3);
    const adult = (sex: 'male' | 'female') => createFish(s, rng, { speciesId: 'guppy', origin: 'supplier', tankId: 'A1', sex });
    const [gm, gf, dad] = [adult('female'), adult('male'), adult('male')];
    const mum = birthFry(s, rng, gm, gf, s.tanks.A1, 3)[0];
    mum.sex = 'female';
    mum.name = 'Biscuit';
    const kids = birthFry(s, rng, mum, dad, s.tanks.A1, 4);
    for (const gone of [gm, gf, dad, mum]) delete s.fish[gone.id];
    s = deserialize(JSON.parse(JSON.stringify(serialize(s, 'x'))));
    const fam = familyOf(s, s.fish[kids[0].id]);
    expect(fam.parents[0]?.name).toBe('Biscuit');
    expect(fam.grandparents[0]?.id).toBe(gm.id);
    expect(fam.siblings).toHaveLength(3);
  });

  it('keeps the records to a sensible size', () => {
    const s = newGame({ seed: 9 });
    const rng = new Rng(4);
    for (let i = 0; i < 260; i++) {
      const [a, b] = (['female', 'male'] as const).map((sex) => createFish(s, rng, { speciesId: 'guppy', origin: 'supplier', tankId: 'A1', sex }));
      const young = birthFry(s, rng, a, b, s.tanks.A1, 2);
      for (const f of [a, b, ...young]) delete s.fish[f.id];
    }
    expect(Object.keys(s.lineage!).length).toBeLessThanOrEqual(704);
  });
});

describe('travelling dealer', () => {
  it('calls every few days with something a tank can house, for one day', () => {
    const s = newGame({ seed: 21 });
    s.money = 500;
    const rng = new Rng(8);
    const visits: number[] = [];
    for (let d = 1; d <= 30; d++) if (rollVisitor(s, rng, d)) visits.push(d);
    expect(visits.length).toBeGreaterThanOrEqual(5);
    expect(Math.min(...visits.slice(1).map((v, i) => v - visits[i]))).toBeGreaterThanOrEqual(3);
    while (!s.visitor?.offer) rollVisitor(s, rng, visits[visits.length - 1] + 10);
    const before = Object.keys(s.fish).length;
    const offer = s.visitor.offer;
    expect(acceptVisitor(s, rng).ok).toBe(true);
    expect(Object.keys(s.fish).length).toBe(before + 1);
    const pet = Object.values(s.fish).pop()!;
    expect(pet.morphId).toBe(offer.morphId);
    expect(pet.notForSale).toBe(true);
    expect(acceptVisitor(s, rng).ok).toBe(false);
  });
});

describe('coming up', () => {
  it('lists births and deliveries soonest first', () => {
    const s = newGame({ seed: 2 });
    const mum = createFish(s, new Rng(2), { speciesId: 'guppy', origin: 'supplier', tankId: 'A1', sex: 'female' });
    mum.name = 'Pepper';
    mum.pregnancy = { daysRemaining: 1.4, fryCount: 12 };
    s.orders.push({ id: 'o1', supplierId: 'riverside', lines: [{ speciesId: 'neon_tetra', quantity: 8, tankId: 'A2', unitCost: 1 }], placedDay: 1, arrivalDay: 2, total: 8 });
    const list = comingUp(s);
    expect(list[0].text).toMatch(/8 Neon Tetra arrive tomorrow/);
    expect(list.some((p) => /Pepper is due to give birth in 2 days/.test(p.text))).toBe(true);
    expect(list.map((p) => p.days)).toEqual([...list.map((p) => p.days)].sort((a, b) => a - b));
  });

  it('old saves without any of this still load and play', () => {
    const s = newGame({ seed: 3 });
    const file = JSON.parse(JSON.stringify(serialize(s, 'x')));
    for (const k of ['collection', 'collectionStep', 'lineage', 'visitor', 'bestDay', 'restock']) delete file.state[k];
    const back = deserialize(file);
    const sim = new Simulation(back);
    sim.advance(3 * 1440);
    expect(comingUp(back)).toBeInstanceOf(Array);
    expect(back.bestDay).toBeDefined();
    expect(back.minute).toBe(s.minute + 3 * 1440);
  });
});
