/**
 * The travelling dealer: every few days someone calls with one unusual animal,
 * for that day only. Prefers varieties the player has never kept, and only
 * offers what one of the shop's tanks could house.
 */
import { clamp, round } from '../core/math';
import type { Rng } from '../core/rng';
import { getSpecies, SPECIES } from '../data/species';
import { bestHome, speciesAvailable } from './proposals';
import { createFish, varietyName } from './fish';
import { spend } from './economy';
import { idleRefusal } from './idle';
import type { ActionResult } from './tank';
import type { GameState } from './types';

const DEALERS = ['Old Winnie', 'Captain Moss', 'The Ramires twins', 'Professor Okafor', 'Delphine', 'Mr Haddock'];
const STORIES = [
  'bred by a friend who is moving house',
  'the last of a line nobody else has kept going',
  'won in a raffle by someone with no tank',
  'raised by a school science club',
  'from a collector who is down to one tank',
];

/** Called each opening. Clears yesterday's offer and, some days, brings a new one. */
export function rollVisitor(s: GameState, rng: Rng, day: number): boolean {
  s.visitor = s.visitor ? { ...s.visitor, offer: null } : { nextDay: day + 2, offer: null };
  if (day < s.visitor.nextDay) return false;
  const found = s.collection ?? {};
  const options = SPECIES.filter((sp) => speciesAvailable(s, sp.id)).flatMap((sp) => sp.morphs.map((m) => {
    const fresh = !found[sp.id]?.morphs.includes(m.id);
    // Rare looks and gaps in the collection come up most.
    return { sp, m, w: (fresh ? 6 : 1) * clamp(m.priceMultiplier, 0.5, 4) / Math.max(0.15, m.weight) ** 0.35 };
  }));
  for (let i = 0; i < 8 && options.length; i++) {
    const pick = rng.weighted(options, (o) => o.w);
    if (!bestHome(s, pick.sp.id)) continue;
    const quality = rng.range(0.78, 0.97);
    const price = Math.max(4, Math.round(pick.sp.retailPrice * pick.m.priceMultiplier * rng.range(1.05, 1.5) + 3));
    s.visitor = { nextDay: day + rng.int(3, 5), offer: { day, dealer: rng.pick(DEALERS), story: rng.pick(STORIES), speciesId: pick.sp.id, morphId: pick.m.id, sex: rng.chance(0.5) ? 'male' : 'female', quality: round(quality, 2), price } };
    return true;
  }
  return false;
}

/** Buys the dealer's animal and puts it in the best suited tank. */
export function acceptVisitor(s: GameState, rng: Rng): ActionResult {
  if (s.idle) return idleRefusal();
  const o = s.visitor?.offer;
  if (!o) return { ok: false, message: 'The dealer has gone.', minutes: 0 };
  const home = bestHome(s, o.speciesId);
  if (!home) return { ok: false, message: 'None of your tanks suits it at the moment.', minutes: 0 };
  if (!spend(s, o.price, `${o.dealer}: ${getSpecies(o.speciesId).commonName}`)) return { ok: false, message: 'Not enough money.', minutes: 0 };
  const f = createFish(s, rng, { speciesId: o.speciesId, morphId: o.morphId, sex: o.sex, origin: 'supplier', originDetail: o.dealer, tankId: home, purchaseCost: o.price, quality: o.quality });
  // A treasure, not stock: it stays until the player decides otherwise.
  f.notForSale = true;
  s.visitor!.offer = null;
  return { ok: true, message: `The ${varietyName(o.speciesId, o.morphId)} is settling into ${s.tanks[home].name}. It is marked not for sale.`, minutes: 0 };
}
