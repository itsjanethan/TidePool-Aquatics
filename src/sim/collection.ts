/**
 * The collection: every species and colour variety that has lived in the shop,
 * with a thank-you from the society of keepers at each step along the way.
 */
import { SPECIES } from '../data/species';
import { earn } from './economy';
import { nudgeRep } from './reputation';
import type { GameState } from './types';

export const TOTAL_VARIETIES = SPECIES.reduce((n, sp) => n + sp.morphs.length, 0);

export interface CollectionStep { at: number; reward: number; title: string }

/** Rewards for varieties kept, easiest first. */
export const COLLECTION_STEPS: CollectionStep[] = [
  { at: 15, reward: 60, title: 'Curious keeper' },
  { at: 25, reward: 120, title: 'Keen collector' },
  { at: 40, reward: 250, title: 'Local expert' },
  { at: 55, reward: 400, title: 'Regional authority' },
  { at: 70, reward: 700, title: 'Master of varieties' },
  { at: TOTAL_VARIETIES, reward: 2000, title: 'The complete collection' },
];

export function varietiesFound(s: GameState): number {
  return Object.values(s.collection ?? {}).reduce((n, d) => n + d.morphs.length, 0);
}

/** The next step still to reach, or null when the collection is complete. */
export function nextCollectionStep(s: GameState): CollectionStep | null {
  return COLLECTION_STEPS[s.collectionStep ?? 0] ?? null;
}

/** Pays out any steps reached since last time and returns them. */
export function claimCollection(s: GameState): CollectionStep[] {
  const out: CollectionStep[] = [];
  if (s.idle) return out;
  for (let step = nextCollectionStep(s); step && varietiesFound(s) >= step.at; step = nextCollectionStep(s)) {
    s.collectionStep = (s.collectionStep ?? 0) + 1;
    earn(s, step.reward, `Collection: ${step.title}`);
    nudgeRep(s, 'knowledge', 2);
    out.push(step);
  }
  return out;
}
