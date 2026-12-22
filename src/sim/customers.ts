/**
 * CustomerSystem + CustomerAI. Customers are simulated entities that walk the
 * shop grid, browse tanks, reserve fish, queue at the till, ask for advice and
 * leave. The renderer only draws them.
 */
import { clamp, round } from '../core/math';
import type { Rng } from '../core/rng';
import { ARCHETYPES, type ArchetypeDef, FIRST_NAMES, PROBLEMS, THOUGHTS } from '../data/customers';
import { GROUND_FLOOR_ID } from '../data/floors';
import { EQUIPMENT_WANTS, getRetailItem } from '../data/retail';
import { SPECIES, getSpecies } from '../data/species';
import { evaluateFrags, evaluatePlants, evaluateRetail, evaluateTank, nextBrowseTarget } from './customer/browse';
import { type CustomerContext, FRAG_RACK, MAX_CUSTOMERS, MAX_PROFILES, PLANT_SHELF, WALK_TILES_PER_MINUTE, customerFloor, gridOf, leave, setPath, tankForSale, think } from './customer/context';
import { fishInTank, newId } from './fish';
import type { Pt } from './pathfinding';
import { availablePlants } from './plants';
import { availableFrags } from './reef';
import { nudgeRep, overallReputation } from './reputation';
import { retailUnlocked } from './retail';
import { dayOf, isShopOpen, weekdayOf } from './time';
import type { CustomerGoal, CustomerProfile, CustomerState, GameState } from './types';
import { hopStairs, stepPath } from './walker';

// The rest of a visit lives in ./customer; everything is available from here.
export { WALK_TILES_PER_MINUTE, MAX_CUSTOMERS, MAX_PROFILES, type CustomerContext, type CustomerEvent, fishPrice, priceRatio, customerFloor, queueCustomers, PLANT_SHELF, FRAG_RACK, plantPrice, PLANT_PRICE_KEY, FRAG_PRICE_KEY, leave, tankForSale, sellable, inStockSpecies } from './customer/context';
export { type EquipmentOption, equipmentOptions, equipmentCovers, resolveEquipmentAdvice, type AdviceResult, adviceSetupText, resolveAdvice, COMPLAINT_PROBLEM, problemFor, resolveProblem } from './customer/advice';
export { offerPlant, servingCustomer, helpableCustomerNear, customerAt, type QuoteLine, checkoutQuote, counterOffer, acceptChance, type SaleResult, completeSale, refuseSale, offerAddOn } from './customer/till';

function rangeOf(rng: Rng, r: [number, number]): number {
  return rng.range(r[0], r[1]);
}

export interface SpawnOptions {
  goal?: CustomerGoal;
  archetype?: string;
  patience?: number;
  problemId?: string;
}

export function spawnCustomer(state: GameState, ctx: CustomerContext, opts: SpawnOptions = {}): CustomerState {
  const { rng, layout } = ctx;
  const profiles = Object.values(state.profiles);
  let profile: CustomerProfile | undefined;
  if (!opts.archetype && profiles.length && rng.chance(Math.min(0.45, 0.1 + profiles.length * 0.02))) {
    const day = dayOf(state.minute);
    const candidates = profiles.filter((p) => day - p.lastVisitDay >= 1 && !state.customers.some((c) => c.profileId === p.id));
    if (candidates.length) profile = rng.weighted(candidates, (p) => 0.3 + p.loyalty / 50 + (p.grievance ? 1 : 0));
  }
  const arch: ArchetypeDef = profile
    ? ARCHETYPES.find((a) => a.id === profile!.archetype) ?? ARCHETYPES[0]
    : opts.archetype
      ? ARCHETYPES.find((a) => a.id === opts.archetype) ?? ARCHETYPES[0]
      : rng.weighted(ARCHETYPES, (a) => (a.floor && !state.unlocks.floors.includes(a.floor) ? 0 : a.weight) * (a.id === 'enthusiast' ? 0.5 + state.reputation.quality / 50 : 1));

  if (!profile) {
    profile = {
      id: newId(state, 'p'),
      name: rng.pick(FIRST_NAMES),
      archetype: arch.id,
      appearance: rng.int(0, 1_000_000),
      visits: 0,
      loyalty: 20,
      lastVisitDay: 0,
      totalSpent: 0,
      grievance: false,
    };
    state.profiles[profile.id] = profile;
    // Keep the profile list bounded.
    // Keep the profile list bounded: forget the least attached customers first.
    const ids = Object.keys(state.profiles);
    if (ids.length > MAX_PROFILES) {
      const inShop = new Set(state.customers.map((c) => c.profileId));
      const removable = ids
        .map((id) => state.profiles[id])
        .filter((p) => p.id !== profile!.id && !inShop.has(p.id) && !p.grievance)
        .sort((x, y) => x.loyalty + x.visits * 5 - (y.loyalty + y.visits * 5));
      for (const p of removable.slice(0, ids.length - MAX_PROFILES)) delete state.profiles[p.id];
    }
  }

  let goal: CustomerGoal = opts.goal ?? rng.weighted(Object.keys(arch.goals) as CustomerGoal[], (g) => arch.goals[g] ?? 0);
  // With the basement retail floor open, some visitors come in just for equipment.
  if (!opts.goal && retailUnlocked(state) && rng.chance(0.22)) goal = 'buy_equipment';
  let problemId = opts.problemId;
  if (profile.grievance && !opts.goal) {
    goal = 'problem';
    problemId = 'complaint';
  }

  const traits = {
    budget: round(rangeOf(rng, arch.budget) * (1 + profile.loyalty / 200), 2),
    experience: rangeOf(rng, arch.experience),
    patience: opts.patience ?? rangeOf(rng, arch.patience),
    negotiation: rangeOf(rng, arch.negotiation),
    ethics: rangeOf(rng, arch.ethics),
    qualityFocus: rangeOf(rng, arch.qualityFocus),
  };

  const goalData: CustomerState['goalData'] = {};
  if (goal === 'buy_specific') {
    const pool = arch.favourites.length ? arch.favourites : SPECIES.filter((s) => s.starter).map((s) => s.id);
    const sid = rng.pick(pool);
    const sp = getSpecies(sid);
    goalData.speciesId = sid;
    goalData.quantity = sp.social === 'shoal' ? rng.int(3, 8) : sp.social === 'solitary' ? 1 : rng.int(2, 4);
  } else if (goal === 'advice_stocking') {
    goalData.tankLitres = rng.pick(arch.tankSizes);
    goalData.heated = rng.chance(arch.heatedChance);
    if (arch.habitats?.length) goalData.habitat = rng.pick(arch.habitats);
  } else if (goal === 'problem') {
    goalData.problemId = problemId ?? rng.pick(PROBLEMS).id;
  }
  const want = goal === 'buy_equipment' ? rng.weighted(EQUIPMENT_WANTS.filter((w) => state.unlocks.marine || !w.items.includes('skimmer')), (w) => w.weight) : null;

  const door = layout.door ?? layout.playerStart;
  const c: CustomerState = {
    id: newId(state, 'c'),
    profileId: profile.id,
    name: profile.name,
    archetype: arch.id,
    appearance: profile.appearance,
    traits,
    goal,
    goalData,
    phase: 'entering',
    x: door.x,
    y: door.y,
    path: [],
    facing: 'up',
    browseQueue: [],
    currentTankId: null,
    waitMinutes: 0,
    patienceLeft: 35 + traits.patience * 70,
    basket: [],
    addOns: [],
    plantUids: [],
    satisfaction: 60 + profile.loyalty * 0.15,
    thought: null,
    thoughtUntil: 0,
    returning: profile.visits > 0,
    walkPhase: 0,
    arrivedMinute: state.minute,
    queueIndex: -1,
    negotiated: false,
    floor: GROUND_FLOOR_ID,
    pending: null,
    helpedBy: null,
    wants: want ? [...want.items] : undefined,
    equipment: [],
  };
  if (want) c.traits.budget = round(c.traits.budget + want.items.reduce((t, id) => t + getRetailItem(id).retail, 0) * rng.range(0.9, 1.3), 2);
  profile.visits += 1;
  profile.lastVisitDay = dayOf(state.minute);
  state.customers.push(c);
  planAfterEntering(state, ctx, c);
  ctx.onEvent?.({ type: 'arrived', customer: c });
  return c;
}

function planAfterEntering(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  const { rng } = ctx;
  if (c.goal === 'advice_stocking' || c.goal === 'problem') {
    // Glance at one tank first, then look for the shopkeeper.
    c.browseQueue = rng.chance(0.5) ? [rng.pick(state.tankOrder)] : [];
    c.phase = c.browseQueue.length ? 'browsing' : 'seeking_help';
  } else if (c.goal === 'buy_equipment') {
    c.browseQueue = rng.shuffle(['retail1', 'retail2', 'retail3']).slice(0, 2);
    c.phase = 'browsing';
    if (c.wants?.length) think(state, c, EQUIPMENT_WANTS.find((w) => w.items.join() === c.wants!.join())?.story ?? 'Need some kit.', 10);
  } else if (c.goal === 'buy_specific') {
    const sid = c.goalData.speciesId!;
    const withSpecies = state.tankOrder.filter((id) => tankForSale(state, id) && fishInTank(state, id).some((f) => f.speciesId === sid));
    c.browseQueue = withSpecies.length ? withSpecies.slice(0, 2) : [rng.pick(state.tankOrder)];
    c.phase = 'browsing';
  } else {
    const n = rng.int(2, 4);
    const pool = [...state.tankOrder];
    c.browseQueue = [];
    for (let i = 0; i < n && pool.length; i++) c.browseQueue.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
    // Potted plants for sale sit on the shelves; some browsers look there too.
    if (availablePlants(state).length && rng.chance(0.45)) c.browseQueue.splice(rng.int(0, c.browseQueue.length), 0, PLANT_SHELF);
    // Reef keepers come for the frag rack.
    if (state.unlocks.floors.includes('reef') && availableFrags(state).length && rng.chance(c.archetype === 'enthusiast' || c.archetype === 'hobbyist' ? 0.45 : 0.2)) c.browseQueue.splice(rng.int(0, c.browseQueue.length), 0, FRAG_RACK);
    c.phase = 'browsing';
  }
  nextBrowseTarget(state, ctx, c);
}

export function updateCustomers(state: GameState, ctx: CustomerContext, dtMin: number): void {
  // Spawning.
  const open = isShopOpen(state.minute);
  // A bigger shop (more floors) draws more people and has room for them.
  const level = Math.max(1, state.shopLevel ?? 1);
  if (open && state.customers.filter((c) => c.phase !== 'gone').length < MAX_CUSTOMERS + (level - 1) * 3) {
    const rep = overallReputation(state);
    const wd = weekdayOf(state.minute);
    const weekend = wd === 'Sat' || wd === 'Sun' ? 1.35 : 1;
    const perHour = (1.45 + (rep / 100) * 2.9) * weekend * (1 + (level - 1) * 0.45);
    if (ctx.rng.chance(1 - Math.exp(-(perHour / 60) * dtMin))) spawnCustomer(state, ctx);
  }

  for (const c of state.customers) {
    if (c.phase === 'gone') continue;
    if (c.thought && state.minute > c.thoughtUntil) c.thought = null;

    // Walk along path.
    if (stepPath(c, WALK_TILES_PER_MINUTE * dtMin, dtMin)) continue;
    // Reached stairs on the way to another floor.
    if (c.pending) {
      hopStairs(state, (f) => gridOf(ctx, f), c);
      continue;
    }

    // Arrived somewhere: act according to phase.
    switch (c.phase) {
      case 'browsing': {
        if (!open && c.basket.length === 0) {
          leave(state, ctx, c, 'closing time');
          break;
        }
        if (c.waitMinutes < 0) {
          c.waitMinutes = ctx.rng.range(3, 8);
          c.facing = 'up';
        }
        c.waitMinutes -= dtMin;
        if (c.waitMinutes <= 0) {
          if (c.currentTankId === PLANT_SHELF) evaluatePlants(state, ctx, c);
          else if (c.currentTankId === FRAG_RACK) evaluateFrags(state, ctx, c);
          else if (c.currentTankId?.startsWith('retail')) evaluateRetail(state, ctx, c);
          else if (c.currentTankId && state.tanks[c.currentTankId]) evaluateTank(state, ctx, c, c.currentTankId);
          if (c.phase === 'browsing') nextBrowseTarget(state, ctx, c);
        }
        break;
      }
      case 'to_queue':
        c.phase = 'queueing';
        c.facing = 'up';
        break;
      case 'queueing':
      case 'waiting_help': {
        c.patienceLeft -= dtMin;
        if (c.phase === 'queueing') c.facing = 'up';
        if (c.patienceLeft < 15 && !c.thought) think(state, c, ctx.rng.pick(THOUGHTS.waiting), 8);
        if (c.patienceLeft <= 0) {
          think(state, c, ctx.rng.pick(THOUGHTS.angry), 10);
          c.satisfaction -= 30;
          nudgeRep(state, 'service', -1.5);
          leave(state, ctx, c, 'waited too long', true);
        }
        if (c.phase === 'waiting_help' && !c.helpedBy) {
          const dist = state.player.floor === customerFloor(c) ? Math.hypot(state.player.x - c.x, state.player.y - c.y) : 99;
          if (dist > 2.5) c.phase = 'seeking_help';
        }
        break;
      }
      case 'seeking_help': {
        if (!open && !c.basket.length) {
          leave(state, ctx, c, 'closing time');
          break;
        }
        c.patienceLeft -= dtMin * 0.5;
        if (c.helpedBy) break;
        // The shopkeeper is on another floor: wait for them (or a member of staff).
        if (state.player.floor !== customerFloor(c)) {
          c.waitMinutes += dtMin * 0.3;
          if (c.waitMinutes > 45) leave(state, ctx, c, 'could not find help', true);
          break;
        }
        const dist = Math.hypot(state.player.x - c.x, state.player.y - c.y);
        if (dist <= 1.6) {
          c.phase = 'waiting_help';
          if (!c.thought) think(state, c, '?', 600);
          ctx.onEvent?.({ type: 'needs_help', customer: c });
          // Face the player.
          const dx = state.player.x - c.x;
          const dy = state.player.y - c.y;
          c.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
        } else {
          const target = nearestFreeNeighbour(gridOf(ctx, customerFloor(c)), state.player.x, state.player.y, c.x, c.y);
          if (!target || !setPath(ctx, c, target)) {
            c.waitMinutes += dtMin;
            if (c.waitMinutes > 30) leave(state, ctx, c, 'could not find help', true);
          } else {
            // Re-evaluate frequently by limiting the walked path.
            c.path = c.path.slice(0, 3);
          }
        }
        if (c.patienceLeft <= 0) {
          c.satisfaction -= 25;
          nudgeRep(state, 'service', -1);
          leave(state, ctx, c, 'nobody helped', true);
        }
        break;
      }
      case 'leaving': {
        c.phase = 'gone';
        finishVisit(state, c);
        ctx.onEvent?.({ type: 'left', customer: c, happy: c.satisfaction >= 55 });
        break;
      }
      case 'entering':
        nextBrowseTarget(state, ctx, c);
        break;
      default:
        break;
    }
  }
  state.customers = state.customers.filter((c) => c.phase !== 'gone');
}

export function nearestFreeNeighbour(grid: boolean[][], px: number, py: number, fromX: number, fromY: number): Pt | null {
  const cx = Math.round(px);
  const cy = Math.round(py);
  const cands: Pt[] = [];
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = cx + dx;
    const y = cy + dy;
    if (grid[y]?.[x]) cands.push({ x, y });
  }
  cands.sort((a, b) => Math.hypot(a.x - fromX, a.y - fromY) - Math.hypot(b.x - fromX, b.y - fromY));
  return cands[0] ?? null;
}

function finishVisit(state: GameState, c: CustomerState): void {
  const p = state.profiles[c.profileId];
  if (!p) return;
  p.loyalty = clamp(p.loyalty + (c.satisfaction - 55) / 5, 0, 100);
  nudgeRep(state, 'service', clamp((c.satisfaction - 55) / 30, -1.5, 1.2));
}
