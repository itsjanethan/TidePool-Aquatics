/**
 * Staff suggestions: what stock, equipment and tank fittings the team would buy
 * next, and what happens when the player says yes. Staff never spend money on
 * their own unless the player gives them a daily restocking allowance.
 */
import { round } from '../core/math';
import type { Rng } from '../core/rng';
import { getDecor } from '../data/catalog';
import { getRetailItem } from '../data/retail';
import { getSpecies, SPECIES } from '../data/species';
import { summarizeAquascape } from './aquascape';
import { assessSpeciesForSetup } from './compat';
import { demandFor, overdraftLimit } from './economy';
import { fishInTank, newId } from './fish';
import { coverPercent } from './habitat';
import { idleRefusal } from './idle';
import { lineWarnings, outstandingLines, projectedStocking } from './orderCheck';
import { MAX_DECOR } from './plants';
import { buyRetailStock, retailItemsFor, retailUnlocked, stockSpace, stockSpaceUsed } from './retail';
import { getSupplier, placeOrder, suppliersFor } from './supplier';
import { addDecor, type ActionResult } from './tank';
import { caveSuggestions, coverSuggestions, diagnoseTank } from './tankDiagnostics';
import { habitatRefusal, isLandAnimal, landVolume, setupHeated } from './terrarium';
import { dayOf } from './time';
import type { GameState, StaffEntity, StaffProposal, TankState } from './types';

/** Most of one species staff will put in a single order. */
const MAX_LINE = 24;
/** How full staff are willing to stock a tank. */
const FULL = 0.85;

/** Species the shop may stock at its current level. */
export function speciesAvailable(state: GameState, speciesId: string): boolean {
  const sp = SPECIES.find((s) => s.id === speciesId);
  if (!sp) return false;
  return (sp.shopLevel ?? 1) <= state.shopLevel || state.unlocks.species.includes(speciesId);
}

/** How well a species would do in one of the shop's tanks as it stands (0..1), counting livestock already on order. */
function homeScore(state: GameState, speciesId: string, t: TankState): number {
  const sp = getSpecies(speciesId);
  if (habitatRefusal(sp, t)) return 0;
  const land = isLandAnimal(sp);
  if (!land && (t.waterType ?? 'freshwater') !== sp.waterType) return 0;
  const residents = new Set([...fishInTank(state, t.id).map((f) => f.speciesId), ...outstandingLines(state, t.id).map((l) => l.speciesId)]);
  let score = assessSpeciesForSetup(sp.id, {
    litres: land ? landVolume(t) : t.litres, lengthCm: t.lengthCm, heated: setupHeated(t), temperature: t.water.temperature,
    residentSpecies: [...residents], waterType: t.waterType ?? 'freshwater', habitat: t.habitat,
  }).score;
  if (!land && (t.water.ph < sp.ph.min || t.water.ph > sp.ph.max)) score -= 0.5;
  return score;
}

/** The tank that would suit one more of a species best, or null if none is good enough. */
export function bestHome(state: GameState, speciesId: string): string | null {
  const ranked = state.tankOrder
    .map((id) => ({ id, fit: homeScore(state, speciesId, state.tanks[id]), full: projectedStocking(state, id, []) }))
    .filter((x) => x.fit >= 0.6 && x.full < 0.95)
    .sort((a, b) => b.fit - b.full * 0.3 - (a.fit - a.full * 0.3));
  return ranked[0]?.id ?? null;
}

interface StockIdea { sid: string; supplierId: string; unitCost: number; available: number; worth: number }

/** Order suggestion from real demand, empty tanks and what will live well in them. Knowledge decides how sensible it is. */
export function makeStockProposal(state: GameState, rng: Rng, m: StaffEntity): StaffProposal | null {
  const knowledge = m.skills.knowledge / 100;
  const inShop = new Map<string, number>();
  for (const f of Object.values(state.fish)) if (f.alive && f.tankId) inShop.set(f.speciesId, (inShop.get(f.speciesId) ?? 0) + 1);
  for (const l of outstandingLines(state)) inShop.set(l.speciesId, (inShop.get(l.speciesId) ?? 0) + l.quantity);
  const ideas: StockIdea[] = [];
  for (const sup of suppliersFor(state)) {
    for (const st of state.suppliers[sup.id]?.stock ?? []) {
      if (!speciesAvailable(state, st.speciesId)) continue;
      const sp = getSpecies(st.speciesId);
      // Leave room for anything already suggested from the same supplier stock.
      const promised = openProposals(state).filter((p) => p.stock?.supplierId === sup.id && p.stock.speciesId === sp.id).reduce((n, p) => n + p.stock!.quantity, 0);
      const available = st.available - promised;
      if (available <= 0) continue;
      const have = inShop.get(sp.id) ?? 0;
      const scarcity = have < sp.minGroupSize ? 1.6 : have < 12 ? 1 : 0.35;
      // What a typical batch would earn, so a tank is not given over to fish that barely pay for their food.
      const batch = Math.min(available, sp.social === 'solitary' ? 3 : 12);
      const profit = Math.max(0.2, sp.retailPrice - st.unitCost) * Math.sqrt(batch);
      ideas.push({ sid: sp.id, supplierId: sup.id, unitCost: st.unitCost, available, worth: demandFor(state, sp.id) * scarcity * Math.sqrt(profit) * rng.range(0.85, 1.15) });
    }
  }
  if (!ideas.length) return null;
  ideas.sort((a, b) => b.worth - a.worth);
  // Sharper staff look at the best opportunities; others start further down the list.
  const start = rng.int(0, Math.round((1 - knowledge) * 4));
  const tanks = state.tankOrder.map((id) => state.tanks[id]).filter((t) => t.forSale !== false);
  for (const idea of [...ideas.slice(start), ...ideas.slice(0, start)].slice(0, 14)) {
    const p = stockIdea(state, rng, m, idea, tanks, knowledge, inShop);
    if (p) return p;
  }
  return null;
}

/** Turns one idea into an order for the best tank that has room, or null if nothing suits. */
function stockIdea(state: GameState, rng: Rng, m: StaffEntity, idea: StockIdea, tanks: TankState[], knowledge: number, inShop: Map<string, number>): StaffProposal | null {
  const sp = getSpecies(idea.sid);
  const homes = tanks
    .map((t) => ({ t, fit: homeScore(state, sp.id, t), room: 1 - Math.min(1, projectedStocking(state, t.id, [])) }))
    .filter((x) => x.room > 0.2 && x.fit > 0.2)
    .sort((a, b) => b.fit + b.room * 0.4 - (a.fit + a.room * 0.4));
  const good = homes.filter((x) => x.fit >= 0.7);
  // Knowledgeable staff choose a proper home; others now and then pick a poor one (and the warnings will say so).
  const dest = (rng.chance(0.5 + knowledge * 0.5) ? good[0] : homes[Math.min(homes.length - 1, rng.int(0, 2))])?.t;
  if (!dest) return null;
  const minOrder = getSupplier(idea.supplierId).minOrder ?? 0;
  const most = Math.min(idea.available, sp.social === 'solitary' ? 3 : MAX_LINE);
  const fits = (n: number) => projectedStocking(state, dest.id, [{ speciesId: sp.id, quantity: n, tankId: dest.id }]) < FULL;
  let qty = Math.min(most, sp.social === 'solitary' ? 1 : Math.max(sp.minGroupSize, 2));
  while (qty < most && fits(qty + 1)) qty++;
  if (qty <= 0 || qty * idea.unitCost < minOrder) return null;
  const cost = round(qty * idea.unitCost, 2);
  // Keep a little cash back, except when the shelves are nearly bare: then restocking comes first.
  const total = [...inShop.values()].reduce((a, b) => a + b, 0);
  const bare = total < tanks.length * 3;
  if (bare ? state.money - cost < -overdraftLimit(state) * 0.8 : state.money < cost + 60) return null;
  const line = { speciesId: sp.id, quantity: qty, tankId: dest.id };
  const have = inShop.get(sp.id) ?? 0;
  const demand = demandFor(state, sp.id);
  return {
    ...blank(state, m, 'stock'),
    title: `Order ${qty} ${sp.commonName} for ${dest.name}`,
    reason: `${have ? `We only have ${have} ${sp.commonName} left` : `We have no ${sp.commonName}`} and demand is ${demand >= 0.95 ? 'good' : 'soft'}. ${dest.name} is ${dest.litres}L at ${dest.water.temperature.toFixed(0)}°C. They sell for about £${sp.retailPrice.toFixed(2)}; cost £${idea.unitCost.toFixed(2)} each.`,
    warnings: lineWarnings(state, line, [line]).filter((w) => w.severity === 'warn').map((w) => w.text),
    stock: { speciesId: sp.id, quantity: qty, supplierId: idea.supplierId, tankId: dest.id, unitCost: idea.unitCost },
  };
}

/** Everyday equipment staff try to keep on the shelf, most wanted first. */
const SHELF_STAPLES = ['heater_50', 'filter_sponge', 'air_pump', 'tank_60', 'heater_150', 'filter_hob', 'light_led', 'tank_40', 'air_stone', 'gravel_vac', 'filter_media', 'bundle_starter', 'net'];

/** Reorder of an equipment line that has run low. */
export function makeRetailProposal(state: GameState, m: StaffEntity): StaffProposal | null {
  if (!retailUnlocked(state)) return null;
  const sold = new Set(retailItemsFor(state).map((r) => r.id));
  const spare = stockSpace(state) - stockSpaceUsed(state);
  for (const id of SHELF_STAPLES) {
    if (!sold.has(id) || (state.retail[id] ?? 0) > 1 || (state.retailTargets?.[id] ?? 0) > 0) continue;
    if (openProposals(state).some((p) => p.retail?.itemId === id)) continue;
    const def = getRetailItem(id);
    const quantity = Math.min(def.wholesale > 30 ? 2 : 4, Math.floor(spare / def.space));
    const cost = round(quantity * def.wholesale, 2);
    if (quantity < 1 || state.money < cost + 100) continue;
    const left = state.retail[id] ?? 0;
    return {
      ...blank(state, m, 'retail'),
      title: `Restock ${quantity} ${def.name}`,
      reason: `${left ? 'Only one left' : 'None left'} on the shelf, and customers ask for these every day. They sell for £${def.retail.toFixed(2)}; cost £${def.wholesale.toFixed(2)} each.`,
      warnings: [],
      retail: { itemId: id, quantity, cost },
    };
  }
  return null;
}

function blank(state: GameState, m: StaffEntity, kind: StaffProposal['kind']): Pick<StaffProposal, 'id' | 'staffId' | 'kind' | 'createdMinute' | 'status' | 'delivered'> {
  return { id: newId(state, 'pr'), staffId: m.id, kind, createdMinute: state.minute, status: 'pending', delivered: false };
}

/** What a suggestion would cost if approved now. */
export function proposalCost(p: StaffProposal): number {
  return round(p.stock ? p.stock.quantity * p.stock.unitCost : p.aquascape?.cost ?? p.retail?.cost ?? 0, 2);
}

const fail = (message: string): ActionResult => ({ ok: false, message, minutes: 0 });

/** Habitat fix suggestion: a decor item for a tank lacking cover or caves. The real sim predicts the effect. */
export function makeAquascapeProposal(state: GameState, rng: Rng, m: StaffEntity): StaffProposal | null {
  for (const id of rng.shuffle([...state.tankOrder])) {
    const t = state.tanks[id];
    const r = diagnoseTank(state, t);
    const issue = r.issues.find((i) => i.id === 'cover' || i.id === 'caves');
    if (!issue || t.decor.length >= MAX_DECOR) continue;
    const all = issue.id === 'cover' ? coverSuggestions(t, 8).map((s) => s.defId) : caveSuggestions(8, t).map((s) => s.defId);
    // Only things the shop can actually buy yet.
    const sugg = all.filter((d) => (getDecor(d).level ?? 1) <= state.shopLevel).slice(0, 3);
    if (!sugg.length) continue;
    // Knowledgeable staff pick the most effective item, others any of the three.
    const defId = rng.chance(m.skills.knowledge / 100) ? sugg[0] : rng.pick(sugg);
    const def = getDecor(defId);
    if (state.money < def.cost + 40) return null;
    const x = emptiestSpot(t, rng);
    const layer: 0 | 1 | 2 = def.kind === 'plant' ? 0 : 1;
    const pred = predictDecor(state, id, defId, x, layer);
    return {
      id: newId(state, 'pr'),
      staffId: m.id,
      kind: 'aquascape',
      createdMinute: state.minute,
      status: 'pending',
      delivered: false,
      title: `Add ${def.name} to ${t.name}`,
      reason: `${issue.title}. ${pred}`,
      warnings: [],
      aquascape: { tankId: id, defId, x, layer, cost: def.cost, fixes: issue.id },
    };
  }
  return null;
}

function emptiestSpot(t: GameState['tanks'][string], rng: Rng): number {
  let best = 0.5;
  let bestGap = -1;
  for (let i = 0; i < 8; i++) {
    const x = 0.1 + rng.next() * 0.8;
    const gap = Math.min(1, ...t.decor.map((d) => Math.abs(d.x - x)));
    if (gap > bestGap) {
      bestGap = gap;
      best = x;
    }
  }
  return round(best, 2);
}

/** Runs the real addDecor on a copy and reports cover/caves before → after. */
export function predictDecor(state: GameState, tankId: string, defId: string, x: number, layer: 0 | 1 | 2): string {
  const clone: GameState = structuredClone(state);
  clone.idle = false;
  clone.money = Math.max(clone.money, 1e6);
  const t = clone.tanks[tankId];
  const before = summarizeAquascape(t);
  const needs = diagnoseTank(clone, t).needs;
  addDecor(clone, t, defId, x, layer);
  const after = summarizeAquascape(t);
  return `Hiding cover ${coverPercent(before)}% → ${coverPercent(after)}% (${needs.coverPct}% recommended) · Cave spaces ${before.caveSlots} → ${after.caveSlots} (${needs.caveSlots} needed).`;
}

export function approveProposal(state: GameState, proposalId: string): ActionResult {
  if (state.idle) return idleRefusal();
  const p = state.proposals.find((x) => x.id === proposalId);
  if (!p || p.status === 'approved' || p.status === 'declined') return fail('That suggestion is no longer open.');
  let res: ActionResult;
  if (p.stock) {
    const r = placeOrder(state, p.stock.supplierId, [{ speciesId: p.stock.speciesId, quantity: p.stock.quantity, tankId: p.stock.tankId }], dayOf(state.minute));
    res = { ok: r.ok, message: r.message, minutes: 0 };
    // The supplier sold out since: the suggestion is withdrawn rather than left open.
    if (!r.ok && /in stock|minimum/.test(r.message)) {
      p.status = 'declined';
      res.message = `${r.message} The suggestion has been withdrawn.`;
    }
  } else if (p.aquascape) {
    const t = state.tanks[p.aquascape.tankId];
    res = t ? addDecor(state, t, p.aquascape.defId, p.aquascape.x, p.aquascape.layer) : fail('That tank is gone.');
  } else if (p.retail) res = buyRetailStock(state, p.retail.itemId, p.retail.quantity);
  else res = fail('Nothing to approve.');
  if (res.ok) p.status = 'approved';
  return res;
}

export function declineProposal(state: GameState, proposalId: string): void {
  const p = state.proposals.find((x) => x.id === proposalId);
  if (p) p.status = 'declined';
}

/** "Not now": the staff member will bring it up again later (at the PC meanwhile). */
export function snoozeProposal(state: GameState, proposalId: string, minutes = 120): void {
  const p = state.proposals.find((x) => x.id === proposalId);
  if (!p) return;
  p.status = 'snoozed';
  p.snoozeUntil = state.minute + minutes;
}

export function openProposals(state: GameState): StaffProposal[] {
  return state.proposals.filter((p) => p.status === 'pending' || p.status === 'snoozed');
}

/** Daily allowances the player can give staff for routine restocking (0 = ask me every time). */
export const RESTOCK_BUDGETS = [0, 50, 100, 200, 400];

/** Lets staff place sensible livestock orders themselves, up to `perDay` pounds a day. */
export function setRestockBudget(state: GameState, perDay: number): void {
  state.restock = { perDay, day: dayOf(state.minute), spent: state.restock?.day === dayOf(state.minute) ? state.restock.spent : 0 };
}

/** Routine order with nothing to warn about, inside today's allowance. */
function withinBudget(state: GameState, p: StaffProposal): boolean {
  const b = state.restock;
  if (!b?.perDay || p.kind === 'aquascape' || p.warnings.length) return false;
  const today = dayOf(state.minute);
  if (b.day !== today) {
    b.day = today;
    b.spent = 0;
  }
  return b.spent + proposalCost(p) <= b.perDay;
}

/** Places a routine order straight away when it fits the player's allowance. Returns true if it was dealt with. */
export function spendAllowance(state: GameState, p: StaffProposal): boolean {
  if (!withinBudget(state, p) || !approveProposal(state, p.id).ok) return false;
  state.restock!.spent = round(state.restock!.spent + proposalCost(p), 2);
  return true;
}

/** Suggestions nobody has looked at yet (the number on the Ideas badge). */
export function unseenProposals(state: GameState): number {
  return openProposals(state).filter((p) => !p.seen).length;
}

/** Open suggestions with nothing to worry about, cheapest first. */
export function safeProposals(state: GameState): StaffProposal[] {
  return openProposals(state).filter((p) => !p.warnings.length).sort((a, b) => proposalCost(a) - proposalCost(b));
}

/** Approves every suggestion without a warning that the shop can afford outright. */
export function approveSafe(state: GameState): ActionResult {
  if (state.idle) return idleRefusal();
  let n = 0;
  let spent = 0;
  for (const p of safeProposals(state)) {
    const cost = proposalCost(p);
    if (state.money < cost || !approveProposal(state, p.id).ok) continue;
    n++;
    spent += cost;
  }
  return n ? { ok: true, message: `Said yes to ${n} idea${n > 1 ? 's' : ''} for £${spent.toFixed(2)}.`, minutes: 0 } : fail('Not enough money for any of these yet.');
}
