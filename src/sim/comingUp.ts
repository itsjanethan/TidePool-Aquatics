/**
 * What tomorrow holds: the handful of things worth coming back for, soonest
 * first. Shown at the end of each day and at the office PC.
 */
import { getSpecies } from '../data/species';
import { nextCollectionStep, varietiesFound } from './collection';
import { displayName, fishInTank } from './fish';
import { EXPANSIONS } from '../data/expansions';
import { show } from './projects';
import { DAYS_PER_SEASON, dayOf } from './time';
import type { GameState } from './types';

export interface Prospect { text: string; days: number; kind: 'delivery' | 'birth' | 'growth' | 'visitor' | 'goal' | 'show' }

const when = (days: number): string => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

export function comingUp(s: GameState, limit = 5): Prospect[] {
  const day = dayOf(s.minute);
  const out: Prospect[] = [];
  for (const o of s.orders) {
    const n = o.lines.reduce((a, l) => a + l.quantity, 0);
    const kinds = [...new Set(o.lines.map((l) => getSpecies(l.speciesId).commonName))];
    out.push({ kind: 'delivery', days: Math.max(0, o.arrivalDay - day), text: `${n} ${kinds.length === 1 ? kinds[0] : 'animals'} arrive ${when(o.arrivalDay - day)}` });
  }
  for (const id of s.tankOrder) {
    const t = s.tanks[id];
    for (const b of t.broods ?? []) {
      const d = Math.max(0, Math.ceil(b.daysLeft));
      out.push({ kind: 'birth', days: d, text: `${getSpecies(b.speciesId).commonName} eggs hatch ${when(d)} in ${t.name}` });
    }
    const fish = fishInTank(s, id);
    const mums = fish.filter((f) => f.pregnancy).sort((a, b) => a.pregnancy!.daysRemaining - b.pregnancy!.daysRemaining);
    if (mums.length) {
      const d = Math.max(0, Math.ceil(mums[0].pregnancy!.daysRemaining));
      out.push({ kind: 'birth', days: d, text: `${mums[0].name ?? `A ${getSpecies(mums[0].speciesId).commonName}`} is due to give birth ${when(d)} in ${t.name}` });
    }
    // Home-bred young about to show their adult colours.
    const teen = fish.filter((f) => f.origin === 'bred' && f.ageDays < getSpecies(f.speciesId).maturityDays).sort((a, b) => getSpecies(a.speciesId).maturityDays - a.ageDays - (getSpecies(b.speciesId).maturityDays - b.ageDays))[0];
    if (teen) {
      const d = Math.ceil(getSpecies(teen.speciesId).maturityDays - teen.ageDays);
      if (d <= 3) out.push({ kind: 'growth', days: Math.max(1, d), text: `${teen.name ?? `Your young ${displayName(teen)}`} will be fully grown ${when(Math.max(1, d))}` });
    }
  }
  if (s.visitor && !s.visitor.offer && s.visitor.nextDay - day <= 2) out.push({ kind: 'visitor', days: Math.max(1, s.visitor.nextDay - day), text: `A travelling dealer is expected ${when(Math.max(1, s.visitor.nextDay - day))}` });
  const step = nextCollectionStep(s);
  const left = step ? step.at - varietiesFound(s) : 99;
  if (step && left <= 4) out.push({ kind: 'goal', days: 2, text: `${left} more ${left === 1 ? 'variety' : 'varieties'} earns “${step.title}” (£${step.reward})` });
  const next = EXPANSIONS.find((e) => !s.unlocks.floors.includes(e.floor));
  if (next) {
    const need = Math.ceil(next.requires.capital - s.money);
    if (need > 0 && need < next.requires.capital * 0.35) out.push({ kind: 'goal', days: 2, text: `£${need} more until you can build ${next.name}` });
    else if (need <= 0) out.push({ kind: 'goal', days: 0, text: `You have the money for ${next.name}: see Shop Progression` });
  }
  if (s.shopLevel >= 2 && s.programme?.lastShow !== show(s).index) {
    const daysLeft = DAYS_PER_SEASON - ((day - 1) % DAYS_PER_SEASON);
    if (daysLeft <= 4) out.push({ kind: 'show', days: daysLeft, text: `The ${show(s).theme} show closes ${when(daysLeft)}` });
  }
  return out.sort((a, b) => a.days - b.days).slice(0, limit);
}
