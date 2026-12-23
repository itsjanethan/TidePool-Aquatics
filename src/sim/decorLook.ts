import type { DecorItem } from './types';

/**
 * Plants, rocks and wood come in more than one shape. An item stores a plain
 * counter; the renderer maps it onto however many pictures it has for that kind
 * in that sort of tank, so adding art never needs a save migration.
 */

/** The shape the next one placed will have: a different one from the last of its kind. */
export function nextLook(decor: readonly Pick<DecorItem, 'defId'>[], defId: string): number {
  let n = 0;
  for (const d of decor) if (d.defId === defId) n++;
  return n;
}

/** Gives every item without a shape one, alternating within each kind. Used for starting tanks and older saves. */
export function numberLooks<T extends Pick<DecorItem, 'defId' | 'look'>>(decor: T[]): T[] {
  const seen: Record<string, number> = {};
  for (const d of decor) {
    const n = seen[d.defId] ?? 0;
    d.look ??= n;
    seen[d.defId] = n + 1;
  }
  return decor;
}
