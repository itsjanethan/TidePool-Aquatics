/** Optional off-site programmes, show entries and the permanent collection log. */
import { clamp } from '../core/math';
import { getDecor } from '../data/catalog';
import { summarizeAquascape } from './aquascape';
import { spend, earn } from './economy';
import { fishInTank, isMature } from './fish';
import { nudgeRep } from './reputation';
import { dayOf, seasonOf, DAYS_PER_SEASON } from './time';
import type { GameState, TankState } from './types';

export interface Discovery {
  morphs: string[];
  bred: boolean;
  raised: boolean;
  photographed: boolean;
}
export interface Programme {
  stage: number;
  lilies: number;
  pondDays: number;
  aeration: boolean;
  workers: number;
  brood: number;
  food: number;
  moisture: number;
  exchanges: string[];
  exhibits: string[];
  visitors: number;
  lastAttendance: number;
  won: number;
  lastShow?: number;
  lastResult?: string;
}
export function initialProgramme(): Programme {
  return {
    stage: 6,
    lilies: 2,
    pondDays: 0,
    aeration: false,
    workers: 8,
    brood: 1,
    food: 3,
    moisture: 60,
    exchanges: [],
    exhibits: [],
    visitors: 0,
    lastAttendance: 0,
    won: 0,
  };
}
/** Updates the collection from the animals in the shop. Returns varieties never kept before. */
export function catalogue(s: GameState, photo?: string): Array<{ speciesId: string; morphId: string }> {
  const fresh: Array<{ speciesId: string; morphId: string }> = [];
  if (s.idle) return fresh;
  const book = (s.collection ??= {});
  for (const f of Object.values(s.fish)) {
    if (!f.alive || !f.tankId) continue;
    const d = (book[f.speciesId] ??= { morphs: [], bred: false, raised: false, photographed: false });
    if (!d.morphs.includes(f.morphId)) {
      d.morphs.push(f.morphId);
      fresh.push({ speciesId: f.speciesId, morphId: f.morphId });
    }
    if (f.origin === 'bred') {
      d.bred = true;
      if (isMature(f)) d.raised = true;
    }
    if (photo === f.id) d.photographed = true;
  }
  return fresh;
}

export const SITES = [
  { title: 'Aquatic gardens', cost: 8500, goals: ['habitats', 'palace'] },
  { title: 'Invertebrate house', cost: 10000, goals: ['mixed_reef', 'propagation'] },
  { title: 'International exchange', cost: 12500, goals: ['nursery', 'marine_fortnight'] },
  { title: 'Public aquarium', cost: 16000, goals: ['outfitter', 'teamwork'] },
];
export function nextSite(s: GameState) {
  const p = s.programme ?? initialProgramme(),
    site = SITES[p.stage - 6];
  if (!site) return null;
  const needs: string[] = [];
  if (s.shopLevel < 6) needs.push('Open the vivarium floor');
  for (const id of site.goals) if (!s.objectives[id]?.done) needs.push(id);
  if (p.stage === 7 && p.pondDays < 7) needs.push('Maintain the pond for seven healthy days');
  if (p.stage === 8 && p.workers < 40) needs.push('Grow the colony to 40 workers');
  if (p.stage === 9 && p.exchanges.length < 3) needs.push('Share three breeding records');
  if (s.money < site.cost) needs.push('Save £' + site.cost);
  return { site, needs, level: p.stage + 1 };
}
export function buildSite(s: GameState) {
  const next = nextSite(s);
  if (s.idle || !next || next.needs.length || !spend(s, next.site.cost, next.site.title)) return false;
  const p = (s.programme ??= initialProgramme());
  p.stage = next.level;
  return true;
}
export function pondTemperature(s: GameState) {
  return { Spring: 15, Summer: 26, Autumn: 17, Winter: 7 }[seasonOf(s.minute)];
}
export function maintain(s: GameState, action: 'air' | 'plant' | 'trim' | 'feed' | 'mist') {
  const p = s.programme;
  if (!p || s.idle || p.stage < 7) return false;
  if (action === 'air') {
    p.aeration = !p.aeration;
    return true;
  }
  if (action === 'plant' && p.lilies < 10 && spend(s, 20, 'Pond lilies')) {
    p.lilies++;
    return true;
  }
  if (action === 'trim' && p.lilies > 0) {
    p.lilies--;
    return true;
  }
  if (p.stage < 8) return false;
  if (action === 'feed' && p.food <= 10 && spend(s, 12, 'Ant food')) {
    p.food += 5;
    return true;
  }
  if (action === 'mist' && p.moisture < 90) {
    p.moisture = Math.min(100, p.moisture + 20);
    return true;
  }
  return false;
}
export function exchange(s: GameState, id: string) {
  const p = s.programme,
    d = s.collection?.[id];
  if (s.idle || !p || p.stage < 9 || !d?.raised || !d.photographed || p.exchanges.includes(id)) return false;
  p.exchanges.push(id);
  nudgeRep(s, 'knowledge', 5);
  earn(s, 350, 'Breeding record grant');
  return true;
}
export function toggleExhibit(s: GameState, id: string) {
  const p = s.programme;
  if (s.idle || !p || p.stage < 10 || !s.tanks[id]) return false;
  if (p.exhibits.includes(id)) {
    p.exhibits = p.exhibits.filter((i) => i !== id);
    return true;
  }
  if (p.exhibits.length >= 4 || !fishInTank(s, id).length) return false;
  p.exhibits.push(id);
  return true;
}
export function exhibitScore(s: GameState, t: TankState) {
  const animals = fishInTank(s, t.id, true);
  if (!animals.length || animals.some((f) => !f.alive || f.health < 80 || f.stress > 40)) return 0;
  const { beauty, layout } = summarizeAquascape(t);
  return Math.round(
    clamp(0.42 * beauty + 0.28 * layout + 0.3 * Math.min(...animals.map((f) => f.health - f.stress * 0.5)), 0, 100),
  );
}
export function show(s: GameState) {
  const index = Math.floor((dayOf(s.minute) - 1) / DAYS_PER_SEASON);
  const theme = ['Planted aquarium', 'Nano aquarium', 'Reef garden', 'Open exhibition'][index % 4];
  return {
    index,
    theme,
    eligible: (t: TankState) =>
      [
        !t.habitat && summarizeAquascape(t).plants >= 3,
        !t.habitat && t.litres <= 60,
        !!t.reef && t.decor.some((d) => getDecor(d.defId).kind === 'coral'),
        true,
      ][index % 4],
  };
}
export function enterShow(s: GameState, id: string) {
  const t = s.tanks[id],
    event = show(s);
  if (s.idle || s.shopLevel < 2 || !t || s.programme?.lastShow === event.index || !event.eligible(t)) return false;
  const score = exhibitScore(s, t);
  if (!score) return false;
  const p = (s.programme ??= initialProgramme());
  p.lastShow = event.index;
  const prize = score >= 90 ? 600 : score >= 80 ? 300 : score >= 70 ? 100 : 0;
  p.lastResult = event.theme + ' · ' + t.name + ' · ' + score + '/100 · ' + (prize ? '£' + prize : 'No prize');
  if (prize) {
    p.won++;
    earn(s, prize, event.theme);
    nudgeRep(s, 'aquascape', 3);
  }
  return true;
}
// Called once at midnight, before the ledger closes. The weather belongs to the day just ended.
export function closeProjects(s: GameState) {
  const p = s.programme;
  if (s.idle || !p || p.stage < 7) return;
  const season = seasonOf(s.minute - 1);
  if (p.aeration && !spend(s, 4, 'Pond pump')) p.aeration = false;
  if (p.lilies >= 2 && p.lilies <= 6 && (season !== 'Summer' || p.aeration)) {
    p.pondDays++;
    earn(s, 55, 'Garden tickets');
  }
  if (season !== 'Winter' && (dayOf(s.minute) - 1) % 4 === 0) p.lilies = Math.min(10, p.lilies + 1);
  if (p.stage < 8) return;
  if (p.food > 0 && p.moisture >= 40 && p.moisture <= 75) {
    p.workers = Math.min(250, p.workers + p.brood);
    p.brood = Math.min(8, Math.ceil(p.workers / 6));
  } else {
    p.brood = 0;
    p.workers = Math.max(2, p.workers - 2);
  }
  p.food = Math.max(0, p.food - 1);
  p.moisture = Math.max(0, p.moisture - 5);
  if (p.stage < 10) return;
  const scores = p.exhibits.map((id) => (s.tanks[id] ? exhibitScore(s, s.tanks[id]) : 0));
  p.lastAttendance = Math.floor(scores.reduce((a, b) => a + b, 0) / 6);
  p.visitors += p.lastAttendance;
  earn(s, p.lastAttendance * 4, 'Public aquarium tickets');
}
