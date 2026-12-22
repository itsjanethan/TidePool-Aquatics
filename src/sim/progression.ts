/** Hourly goals and optional specialist challenges on each shop floor. */
import { getDecor } from '../data/catalog';
import { getSpecies } from '../data/species';
import { floorOfTank } from '../data/floors';
import { fishInTank, isMature } from './fish';
import { isLandAnimal, terraIssues } from './terrarium';
import { MARINE_SAFE } from './marine';

import { cycleStatus } from './water';
import { summarizeAquascape } from './aquascape';
import { overallReputation } from './reputation';
import type { GameState, TankState } from './types';

export interface ObjectiveDef {
  level?: number;
  count?: (s: GameState) => [number, number];
  id: string;
  title: string;
  hint: string;
  reward: number;
  check: (s: GameState) => boolean;
}

function thriving(s: GameState, t: TankState) {
  const residents = fishInTank(s, t.id, true);
  return residents.length > 0 && residents.every((f) => f.alive && f.health >= 85 && f.stress < 35);
}
function clean(t: TankState) {
  return cycleStatus(t.water) === 'cycled';
}
function stableMarine(s: GameState, t: TankState) {
  const salt = t.water.salinity ?? 0;
  return t.waterType === 'marine' && salt >= MARINE_SAFE[0] && salt <= MARINE_SAFE[1] && clean(t) && thriving(s, t);
}
function healthyEnclosure(s: GameState, t: TankState) {
  const fish = fishInTank(s, t.id);
  return (
    !!t.habitat &&
    thriving(s, t) &&
    fish.some((f) => isLandAnimal(getSpecies(f.speciesId))) &&
    fish.every((f) => !terraIssues(f, t, fish).length)
  );
}
// One independent streak per display. A missed check or a different tank
// cannot continue the previous streak. Old saves start counting on first use.
export function recordMarineHour(s: GameState) {
  if (s.idle || s.shopLevel < 3 || s.objectives.marine_fortnight?.done) return;
  const hour = Math.floor(s.minute / 60);
  const book = (s.marineHours ??= {});
  for (const t of Object.values(s.tanks)) {
    if (t.waterType !== 'marine') continue;
    const prev = book[t.id];
    if (prev?.hour === hour) continue;
    book[t.id] = { hour, streak: stableMarine(s, t) ? (prev?.hour === hour - 1 ? prev.streak : 0) + 1 : 0 };
  }
}
const streak = (s: GameState) => Math.max(0, ...Object.values(s.marineHours ?? {}).map((v) => v.streak));
const stock = (s: GameState) => Object.values(s.fish).filter((f) => f.alive && f.tankId);
const tanks = (s: GameState) => Object.values(s.tanks);
const colony = (t: TankState) =>
  new Set(
    t.decor
      .filter((d) => d.health >= 0.8 && d.size >= 0.8)
      .map((d) => getDecor(d.defId).coral?.group)
      .filter(Boolean),
  ).size;
function milestone(
  level: number,
  id: string,
  title: string,
  hint: string,
  reward: number,
  check: ObjectiveDef['check'],
  count?: ObjectiveDef['count'],
): ObjectiveDef {
  return { level, id, title, hint, reward, check: (s) => s.shopLevel >= level && check(s), count };
}
const wellbeing = 'All residents need 85+ health and under 35 stress.';
const chemistry = 'Cycle the filter and keep ammonia and nitrite below 0.1.';
const SPECIALIST: ObjectiveDef[] = [
  milestone(
    2,
    'temperate',
    'Coldwater showcase',
    'Stock an upstairs tank with a layout score of 75+. ' + chemistry + ' ' + wellbeing,
    125,
    (s) =>
      tanks(s).some((t) => floorOfTank(t.id) === 'upstairs' && clean(t) && thriving(s, t) && summarizeAquascape(t).layout >= 75),
  ),
  milestone(
    2,
    'nursery',
    'Raise a new generation',
    'Keep three home-bred animals to maturity with 85+ health.',
    175,
    (s) => grown(s) >= 3,
    (s) => [grown(s), 3],
  ),
  milestone(
    2,
    'bloodline',
    'Name a breeding line',
    'Establish a strain from the genetics screen of an eligible fish.',
    250,
    (s) => Object.keys(s.strains ?? {}).length > 0,
  ),
  milestone(
    3,
    'ocean',
    'First marine display',
    'Stock a marine tank and keep salinity at 32–36.5 ppt. ' + chemistry + ' ' + wellbeing,
    200,
    (s) => tanks(s).some((t) => stableMarine(s, t)),
  ),
  milestone(
    3,
    'marine_fortnight',
    'A fortnight at sea',
    'Pass the marine display check in the same tank for 336 consecutive hourly checks.',
    600,
    (s) => streak(s) >= 336,
    (s) => [streak(s), 336],
  ),
  milestone(
    4,
    'retail_range',
    'Build a showroom',
    'Stock six different lines of equipment in the basement.',
    125,
    (s) => range(s) >= 6,
    (s) => [range(s), 6],
  ),
  milestone(
    4,
    'outfitter',
    'Equipment specialist',
    'Sell ten equipment items through the till.',
    260,
    (s) => (s.stats.equipmentSold ?? 0) >= 10,
    (s) => [s.stats.equipmentSold ?? 0, 10],
  ),
  milestone(
    4,
    'teamwork',
    'A trusted team',
    'Have two current employees with 25 completed tasks each.',
    280,
    (s) => trained(s) >= 2,
    (s) => [trained(s), 2],
  ),
  milestone(
    5,
    'mixed_reef',
    'A living reef',
    'Grow soft, LPS and SPS colonies together to size 0.8+ and 80% health or better.',
    450,
    (s) => reefScore(s) >= 3,
    (s) => [reefScore(s), 3],
  ),
  milestone(
    5,
    'propagation',
    'Coral nursery',
    'Cut five coral frags using plugs. Give each donor time to recover.',
    300,
    (s) => (s.stats.fragsCut ?? 0) >= 5,
    (s) => [s.stats.fragsCut ?? 0, 5],
  ),
  milestone(
    6,
    'habitats',
    'From desert to rainforest',
    'Maintain an occupied vivarium and terrarium with no husbandry issues. ' + wellbeing,
    400,
    (s) => ['vivarium', 'terrarium'].every((k) => tanks(s).some((t) => t.habitat === k && healthyEnclosure(s, t))),
  ),
  milestone(
    6,
    'palace',
    'Two worlds in one',
    'Keep both land and aquatic residents together in a paludarium with no land care issues. ' + chemistry + ' ' + wellbeing,
    600,
    (s) =>
      tanks(s).some(
        (t) =>
          t.habitat === 'paludarium' &&
          clean(t) &&
          healthyEnclosure(s, t) &&
          fishInTank(s, t.id).some((f) => !isLandAnimal(getSpecies(f.speciesId))),
      ),
  ),
];
function grown(s: GameState) {
  return stock(s).filter((f) => f.origin === 'bred' && isMature(f) && f.health >= 85).length;
}
function range(s: GameState) {
  return Object.values(s.retail).filter((x) => x > 0).length;
}
function trained(s: GameState) {
  return s.staff.filter((m) => m.stats.tasksDone >= 25).length;
}
function reefScore(s: GameState) {
  return Math.max(
    0,
    ...tanks(s)
      .filter((t) => t.reef)
      .map(colony),
  );
}

export const OBJECTIVES: ObjectiveDef[] = [
  {
    id: 'first_feed',
    title: 'Feed a tank',
    hint: 'Walk up to a tank, press Z/Enter and choose Feed.',
    reward: 15,
    check: (s) => s.tankOrder.some((id) => s.tanks[id].lastFedMinute > 0),
  },
  {
    id: 'view_tank',
    title: 'Inspect an aquarium',
    hint: 'Choose View Tank from a tank menu to watch your fish up close.',
    reward: 15,
    check: (s) => !!s.objectives.view_tank?.progress,
  },
  {
    id: 'first_sale',
    title: 'Serve your first customer',
    hint: 'Customers with a basket queue at the till. Stand behind the counter and press Z.',
    reward: 20,
    check: (s) => s.stats.customersServed >= 1,
  },
  {
    id: 'good_advice',
    title: 'Give good advice',
    hint: 'Customers with a "?" want help. Talk to them and recommend suitable fish.',
    reward: 25,
    check: (s) => s.stats.goodAdvice >= 1,
  },
  {
    id: 'order_stock',
    title: 'Order new livestock',
    hint: 'Use the office PC (top right) to order fish from a supplier.',
    reward: 30,
    check: (s) => !!s.objectives.order_stock?.progress,
  },
  {
    id: 'cycle_c2',
    title: 'Cycle the new tank (C2)',
    hint: 'C2 is brand new. Add a little food or bacteria starter, then wait and test the water.',
    reward: 40,
    check: (s) => !!s.tanks.C2 && cycleStatus(s.tanks.C2.water) === 'cycled',
  },
  {
    id: 'aquascape',
    title: 'Create a beautiful tank',
    hint: 'Use Aquascape to add plants, wood and rocks until a tank layout scores 85+.',
    reward: 40,
    check: (s) => s.tankOrder.some((id) => summarizeAquascape(s.tanks[id]).layout >= 85),
  },
  {
    id: 'serve_10',
    title: 'Serve 10 customers',
    hint: 'Keep tanks clean and stocked to bring in more customers.',
    reward: 50,
    check: (s) => s.stats.customersServed >= 10,
  },
  {
    id: 'rep_50',
    title: 'Reach 2.5 stars reputation',
    hint: 'Clean tanks, healthy fish, good advice and fair prices all count.',
    reward: 75,
    check: (s) => overallReputation(s) >= 50,
  },
  {
    id: 'money_1500',
    title: 'Open the upstairs floor',
    hint: 'Save £1,200, then choose Shop Progression at the office PC to build six new tanks.',
    reward: 0,
    check: (s) => s.shopLevel >= 2,
  },
  ...SPECIALIST,
];

export function initObjectives(): GameState['objectives'] {
  const o: GameState['objectives'] = {};
  for (const d of OBJECTIVES) o[d.id] = { done: false, doneDay: null, progress: 0 };
  return o;
}

/** Marks a manual-progress objective (e.g. view_tank) as progressed. */
export function markObjective(state: GameState, id: string): void {
  const o = (state.objectives[id] ??= { done: false, doneDay: null, progress: 0 });
  o.progress = Math.max(1, o.progress + 1);
}

/** Checks objectives; returns newly completed ones (and pays rewards). */
export function checkObjectives(state: GameState): ObjectiveDef[] {
  const done: ObjectiveDef[] = [];
  if (state.idle) return done;
  for (const d of OBJECTIVES) {
    const o = (state.objectives[d.id] ??= { done: false, doneDay: null, progress: 0 });
    if (o.done) continue;
    if (d.check(state)) {
      o.done = true;
      o.doneDay = Math.floor(state.minute / 1440) + 1;
      if (d.reward) {
        state.money += d.reward;
        state.today.income += d.reward;
      }
      done.push(d);
    }
  }
  return done;
}

export function currentObjective(state: GameState): ObjectiveDef | null {
  const available = OBJECTIVES.filter((d) => (d.level ?? 1) <= state.shopLevel && !state.objectives[d.id]?.done);
  return available.find((d) => (d.level ?? 1) === state.shopLevel) ?? available[0] ?? null;
}
