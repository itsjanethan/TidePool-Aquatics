/**
 * Small painted portraits of a species and variety, for cards and lists. Each
 * is painted once, only when it scrolls into view, and then reused.
 */
import { Rng } from '../core/rng';
import { createFish } from '../sim/fish';
import type { FishEntity, GameState, Sex } from '../sim/types';
import { h } from './dom';
import { specimen } from './screens/common';

/** An adult example that never enters the game. */
export function example(speciesId: string, morphId: string, sex: Sex = 'male'): FishEntity {
  const nowhere = { fish: {}, minute: 0, nextId: 1 } as unknown as GameState;
  const f = createFish(nowhere, new Rng(speciesId.length * 97 + morphId.length), { speciesId, morphId, sex, origin: 'dev', tankId: null, sizeFraction: 1, quality: 0.7 });
  f.temperament = 0;
  return f;
}

/** A framed portrait that paints itself when first seen. */
export function portrait(speciesId: string, morphId: string, sex?: Sex): HTMLElement {
  const box = h('div', { class: 'portrait' });
  const paint = () => box.replaceChildren(...specimen(example(speciesId, morphId, sex)).childNodes);
  if (typeof IntersectionObserver === 'undefined') paint();
  else {
    const io = new IntersectionObserver((seen) => {
      if (!seen.some((e) => e.isIntersecting)) return;
      io.disconnect();
      paint();
    });
    io.observe(box);
  }
  return box;
}
