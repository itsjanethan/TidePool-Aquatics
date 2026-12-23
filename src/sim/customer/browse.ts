/** What customers do in front of tanks, shelves and racks: look, judge, pick things up. */
import { clamp, round } from '../../core/math';
import { ARCHETYPES, THOUGHTS } from '../../data/customers';
import { RETAIL_ITEMS } from '../../data/retail';
import { getSpecies } from '../../data/species';
import { summarizeAquascape } from '../aquascape';
import { demandFor } from '../economy';
import { fishInTank, getMorph } from '../fish';
import { availablePlants } from '../plants';
import { availableFrags } from '../reef';
import { nudgeRep, overallReputation } from '../reputation';
import { availableRetail, retailPrice } from '../retail';
import type { CustomerState, FishEntity, GameState } from '../types';
import { type CustomerContext, fishPrice, goToQueue, hasPurchases, leave, plantPrice, priceRatio, propFloor, reservePlant, sellable, tankForSale, tankInteractTiles, think, walkTo } from './context';
import { checkoutQuote } from './till';

export function nextBrowseTarget(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  while (c.browseQueue.length) {
    const tid = c.browseQueue.shift()!;
    const tiles = tankInteractTiles(ctx, tid);
    if (!tiles.length) continue;
    const tile = ctx.rng.pick(tiles);
    if (walkTo(state, ctx, c, propFloor(tid), tile)) {
      c.currentTankId = tid;
      c.phase = 'browsing';
      c.waitMinutes = -1; // walking
      return;
    }
  }
  c.currentTankId = null;
  // Done browsing.
  if (c.goal === 'advice_stocking' || c.goal === 'problem') {
    if (hasPurchases(c)) goToQueue(state, ctx, c);
    else if (c.phase !== 'leaving') {
      c.phase = 'seeking_help';
      c.path = [];
    }
    return;
  }
  if (hasPurchases(c)) goToQueue(state, ctx, c);
  else leave(state, ctx, c, c.goal === 'buy_specific' || c.goal === 'buy_equipment' ? 'out of stock' : 'nothing caught their eye');
}

/** Equipment customer at a retail rack: picks up what they came for, or a bundle that covers it. */
export function evaluateRetail(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  const wants = (c.wants ?? []).filter((w) => !(c.equipment ?? []).includes(w));
  if (!wants.length) return;
  c.equipment ??= [];
  // Bigger or unfamiliar purchases often start with a question.
  if (!c.askedAdvice && (wants.length >= 2 || c.traits.experience < 0.35) && ctx.rng.chance(0.45)) {
    c.askedAdvice = true;
    c.browseQueue = [];
    c.phase = 'seeking_help';
    c.path = [];
    think(state, c, '?', 600);
    return;
  }
  let budget = c.traits.budget - checkoutQuote(state, c).total;
  // Several parts wanted: a bundle that covers them is tempting (and better for the shop).
  if (wants.length >= 2) {
    const bundle = RETAIL_ITEMS.filter((r) => r.contains && wants.every((w) => r.contains!.includes(w)) && availableRetail(state, r.id) > 0)
      .sort((a, b) => retailPrice(state, a.id) - retailPrice(state, b.id))[0];
    // Judged against what everything in the box would cost separately.
    const contents = bundle ? bundle.contains!.reduce((t, w) => t + retailPrice(state, w), 0) : 0;
    if (bundle && retailPrice(state, bundle.id) <= budget && ctx.rng.chance(retailPrice(state, bundle.id) <= contents * 0.95 ? 0.8 : 0.3)) {
      c.equipment.push(bundle.id);
      c.wants = [];
      think(state, c, 'A kit with everything!');
      return;
    }
  }
  let missing = 0;
  for (const w of wants) {
    if (availableRetail(state, w) <= 0) {
      missing++;
      continue;
    }
    const price = retailPrice(state, w);
    if (price > budget * 1.1) {
      think(state, c, ctx.rng.pick(THOUGHTS.pricey));
      continue;
    }
    c.equipment.push(w);
    budget -= price;
  }
  c.wants = (c.wants ?? []).filter((w) => !c.equipment!.includes(w));
  if (missing && !c.browseQueue.length) {
    think(state, c, 'Out of stock? Shame.');
    c.satisfaction -= 6;
  }
}

/** Customer looks over the potted plants on the shelf. */
export function evaluatePlants(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  const plants = availablePlants(state).sort((a, b) => b.size * b.health - a.size * a.health);
  if (!plants.length) return;
  const spent = checkoutQuote(state, c).total;
  let budget = c.traits.budget - spent;
  const chance = c.archetype === 'beginner' || c.archetype === 'hobbyist' ? 0.6 : 0.4;
  if (!ctx.rng.chance(chance)) return;
  const want = ctx.rng.int(1, c.traits.budget > 40 ? 3 : 2);
  for (const p of plants) {
    if ((c.plantUids?.length ?? 0) >= want) break;
    const price = plantPrice(state, p);
    if (price > budget) continue;
    reservePlant(c, p.uid, state);
    budget -= price;
  }
  if (c.plantUids.length) think(state, c, ctx.rng.pick(['Nice plants!', 'Ooh, a fern.', 'Lovely and healthy.']));
}

/** Customer looks over the coral frags on the frag rack. Enthusiasts pay for healthy, larger pieces. */
export function evaluateFrags(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  const frags = availableFrags(state).sort((a, b) => b.health * plantPrice(state, b) - a.health * plantPrice(state, a));
  if (!frags.length) return;
  let budget = c.traits.budget - checkoutQuote(state, c).total;
  const keen = c.archetype === 'enthusiast' ? 0.75 : c.archetype === 'hobbyist' ? 0.55 : 0.3;
  if (!ctx.rng.chance(keen)) return;
  const want = ctx.rng.int(1, c.traits.budget > 80 ? 3 : 2);
  let picked = 0;
  for (const p of frags) {
    if (picked >= want) break;
    // Experienced buyers pass on weak or bleached frags.
    if (p.health < 0.55 + c.traits.qualityFocus * 0.25) continue;
    const price = plantPrice(state, p);
    if (price > budget) continue;
    reservePlant(c, p.uid, state);
    budget -= price;
    picked++;
  }
  if (picked) think(state, c, ctx.rng.pick(['Gorgeous frag!', 'That colour!', 'One for my reef.']));
  else think(state, c, 'Nothing for my reef today.');
}

export function evaluateTank(state: GameState, ctx: CustomerContext, c: CustomerState, tankId: string): void {
  const { rng } = ctx;
  const tank = state.tanks[tankId];
  const all = fishInTank(state, tankId, true);
  const dead = all.filter((f) => !f.alive);
  const alive = all.filter((f) => f.alive);
  const scape = summarizeAquascape(tank);
  const dirt = tank.algae + tank.glassDirt + tank.water.cloudiness;

  if (dead.length) {
    c.satisfaction -= 10 + c.traits.ethics * 6;
    nudgeRep(state, 'welfare', -0.6);
    think(state, c, rng.pick(THOUGHTS.deadFish));
  } else if (alive.some((f) => f.health < 40)) {
    c.satisfaction -= 5;
    nudgeRep(state, 'welfare', -0.25);
    think(state, c, rng.pick(THOUGHTS.sickFish));
  } else if (dirt > 0.8) {
    c.satisfaction -= 4;
    nudgeRep(state, 'cleanliness', -0.3);
    think(state, c, rng.pick(THOUGHTS.dirtyTank));
  } else if (scape.beauty > 55) {
    c.satisfaction += 4;
    nudgeRep(state, 'aquascape', 0.25);
    think(state, c, rng.pick(THOUGHTS.lovelyTank));
  }

  const spent = c.basket.reduce((s, l) => s + l.unitPrice * l.fishIds.length, 0);
  let budgetLeft = c.traits.budget - spent;
  const candidates = tankForSale(state, tankId) ? alive.filter((f) => sellable(f)) : [];
  const bySpecies = new Map<string, FishEntity[]>();
  for (const f of candidates) {
    if (!bySpecies.has(f.speciesId)) bySpecies.set(f.speciesId, []);
    bySpecies.get(f.speciesId)!.push(f);
  }
  if (!bySpecies.size) return;

  const arch = ARCHETYPES.find((a) => a.id === c.archetype)!;
  const rep = overallReputation(state);
  const acceptRatio = 1.15 + rep / 400 + c.traits.qualityFocus * 0.1 - c.traits.negotiation * 0.1;

  const consider = (sid: string, wantQty: number, mustBuy: boolean) => {
    const pool = bySpecies.get(sid);
    if (!pool?.length) return;
    const ratio = priceRatio(state, sid);
    if (ratio > acceptRatio + 0.35 && !mustBuy) {
      think(state, c, rng.pick(THOUGHTS.pricey));
      nudgeRep(state, 'value', -0.2);
      return;
    }
    if (ratio < 0.85) think(state, c, rng.pick(THOUGHTS.bargain));
    // Picky customers pick the best fish first.
    const sorted = [...pool].sort((a, b) =>
      c.traits.qualityFocus > 0.5 ? b.quality * b.health - a.quality * a.health : rng.next() - 0.5,
    );
    const picked: FishEntity[] = [];
    for (const f of sorted) {
      if (picked.length >= wantQty) break;
      if (c.traits.qualityFocus > 0.7 && f.quality < 0.45) continue;
      const p = fishPrice(state, f);
      if (p > budgetLeft) continue;
      picked.push(f);
      budgetLeft -= p;
    }
    if (!picked.length) return;
    for (const f of picked) f.reservedBy = c.id;
    const unit = round(picked.reduce((s, f) => s + fishPrice(state, f), 0) / picked.length, 2);
    c.basket.push({ speciesId: sid, fishIds: picked.map((f) => f.id), unitPrice: unit });
  };

  if (c.goal === 'buy_specific') {
    const sid = c.goalData.speciesId!;
    const have = c.basket.filter((l) => l.speciesId === sid).reduce((s, l) => s + l.fishIds.length, 0);
    const want = (c.goalData.quantity ?? 1) - have;
    if (want > 0) {
      if (bySpecies.has(sid)) consider(sid, want, false);
      else if (!c.browseQueue.length && !c.basket.length) think(state, c, rng.pick(THOUGHTS.outOfStock));
    }
    return;
  }

  if (c.goal === 'browse') {
    const options = [...bySpecies.keys()];
    const appeal = (sid: string) => {
      const pool = bySpecies.get(sid)!;
      const sp = getSpecies(sid);
      const avgMorph = pool.reduce((s, f) => s + getMorph(sp, f.morphId).priceMultiplier * (0.6 + f.quality), 0) / pool.length;
      const fav = arch.favourites.includes(sid) ? 1.6 : 1;
      return avgMorph * fav * (0.7 + scape.beauty / 150);
    };
    const best = options.sort((a, b) => appeal(b) - appeal(a))[0];
    // Demand: when the town is flooded with one species, fewer people want more.
    const chance = clamp((0.25 + appeal(best) * 0.25 + c.satisfaction / 300 - (c.basket.length ? 0.35 : 0)) * demandFor(state, best), 0.05, 0.9);
    if (rng.chance(chance)) {
      const sp = getSpecies(best);
      const qty = sp.social === 'solitary' ? 1 : sp.social === 'shoal' ? rng.int(3, 6) : rng.int(1, 3);
      consider(best, qty, false);
    }
  }
}
