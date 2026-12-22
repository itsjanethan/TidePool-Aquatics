/** Questions customers ask and what comes of the answers. */
import { round } from '../../core/math';
import { getDecor, getDryGood } from '../../data/catalog';
import { PROBLEMS, type ProblemDef } from '../../data/customers';
import { RETAIL_ITEMS, getRetailItem } from '../../data/retail';
import { getSpecies } from '../../data/species';
import { assessSpeciesForSetup } from '../compat';
import { IDLE_MESSAGE } from '../idle';
import { availablePlants } from '../plants';
import { nudgeRep } from '../reputation';
import { availableRetail, retailPrice } from '../retail';
import type { CustomerState, FishEntity, GameState } from '../types';
import { type CustomerContext, fishPrice, goToQueue, inStockSpecies, leave, plantPrice, reservePlant, sellable, tankForSale } from './context';

/** Similar but wrong items: what a poor adviser might hand over instead. */
export const DECOY: Record<string, string> = {
  heater_150: 'heater_50', heater_50: 'heater_150', filter_hob: 'filter_sponge', filter_canister: 'filter_hob', filter_sponge: 'filter_hob',
  tank_120: 'tank_60', tank_60: 'tank_40', tank_40: 'tank_60', light_led: 'air_stone', air_pump: 'air_stone', soil_bag: 'gravel_bag',
};

export interface EquipmentOption {
  label: string;
  items: string[];
}

/** What could be offered to an equipment customer: bundles covering their needs, the parts, and a plausible wrong choice. */
export function equipmentOptions(state: GameState, c: CustomerState): EquipmentOption[] {
  const wants = c.wants ?? [];
  const opts: EquipmentOption[] = [];
  for (const b of RETAIL_ITEMS) {
    if (b.contains && wants.length >= 2 && wants.every((w) => b.contains!.includes(w)) && availableRetail(state, b.id) > 0) opts.push({ label: `${b.name} (£${retailPrice(state, b.id).toFixed(2)})`, items: [b.id] });
  }
  if (wants.every((w) => availableRetail(state, w) > 0)) opts.push({ label: wants.map((w) => getRetailItem(w).name).join(' + '), items: [...wants] });
  const decoy = wants.map((w) => DECOY[w] ?? w);
  if (decoy.join() !== wants.join() && decoy.every((w) => availableRetail(state, w) > 0)) opts.push({ label: decoy.map((w) => getRetailItem(w).name).join(' + '), items: decoy });
  return opts;
}

/** True when the items give the customer what they need. */
export function equipmentCovers(c: CustomerState, items: string[]): boolean {
  const have = new Set(items.flatMap((i) => [i, ...(RETAIL_ITEMS.find((r) => r.id === i)?.contains ?? [])]));
  return (c.wants ?? []).every((w) => have.has(w));
}

/** Player or staff recommends equipment (null = "sorry, we don't have that"). */
export function resolveEquipmentAdvice(state: GameState, ctx: CustomerContext, c: CustomerState, items: string[] | null): AdviceResult {
  if (state.idle) return { reply: IDLE_MESSAGE, success: false };
  state.stats.adviceGiven += 1;
  c.thought = null;
  if (!items || !items.length) {
    c.satisfaction -= 4;
    leave(state, ctx, c, 'out of stock');
    return { reply: 'Never mind, I\'ll try somewhere else.', success: false };
  }
  const price = items.reduce((t, i) => t + retailPrice(state, i), 0);
  const good = equipmentCovers(c, items);
  if (price > c.traits.budget * 1.15) {
    leave(state, ctx, c, 'over budget');
    return { reply: 'That\'s more than I wanted to spend.', success: good };
  }
  if (!good && ctx.rng.chance(c.traits.experience * 0.8)) {
    nudgeRep(state, 'knowledge', -1.5);
    c.satisfaction -= 12;
    leave(state, ctx, c, 'bad advice');
    return { reply: 'Hmm, I don\'t think that\'s right for my tank. I\'ll think about it.', success: false };
  }
  c.equipment = [...(c.equipment ?? []), ...items];
  c.wants = [];
  if (good) {
    state.stats.goodAdvice += 1;
    nudgeRep(state, 'knowledge', 1);
    c.satisfaction += items.some((i) => getRetailItem(i).contains) ? 14 : 10;
  } else nudgeRep(state, 'welfare', -0.5);
  goToQueue(state, ctx, c);
  return { reply: good ? 'Perfect, that\'s exactly what I need. Thanks!' : 'Okay, I\'ll take that then.', success: good };
}

export interface AdviceResult {
  reply: string;
  success: boolean;
}

export function reserveForAdvice(state: GameState, c: CustomerState, speciesId: string): number {
  const sp = getSpecies(speciesId);
  const pool = Object.values(state.fish)
    .filter((f) => f.tankId && tankForSale(state, f.tankId) && f.speciesId === speciesId && sellable(f))
    .sort((a, b) => b.health - a.health);
  let want = sp.social === 'solitary' ? 1 : sp.social === 'pairs' ? 2 : Math.max(sp.minGroupSize, 2);
  if (c.traits.budget > 60) want += 2;
  const picked: FishEntity[] = [];
  let budget = c.traits.budget;
  for (const f of pool) {
    if (picked.length >= want) break;
    const p = fishPrice(state, f);
    if (p > budget) break;
    picked.push(f);
    budget -= p;
  }
  if (!picked.length) return 0;
  for (const f of picked) f.reservedBy = c.id;
  c.basket.push({
    speciesId,
    fishIds: picked.map((f) => f.id),
    unitPrice: round(picked.reduce((s, f) => s + fishPrice(state, f), 0) / picked.length, 2),
  });
  return picked.length;
}

export function adviceSetupText(c: CustomerState): string {
  const L = c.goalData.tankLitres ?? 60;
  if (c.goalData.habitat) return `I have a ${L}-litre ${c.goalData.habitat}${c.goalData.heated ? ' with a basking lamp' : ''}. What could live in it?`;
  return `I have a ${L}-litre tank ${c.goalData.heated ? 'with a heater' : 'with no heater'}. What fish could I keep in it?`;
}

/** Player recommends a species (or null = "nothing suitable in stock"). */
export function resolveAdvice(state: GameState, ctx: CustomerContext, c: CustomerState, speciesId: string | null): AdviceResult {
  if (state.idle) return { reply: IDLE_MESSAGE, success: false };
  const setup = { litres: c.goalData.tankLitres ?? 60, heated: !!c.goalData.heated, habitat: c.goalData.habitat };
  state.stats.adviceGiven += 1;
  c.thought = null;
  const stock = inStockSpecies(state);
  const bestScore = Math.max(0, ...stock.map((s) => assessSpeciesForSetup(s, setup).score));
  if (!speciesId) {
    if (bestScore < 0.75) {
      nudgeRep(state, 'knowledge', 1);
      c.satisfaction += 5;
      state.stats.goodAdvice += 1;
      leave(state, ctx, c, 'advised');
      return { reply: 'Fair enough, thanks for being honest. I will check back next week!', success: true };
    }
    nudgeRep(state, 'knowledge', -0.5);
    leave(state, ctx, c, 'no recommendation');
    return { reply: 'Oh. Okay, I will look elsewhere then.', success: false };
  }
  const sp = getSpecies(speciesId);
  const res = assessSpeciesForSetup(speciesId, setup);
  if (res.score >= 0.75) {
    nudgeRep(state, 'knowledge', 1.5);
    nudgeRep(state, 'service', 0.4);
    c.satisfaction += 15;
    state.stats.goodAdvice += 1;
    const n = reserveForAdvice(state, c, speciesId);
    if (!n) {
      leave(state, ctx, c, 'over budget');
      return { reply: `${sp.commonName} sound perfect, but they are over my budget today. Thanks though!`, success: true };
    }
    // Someone setting up a tank often wants a plant too.
    let extra = '';
    if (ctx.rng.chance(0.45)) {
      const p = availablePlants(state).sort((a, b) => b.size - a.size)[0];
      if (p && plantPrice(state, p) < c.traits.budget * 0.5) {
        reservePlant(c, p.uid, state);
        extra = ` And a ${getDecor(p.defId).name} for the tank.`;
      }
    }
    goToQueue(state, ctx, c);
    return { reply: `${sp.commonName}! ${sp.careTip} I will take ${n}.${extra} See you at the till!`, success: true };
  }
  if (res.score < 0.5 && ctx.rng.chance(c.traits.experience + 0.15)) {
    nudgeRep(state, 'knowledge', -2);
    c.satisfaction -= 15;
    leave(state, ctx, c, 'bad advice');
    return { reply: `Hmm, that does not sound right. ${res.issues[0] ?? ''} I will think about it.`, success: false };
  }
  // They trust you. Short-term sale, long-term grievance if it was bad advice.
  const n = reserveForAdvice(state, c, speciesId);
  if (res.score < 0.5) {
    const p = state.profiles[c.profileId];
    if (p) p.grievance = true;
    nudgeRep(state, 'welfare', -1);
  } else {
    nudgeRep(state, 'knowledge', 0.3);
  }
  if (!n) {
    leave(state, ctx, c, 'over budget');
    return { reply: 'Those are a bit over my budget. Maybe next time.', success: false };
  }
  goToQueue(state, ctx, c);
  return { reply: `Okay, I trust you. I will take ${n} ${sp.commonName}.`, success: res.score >= 0.5 };
}

export const COMPLAINT_PROBLEM: ProblemDef = {
  id: 'complaint',
  prompt: 'Those fish you recommended last time? They did not make it. They were completely wrong for my tank!',
  options: [
    { text: 'I am so sorry. Here is a refund, and let me explain what would suit your tank.', correct: true, reply: 'Thank you. That is decent of you. I will come back.' },
    { text: 'They were healthy when they left the shop. Not my problem.', correct: false, reply: 'Wow. I will be telling people about this place.' },
  ],
};

export function problemFor(c: CustomerState): ProblemDef {
  if (c.goalData.problemId === 'complaint') return COMPLAINT_PROBLEM;
  return PROBLEMS.find((p) => p.id === c.goalData.problemId) ?? PROBLEMS[0];
}

export function resolveProblem(state: GameState, ctx: CustomerContext, c: CustomerState, optionIndex: number): AdviceResult {
  if (state.idle) return { reply: IDLE_MESSAGE, success: false };
  const prob = problemFor(c);
  const opt = prob.options[optionIndex];
  state.stats.adviceGiven += 1;
  c.thought = null;
  if (prob.id === 'complaint') {
    const p = state.profiles[c.profileId];
    if (p) p.grievance = false;
    if (opt.correct) {
      const refund = round(8 + (p?.totalSpent ?? 0) * 0.15, 2);
      state.money = round(state.money - refund, 2);
      state.today.expenses = round(state.today.expenses + refund, 2);
      nudgeRep(state, 'service', 1.5);
      nudgeRep(state, 'knowledge', 0.5);
      c.satisfaction += 20;
      leave(state, ctx, c, 'refunded');
      return { reply: `${opt.reply} (Refunded £${refund.toFixed(2)})`, success: true };
    }
    nudgeRep(state, 'service', -4);
    nudgeRep(state, 'welfare', -1.5);
    c.satisfaction = 0;
    leave(state, ctx, c, 'complaint ignored', true);
    return { reply: opt.reply, success: false };
  }
  if (opt.correct) {
    nudgeRep(state, 'knowledge', 1.5);
    c.satisfaction += 15;
    state.stats.goodAdvice += 1;
    if (opt.sells && (state.dryGoods[opt.sells] ?? 0) > 0) {
      c.addOns.push(opt.sells);
      goToQueue(state, ctx, c);
      return { reply: opt.reply, success: true };
    }
    leave(state, ctx, c, 'advised');
    const extra = opt.sells ? ` (You have no ${getDryGood(opt.sells).name} in stock, so they will buy it elsewhere.)` : '';
    return { reply: opt.reply + extra, success: true };
  }
  nudgeRep(state, 'knowledge', -1.5);
  c.satisfaction -= 5;
  const p = state.profiles[c.profileId];
  if (p && ctx.rng.chance(0.6)) p.grievance = true;
  leave(state, ctx, c, 'advised');
  return { reply: opt.reply, success: false };
}
