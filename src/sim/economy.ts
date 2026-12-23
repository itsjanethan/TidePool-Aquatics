/**
 * ShopEconomy: money in/out, daily running costs, ledger.
 */
import { expansionRent } from './expansion';
import { round } from '../core/math';
import { AIR_PUMP, getFilter, getHeater } from '../data/catalog';
import type { GameState, LedgerDay } from './types';

export const DAILY_RENT = 25;
export const ELECTRICITY_PER_UNIT = 1; // £ per power unit per day
export const TANK_BASE_POWER = 0.35; // light + misc per tank

export function emptyLedger(day: number): LedgerDay {
  return { day, income: 0, expenses: 0, fishSold: 0, customersServed: 0, customersLost: 0, deaths: 0, notes: [] };
}

export function canAfford(state: GameState, amount: number): boolean {
  return state.money >= amount - 1e-9;
}

/**
 * How far into the red the shop can go. Suppliers let you have fish and food on
 * account up to this, and bills never push the till below it, so a bad week is a
 * setback to trade out of and never a dead end.
 */
export function overdraftLimit(state: GameState): number {
  return 150 + 100 * Math.max(1, state.shopLevel ?? 1);
}

/** Pays for something the shop cannot trade without (livestock, food), on account if need be. */
export function spendEssential(state: GameState, amount: number, note: string): boolean {
  if (state.money - amount < -overdraftLimit(state)) return false;
  return spend(state, amount, note, true);
}

export interface DailyBills {
  rent: number;
  electricity: number;
  wages: number;
  /** Bills let off because the shop is at its overdraft limit. */
  waived: number;
}

/** Charges the day's bills: wages first, then power, then rent, stopping at the overdraft limit. */
export function chargeDailyBills(state: GameState): DailyBills {
  const c = dailyRunningCosts(state);
  const out: DailyBills = { rent: 0, electricity: 0, wages: 0, waived: 0 };
  for (const [key, note] of [['wages', 'Wages'], ['electricity', 'Electricity'], ['rent', 'Rent']] as const) {
    const pay = round(Math.min(c[key], Math.max(0, state.money + overdraftLimit(state))), 2);
    if (pay > 0) spend(state, pay, note, true);
    out[key] = pay;
    out.waived = round(out.waived + c[key] - pay, 2);
  }
  return out;
}

/** Deducts money. Returns false (and changes nothing) if unaffordable unless `allowDebt`. */
export function spend(state: GameState, amount: number, note: string, allowDebt = false): boolean {
  if (amount <= 0) return true;
  // Idle Mode never moves money (see sim/idle.ts).
  if (state.idle) return false;
  if (!allowDebt && !canAfford(state, amount)) return false;
  state.money = round(state.money - amount, 2);
  state.today.expenses = round(state.today.expenses + amount, 2);
  if (note) state.today.notes.push(`-${amount.toFixed(2)} ${note}`);
  if (state.today.notes.length > 60) state.today.notes.shift();
  return true;
}

export function earn(state: GameState, amount: number, note: string): void {
  if (amount <= 0 || state.idle) return;
  state.money = round(state.money + amount, 2);
  state.today.income = round(state.today.income + amount, 2);
  state.stats.totalSales = round(state.stats.totalSales + amount, 2);
  if (note) state.today.notes.push(`+${amount.toFixed(2)} ${note}`);
  if (state.today.notes.length > 60) state.today.notes.shift();
}

export function dailyRunningCosts(state: GameState): { rent: number; electricity: number; wages: number; total: number } {
  let power = 0;
  for (const id of state.tankOrder) {
    const t = state.tanks[id];
    power += TANK_BASE_POWER + getFilter(t.filterId).powerPerDay;
    if (t.heaterId) power += getHeater(t.heaterId).powerPerDay;
    if (t.airStone) power += AIR_PUMP.powerPerDay;
  }
  const electricity = round(power * ELECTRICITY_PER_UNIT, 2);
  const rent = DAILY_RENT + expansionRent(state);
  const wages = round((state.staff ?? []).reduce((s, m) => s + m.wage, 0), 2);
  return { rent, electricity, wages, total: round(rent + electricity + wages, 2) };
}

/** Demand for a species (1 = normal). Selling lots of one species saturates it. */
export function demandFor(state: GameState, speciesId: string): number {
  return state.demand?.[speciesId] ?? 1;
}

export function noteSold(state: GameState, speciesId: string, count: number): void {
  const d = (state.demand ??= {});
  d[speciesId] = Math.max(0.5, (d[speciesId] ?? 1) - 0.006 * count);
}

/** Daily: demand drifts back toward normal. */
export function recoverDemand(state: GameState): void {
  for (const k of Object.keys(state.demand ?? {})) {
    const v = state.demand![k];
    state.demand![k] = Math.min(1, v + (1 - v) * 0.2 + 0.01);
    if (state.demand![k] >= 0.999) delete state.demand![k];
  }
}

/** Player-set price for a species, falling back to suggested retail. */
export function priceFor(state: GameState, speciesId: string, suggested: number): number {
  return state.prices[speciesId] ?? round(suggested, 2);
}
