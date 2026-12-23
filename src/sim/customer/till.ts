/** Serving: quotes, haggling, add-ons and the sale itself. */
import { clamp, round } from '../../core/math';
import type { Rng } from '../../core/rng';
import { getDecor, getDryGood } from '../../data/catalog';
import { THOUGHTS } from '../../data/customers';
import { getRetailItem } from '../../data/retail';
import type { FloorLayout } from '../../data/shopLayout';
import { getSpecies } from '../../data/species';
import { earn, noteSold } from '../economy';
import { availablePlants } from '../plants';
import { nudgeRep } from '../reputation';
import { retailPrice } from '../retail';
import type { CustomerState, FishEntity, GameState } from '../types';
import { type CustomerContext, customerFloor, fishPrice, leave, plantPrice, priceRatio, queueCustomers, reservePlant, think } from './context';

/** Adds the best affordable potted plant to the basket. Returns true if accepted. */
export function offerPlant(state: GameState, c: CustomerState, rng: Rng): boolean {
  const spent = checkoutQuote(state, c).total;
  const p = availablePlants(state).filter((x) => plantPrice(state, x) <= c.traits.budget - spent + 2).sort((a, b) => b.size - a.size)[0];
  if (!p) return false;
  if (!rng.chance(clamp(0.35 + (1 - c.traits.experience) * 0.3, 0.1, 0.85))) {
    c.satisfaction -= 2;
    return false;
  }
  reservePlant(c, p.uid, state);
  return true;
}

export function servingCustomer(state: GameState, layout: FloorLayout): CustomerState | null {
  const spot = layout.queue[0];
  const c = queueCustomers(state)[0];
  if (!c || c.phase !== 'queueing') return null;
  if (Math.round(c.x) !== spot.x || Math.round(c.y) !== spot.y) return null;
  return c;
}

export function helpableCustomerNear(state: GameState, x: number, y: number, floor = state.player.floor): CustomerState | null {
  let best: CustomerState | null = null;
  let bestD = 1.6;
  for (const c of state.customers) {
    if (c.phase !== 'waiting_help' && c.phase !== 'seeking_help') continue;
    if (customerFloor(c) !== floor || c.helpedBy) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d <= bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

export function customerAt(state: GameState, x: number, y: number, floor = state.player.floor): CustomerState | null {
  return state.customers.find((c) => c.phase !== 'gone' && customerFloor(c) === floor && Math.hypot(c.x - x, c.y - y) < 0.7) ?? null;
}

export interface QuoteLine {
  label: string;
  qty: number;
  unit: number;
  total: number;
}

export function checkoutQuote(state: GameState, c: CustomerState): { lines: QuoteLine[]; total: number } {
  const lines: QuoteLine[] = [];
  for (const l of c.basket) {
    const fish = l.fishIds.map((id) => state.fish[id]).filter((f): f is FishEntity => !!f && f.alive);
    if (!fish.length) continue;
    const total = round(fish.reduce((s, f) => s + fishPrice(state, f), 0), 2);
    lines.push({ label: getSpecies(l.speciesId).commonName, qty: fish.length, unit: round(total / fish.length, 2), total });
  }
  const plantGroups = new Map<string, number[]>();
  for (const uid of c.plantUids ?? []) {
    const p = state.storage.plants.find((x) => x.uid === uid);
    if (!p) continue;
    const arr = plantGroups.get(p.defId) ?? [];
    arr.push(plantPrice(state, p));
    plantGroups.set(p.defId, arr);
  }
  for (const [defId, prices] of plantGroups) {
    const total = round(prices.reduce((a, b) => a + b, 0), 2);
    lines.push({ label: `${getDecor(defId).name} (${getDecor(defId).kind === 'coral' ? 'frag' : 'plant'})`, qty: prices.length, unit: round(total / prices.length, 2), total });
  }
  for (const id of c.addOns) {
    const g = getDryGood(id);
    lines.push({ label: g.name, qty: 1, unit: g.retail, total: g.retail });
  }
  for (const id of c.equipment ?? []) {
    const price = retailPrice(state, id);
    lines.push({ label: getRetailItem(id).name, qty: 1, unit: price, total: price });
  }
  return { lines, total: round(lines.reduce((s, l) => s + l.total, 0), 2) };
}

/** Returns a counter-offer if this customer wants to haggle, else null. */
export function counterOffer(state: GameState, c: CustomerState, rng: Rng): number | null {
  if (c.negotiated) return null;
  const { total } = checkoutQuote(state, c);
  if (total < 4) return null;
  const avgRatio = c.basket.length
    ? c.basket.reduce((s, l) => s + priceRatio(state, l.speciesId), 0) / c.basket.length
    : 1;
  const wants = c.traits.negotiation > 0.55 || (avgRatio > 1.2 && rng.chance(0.6));
  if (!wants) return null;
  c.negotiated = true;
  const offer = total * (1 - 0.1 - c.traits.negotiation * 0.15);
  return Math.max(0.5, Math.round(offer * 2) / 2);
}

/** Chance (0..1) a customer accepts the player's counter price. */
export function acceptChance(c: CustomerState, offer: number, asked: number): number {
  const gap = clamp((asked - offer) / Math.max(1, offer), 0, 1);
  return clamp(1 - gap * (1.5 + c.traits.negotiation * 2.5), 0.05, 0.98);
}

export interface SaleResult {
  total: number;
  fishCount: number;
  plantCount: number;
}

export function completeSale(state: GameState, ctx: CustomerContext, c: CustomerState, finalTotal: number): SaleResult {
  if (state.idle) return { total: 0, fishCount: 0, plantCount: 0 };
  // Defensive: a fish marked not for sale never leaves the shop, even if it
  // somehow sits in a basket. It stays, the reservation is cleared and its
  // price comes off the total.
  for (const l of c.basket) {
    const kept = l.fishIds.filter((id) => state.fish[id]?.notForSale);
    if (!kept.length) continue;
    for (const id of kept) state.fish[id].reservedBy = null;
    l.fishIds = l.fishIds.filter((id) => !kept.includes(id));
    finalTotal = Math.max(0, round(finalTotal - l.unitPrice * kept.length, 2));
  }
  c.basket = c.basket.filter((l) => l.fishIds.length > 0);
  const quote = checkoutQuote(state, c);
  const avgRatio = c.basket.length ? c.basket.reduce((s, l) => s + priceRatio(state, l.speciesId), 0) / c.basket.length : 1;
  let fishCount = 0;
  for (const l of c.basket) {
    for (const id of l.fishIds) {
      const f = state.fish[id];
      if (!f || !f.alive) continue;
      fishCount++;
      noteSold(state, f.speciesId, 1);
      // Sold fish leave the simulation. Ancestors with descendants are kept for lineage.
      if (f.offspringCount > 0) {
        f.tankId = null;
        f.reservedBy = null;
        f.originDetail += ' (sold)';
      } else {
        delete state.fish[id];
      }
    }
  }
  for (const id of c.addOns) state.dryGoods[id] = Math.max(0, (state.dryGoods[id] ?? 0) - 1);
  if (c.equipment?.length) state.stats.equipmentSold = (state.stats.equipmentSold ?? 0) + c.equipment.length;
  for (const id of c.equipment ?? []) state.retail[id] = Math.max(0, (state.retail[id] ?? 0) - 1);
  c.equipment = [];
  const plantCount = (c.plantUids ?? []).length;
  state.storage.plants = state.storage.plants.filter((p) => !(c.plantUids ?? []).includes(p.uid));
  state.stats.plantsSold = (state.stats.plantsSold ?? 0) + plantCount;
  c.plantUids = [];
  c.basket = [];
  c.addOns = [];
  earn(state, finalTotal, `Sale to ${c.name}`);
  ctx.onEvent?.({ type: 'sold', customer: c, total: finalTotal });
  state.today.fishSold += fishCount;
  state.today.customersServed += 1;
  state.stats.totalFishSold += fishCount;
  state.stats.customersServed += 1;
  const p = state.profiles[c.profileId];
  if (p) p.totalSpent = round(p.totalSpent + finalTotal, 2);

  // Value perception and service.
  const discount = quote.total > 0 ? 1 - finalTotal / quote.total : 0;
  c.satisfaction += discount * 60 + 6;
  nudgeRep(state, 'value', clamp(discount * 8 + (1 - avgRatio) * 2, -1, 1.5));
  const waited = state.minute - c.arrivedMinute;
  if (waited < 40) nudgeRep(state, 'service', 0.4);
  think(state, c, ctx.rng.pick(THOUGHTS.happy), 8);
  leave(state, ctx, c, 'served');
  return { total: finalTotal, fishCount, plantCount };
}

export function refuseSale(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  c.satisfaction -= 15;
  think(state, c, ctx.rng.pick(THOUGHTS.angry), 8);
  leave(state, ctx, c, 'refused', true);
}

/** Customer considers an add-on. Returns true if they accept. */
export function offerAddOn(state: GameState, c: CustomerState, goodId: string, rng: Rng): boolean {
  if ((state.dryGoods[goodId] ?? 0) <= c.addOns.filter((x) => x === goodId).length) return false;
  if (c.addOns.includes(goodId)) return false;
  const base = goodId === 'conditioner' ? 0.45 : 0.25;
  const p = clamp(base + (1 - c.traits.experience) * 0.35 - c.traits.negotiation * 0.2, 0.05, 0.9);
  if (rng.chance(p)) {
    c.addOns.push(goodId);
    return true;
  }
  c.satisfaction -= 2;
  return false;
}
