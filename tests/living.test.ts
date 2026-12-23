import { describe, it, expect } from 'vitest';
import { createSandbox } from '../src/dev/sandbox';
import { newGame } from '../src/sim/newGame';
import { deserialize, serialize } from '../src/sim/save';
import { fishInTank } from '../src/sim/fish';
import { checkObjectives, recordMarineHour, OBJECTIVES } from '../src/sim/progression';
import {
  buildSite,
  catalogue,
  closeProjects,
  enterShow,
  exchange,
  exhibitScore,
  maintain,
  nextSite,
  toggleExhibit,
} from '../src/sim/projects';
import { getSpecies } from '../src/data/species';
import { swimmer } from '../src/render/observe/swimmer';
import { release } from '../src/render/observe/form';
import { phenotypeOf } from '../src/sim/phenotype';

describe('Specialist campaign', () => {
  it('isolates early shops and restores old saves without repaying goals', () => {
    const s = newGame({ seed: 22 });
    const file = serialize(s, 'slot1');
    delete file.state.collection;
    delete file.state.objectives.nursery;
    const loaded = deserialize(file);
    expect(loaded.collection?.guppy).toBeDefined();
    expect(checkObjectives(loaded).every((o) => !o.level)).toBe(true);
    expect(checkObjectives(loaded)).toHaveLength(0);
    expect(buildSite(loaded)).toBe(false);
    expect(OBJECTIVES).toHaveLength(22);
  });
  it('records one check per hour per marine tank and resets on bad water or gaps', () => {
    const s = createSandbox();
    s.objectives.marine_fortnight.done = false;
    const t = s.tanks.M1;
    for (const other of Object.values(s.tanks)) if (other !== t && other.waterType === 'marine') other.water.salinity = 0;
    for (const f of fishInTank(s, t.id)) {
      f.health = 98;
      f.stress = 0;
    }
    t.water.salinity = 35;
    s.minute = 600;
    recordMarineHour(s);
    recordMarineHour(s);
    expect(s.marineHours?.M1.streak).toBe(1);
    s.minute += 60;
    t.water.salinity = 30;
    recordMarineHour(s);
    expect(s.marineHours?.M1.streak).toBe(0);
    t.water.salinity = 35;
    for (let i = 0; i < 335; i++) {
      s.minute += 60;
      recordMarineHour(s);
    }
    expect(checkObjectives(s).some((o) => o.id === 'marine_fortnight')).toBe(false);
    const saved = deserialize(serialize(s, 'slot1'));
    saved.minute += 60;
    recordMarineHour(saved);
    expect(checkObjectives(saved).some((o) => o.id === 'marine_fortnight')).toBe(true);
    expect(checkObjectives(saved)).toHaveLength(0);
    s.minute += 120;
    recordMarineHour(s);
    expect(s.marineHours?.M1.streak).toBe(1);
  });
  it('accepts one competition entry per season and rejects unhealthy exhibits', () => {
    const s = createSandbox();
    const f = fishInTank(s, 'M6')[0];
    for (const a of fishInTank(s, 'M6')) {
      a.health = 99;
      a.stress = 0;
    }
    f.health = 30;
    expect(exhibitScore(s, s.tanks.M6)).toBe(0);
    expect(enterShow(s, 'M6')).toBe(false);
    f.health = 100;
    expect(enterShow(s, 'M6')).toBe(true);
    expect(enterShow(s, 'M6')).toBe(false);
    s.minute += 28 * 1440;
    expect(enterShow(s, 'M6')).toBe(false);
  });
  it('the sandbox starts with every stage open and running', () => {
    const s = createSandbox();
    expect(s.shopLevel).toBe(6);
    expect(s.programme?.stage).toBe(10);
    expect(s.programme!.exhibits.every((id) => exhibitScore(s, s.tanks[id]) > 0)).toBe(true);
    expect(s.visitor?.offer).toBeTruthy();
  });
  it('opens all four sites, supports ant care, breeding grants and public exhibits', () => {
    const s = createSandbox();
    delete s.programme;
    for (const o of Object.values(s.objectives)) o.done = true;
    expect(buildSite(s)).toBe(true);
    expect(buildSite(s)).toBe(false);
    const p = s.programme!;
    for (let day = 1; day <= 7; day++) {
      s.minute = day * 1440;
      closeProjects(s);
    }
    expect(buildSite(s)).toBe(true);
    for (let i = 0; i < 20; i++) {
      s.minute += 1440;
      if (p.moisture < 45) maintain(s, 'mist');
      if (p.food < 2) maintain(s, 'feed');
      closeProjects(s);
    }
    expect(p.workers).toBeGreaterThanOrEqual(40);
    expect(buildSite(s)).toBe(true);
    for (const tank of ['A1', 'A2', 'A3']) {
      const f = fishInTank(s, tank)[0];
      f.origin = 'bred';
      f.ageDays = getSpecies(f.speciesId).maturityDays;
      catalogue(s, f.id);
      expect(exchange(s, f.speciesId)).toBe(true);
      expect(exchange(s, f.speciesId)).toBe(false);
    }
    expect(buildSite(s)).toBe(true);
    expect(nextSite(s)).toBeNull();
    expect(toggleExhibit(s, 'A1')).toBe(true);
    closeProjects(s);
    expect(p.visitors).toBeGreaterThan(0);
    expect(deserialize(serialize(s, 'slot1')).programme).toEqual(p);
  });
  it('freezes project, trading and award actions in Idle Mode', () => {
    const s = createSandbox();
    for (const o of Object.values(s.objectives)) o.done = true;
    buildSite(s);
    s.idle = true;
    const before = JSON.stringify(s);
    maintain(s, 'plant');
    toggleExhibit(s, 'M1');
    enterShow(s, 'M6');
    catalogue(s, fishInTank(s, 'M6')[0].id);
    closeProjects(s);
    checkObjectives(s);
    recordMarineHour(s);
    buildSite(s);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('animates volumetric bodies without changing saved animals', () => {
    const s = createSandbox();
    for (const id of ['A1', 'M6', 'M1', 'U5', 'B1']) {
      const f = fishInTank(s, id)[0],
        before = JSON.stringify(f);
      const model = swimmer(phenotypeOf(f), true);
      model.animate(2.3, 0.75);
      const geo = (model.root.children[0] as import('three').Mesh).geometry;
      geo.computeBoundingBox();
      expect(geo.boundingBox!.max.z - geo.boundingBox!.min.z).toBeGreaterThan(0.08);
      expect(JSON.stringify(f)).toBe(before);
      release(model.root);
    }
  });
});

describe('Delegation', () => {
  it('replenishes opted-in stock only, respects the cash reserve and never buys in Idle Mode', async () => {
    const { replenishRetail } = await import('../src/sim/retail');
    const s = createSandbox();
    s.retail = {};
    s.retailTargets = { tank_40: 2 };
    s.money = 520;
    expect(replenishRetail(s)).toBe(0);
    s.money = 600;
    s.idle = true;
    expect(replenishRetail(s)).toBe(0);
    s.idle = false;
    expect(replenishRetail(s)).toBe(2);
    expect(replenishRetail(s)).toBe(0);
    expect(s.money).toBe(556);
    expect(s.retail).toEqual({ tank_40: 2 });
  });
  it('limits each employee to one course in seven days across saves', async () => {
    const { trainStaff } = await import('../src/sim/staff');
    const s = createSandbox();
    const m = s.staff[0];
    m.skills.knowledge = 89;
    expect(trainStaff(s, m.id, 'knowledge').ok).toBe(true);
    expect(m.skills.knowledge).toBe(95);
    const loaded = deserialize(serialize(s, 'slot1'));
    expect(trainStaff(loaded, m.id, 'speed').ok).toBe(false);
    loaded.minute += 7 * 1440;
    expect(trainStaff(loaded, m.id, 'speed').ok).toBe(true);
  });
});
