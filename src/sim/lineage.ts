/**
 * Family records. Fish that are sold or die leave the game, but a line you are
 * breeding should not lose its history with them, so each birth writes a short
 * card for the parents and the young. Old cards nobody is related to are dropped.
 */
import type { FishEntity, GameState, LineageCard } from './types';

const MAX_CARDS = 700;

export function cardOf(f: FishEntity): LineageCard {
  return { id: f.id, speciesId: f.speciesId, morphId: f.morphId, sex: f.sex, name: f.name ?? undefined, generation: f.generation, motherId: f.parents.motherId, fatherId: f.parents.fatherId, born: f.bornDay };
}

/** Latest card for a relative: from the living fish if it is still here, else from the records. */
export function findCard(s: GameState, id: string | null): LineageCard | null {
  if (!id) return null;
  const f = s.fish[id];
  return f ? cardOf(f) : s.lineage?.[id] ?? null;
}

export function recordBirth(s: GameState, mother: FishEntity, father: FishEntity, young: FishEntity[]): void {
  const book = (s.lineage ??= {});
  for (const f of [mother, father, ...young]) book[f.id] = cardOf(f);
  if (Object.keys(book).length > MAX_CARDS) prune(s);
}

/** Keeps cards for living fish and three generations of their ancestors, then the newest others. */
function prune(s: GameState): void {
  const book = s.lineage!;
  const keep = new Set<string>();
  let front = Object.keys(s.fish);
  for (let depth = 0; depth < 4; depth++) {
    const next: string[] = [];
    for (const id of front) {
      if (keep.has(id)) continue;
      keep.add(id);
      const c = findCard(s, id);
      if (c?.motherId) next.push(c.motherId);
      if (c?.fatherId) next.push(c.fatherId);
    }
    front = next;
  }
  const spare = Object.values(book).filter((c) => !keep.has(c.id)).sort((a, b) => a.born - b.born);
  for (const c of spare.slice(0, Math.max(0, Object.keys(book).length - Math.round(MAX_CARDS * 0.7)))) delete book[c.id];
}

export interface Family {
  self: LineageCard;
  parents: [LineageCard | null, LineageCard | null];
  /** Mother's mother and father, then father's mother and father. */
  grandparents: Array<LineageCard | null>;
  siblings: LineageCard[];
  young: LineageCard[];
}

export function familyOf(s: GameState, f: FishEntity): Family {
  const self = cardOf(f);
  const mother = findCard(s, self.motherId);
  const father = findCard(s, self.fatherId);
  const all = new Map<string, LineageCard>(Object.entries(s.lineage ?? {}));
  for (const x of Object.values(s.fish)) if (x.origin === 'bred') all.set(x.id, cardOf(x));
  const cards = [...all.values()];
  return {
    self,
    parents: [mother, father],
    grandparents: [findCard(s, mother?.motherId ?? null), findCard(s, mother?.fatherId ?? null), findCard(s, father?.motherId ?? null), findCard(s, father?.fatherId ?? null)],
    siblings: self.motherId ? cards.filter((c) => c.id !== f.id && c.motherId === self.motherId && c.fatherId === self.fatherId) : [],
    young: cards.filter((c) => c.motherId === f.id || c.fatherId === f.id),
  };
}
