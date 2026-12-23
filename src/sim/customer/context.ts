/** Shared pieces of a customer visit: prices, movement, the queue, thoughts and leaving. */
import { round } from '../../core/math';
import type { Rng } from '../../core/rng';
import { getDecor } from '../../data/catalog';
import { GROUND_FLOOR_ID, findProp } from '../../data/floors';
import type { FloorLayout } from '../../data/shopLayout';
import { SPECIES, getSpecies } from '../../data/species';
import { priceFor } from '../economy';
import { fishValue } from '../fish';
import type { Pt } from '../pathfinding';
import { plantValue } from '../plants';
import type { CustomerState, FishEntity, GameState } from '../types';
import { walkTo as walkToShared, floorOfWalker, pathTo } from '../walker';

export const WALK_TILES_PER_MINUTE = 1.0;

export const MAX_CUSTOMERS = 7;

export const MAX_PROFILES = 80;

export interface CustomerContext {
  /** Ground floor: street door, till and queue. */
  layout: FloorLayout;
  /** Customer walk grid of the ground floor. */
  grid: boolean[][];
  /** Customer walk grids for every floor, by id. */
  grids?: Record<string, boolean[][]>;
  rng: Rng;
  onEvent?: (e: CustomerEvent) => void;
}

export type CustomerEvent =
  | { type: 'arrived'; customer: CustomerState }
  | { type: 'left'; customer: CustomerState; happy: boolean }
  | { type: 'needs_help'; customer: CustomerState }
  | { type: 'queued'; customer: CustomerState }
  | { type: 'lost'; customer: CustomerState; reason: string }
  | { type: 'sold'; customer: CustomerState; total: number };

/** Sale price for an individual fish given the player's species price. */
export function fishPrice(state: GameState, f: FishEntity): number {
  const sp = getSpecies(f.speciesId);
  const base = priceFor(state, sp.id, sp.retailPrice);
  return Math.max(0.1, round(fishValue(f) * (base / sp.retailPrice), 2));
}

export function priceRatio(state: GameState, speciesId: string): number {
  const sp = getSpecies(speciesId);
  return priceFor(state, speciesId, sp.retailPrice) / sp.retailPrice;
}

export function customerFloor(c: { floor?: string }): string {
  return floorOfWalker(c);
}

export function gridOf(ctx: CustomerContext, floor: string): boolean[][] {
  return ctx.grids?.[floor] ?? ctx.grid;
}

/** Path on the customer's current floor. */
export function setPath(ctx: CustomerContext, c: CustomerState, to: Pt): boolean {
  return pathTo((f) => gridOf(ctx, f), c, to);
}

/** Walks to a tile on any unlocked floor, taking stairs on the way. */
export function walkTo(state: GameState, ctx: CustomerContext, c: CustomerState, floor: string, to: Pt): boolean {
  return walkToShared(state, (f) => gridOf(ctx, f), c, floor, to);
}

export function tankInteractTiles(_ctx: CustomerContext, tankId: string): Pt[] {
  return findProp(tankId)?.prop.interact ?? [];
}

export function propFloor(id: string): string {
  return findProp(id)?.floor ?? GROUND_FLOOR_ID;
}

export function queueCustomers(state: GameState): CustomerState[] {
  return state.customers
    .filter((c) => (c.phase === 'queueing' || c.phase === 'to_queue') && c.queueIndex >= 0)
    .sort((a, b) => a.queueIndex - b.queueIndex);
}

export function goToQueue(state: GameState, ctx: CustomerContext, c: CustomerState): void {
  const q = queueCustomers(state);
  c.queueIndex = q.length ? q[q.length - 1].queueIndex + 1 : 0;
  c.phase = 'to_queue';
  reindexQueue(state, ctx);
  ctx.onEvent?.({ type: 'queued', customer: c });
}

export function reindexQueue(state: GameState, ctx: CustomerContext): void {
  const q = queueCustomers(state);
  q.forEach((qc, i) => {
    qc.queueIndex = i;
    const spot = ctx.layout.queue[Math.min(i, ctx.layout.queue.length - 1)];
    const atSpot = customerFloor(qc) === ctx.layout.id && Math.round(qc.x) === spot.x && Math.round(qc.y) === spot.y && qc.path.length === 0 && !qc.pending;
    if (!atSpot) {
      walkTo(state, ctx, qc, ctx.layout.id, spot);
      qc.phase = 'to_queue';
    }
  });
}

export function think(state: GameState, c: CustomerState, text: string, minutes = 6): void {
  c.thought = text;
  c.thoughtUntil = state.minute + minutes;
}

export const PLANT_SHELF = 'shelf1';

/** Coral frags for sale on the reef floor. */
export const FRAG_RACK = 'fragrack';

export function hasPurchases(c: CustomerState): boolean {
  return c.basket.length > 0 || c.addOns.length > 0 || (c.plantUids?.length ?? 0) > 0 || (c.equipment?.length ?? 0) > 0;
}

export function reservePlant(c: CustomerState, uid: string, state: GameState): void {
  const p = state.storage.plants.find((x) => x.uid === uid);
  if (!p || p.reservedBy) return;
  p.reservedBy = c.id;
  (c.plantUids ??= []).push(uid);
}

/** Sale price of a potted plant or coral frag (player can scale all plant prices and all frag prices). */
export function plantPrice(state: GameState, p: { defId: string; size: number; health: number }): number {
  const key = getDecor(p.defId).kind === 'coral' ? FRAG_PRICE_KEY : PLANT_PRICE_KEY;
  return round(plantValue(p) * (state.prices[key] ?? 1), 2);
}

export const PLANT_PRICE_KEY = '_plants';

export const FRAG_PRICE_KEY = '_frags';

export function releaseReservations(state: GameState, c: CustomerState): void {
  for (const uid of c.plantUids ?? []) {
    const p = state.storage.plants.find((x) => x.uid === uid);
    if (p && p.reservedBy === c.id) p.reservedBy = null;
  }
  c.plantUids = [];
  c.equipment = [];
  for (const line of c.basket) {
    for (const id of line.fishIds) {
      const f = state.fish[id];
      if (f && f.reservedBy === c.id) f.reservedBy = null;
    }
  }
  c.basket = [];
}

export function leave(state: GameState, ctx: CustomerContext, c: CustomerState, reason: string, lost = false): void {
  if (c.phase === 'leaving' || c.phase === 'gone') return;
  releaseReservations(state, c);
  c.queueIndex = -1;
  c.phase = 'leaving';
  c.helpedBy = null;
  walkTo(state, ctx, c, ctx.layout.id, ctx.layout.door ?? ctx.layout.playerStart);
  if (lost) {
    state.today.customersLost += 1;
    ctx.onEvent?.({ type: 'lost', customer: c, reason });
  }
  reindexQueue(state, ctx);
}

/** Species with sellable stock right now. */
/** Customers may only buy from tanks marked for sale (the default). */
export function tankForSale(state: GameState, tankId: string): boolean {
  return state.tanks[tankId]?.forSale !== false;
}

/** A fish customers could take home: healthy, not fry, not already reserved, not kept back by the player. */
export function sellable(f: FishEntity): boolean {
  return f.alive && !f.reservedBy && !f.notForSale && f.health > 55 && f.sizeCm / f.adultSizeCm > 0.3;
}

export function inStockSpecies(state: GameState): string[] {
  const set = new Set<string>();
  for (const id in state.fish) {
    const f = state.fish[id];
    if (f.tankId && tankForSale(state, f.tankId) && sellable(f)) set.add(f.speciesId);
  }
  return SPECIES.map((s) => s.id).filter((id) => set.has(id));
}
