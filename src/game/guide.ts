/**
 * Learning by doing: while the first goals are open, points at the thing that
 * completes the current one. Once the basics are done it stays out of the way.
 */
import type { FloorLayout } from '../data/shopLayout';
import { customerFloor, queueCustomers } from '../sim/customers';
import { currentObjective } from '../sim/progression';
import { tankAlert } from '../sim/tankDiagnostics';
import type { GameState } from '../sim/types';

/** Goals simple enough to point at. */
const TAUGHT = new Set(['first_feed', 'view_tank', 'first_sale', 'good_advice', 'order_stock', 'cycle_c2']);

export interface GuideSpot { x: number; y: number }

/** Where the current first-day goal happens, in tiles, or null. */
export function guideTarget(s: GameState, layout: FloorLayout): GuideSpot | null {
  if (s.shopLevel > 1) return null;
  const goal = currentObjective(s);
  if (!goal || !TAUGHT.has(goal.id)) return null;
  const prop = (id: string): GuideSpot | null => {
    const p = layout.props.find((x) => x.id === id);
    return p ? { x: p.x + p.w / 2, y: p.y - 0.1 } : null;
  };
  // People waiting always come first: they are what the shop is for.
  if (layout.till && queueCustomers(s).length) return { x: layout.till.x + 0.5, y: layout.till.y - 0.3 };
  const asking = s.customers.find((c) => customerFloor(c) === layout.id && (c.phase === 'waiting_help' || c.phase === 'seeking_help'));
  if (goal.id === 'good_advice') return asking ? { x: asking.x + 0.5, y: asking.y - 1.1 } : null;
  if (goal.id === 'first_sale') return null;
  if (goal.id === 'order_stock') return prop('desk');
  if (goal.id === 'cycle_c2') return prop('C2');
  const hungry = s.tankOrder.find((id) => tankAlert(s, s.tanks[id]) === 'hungry' && prop(id));
  return prop(hungry ?? 'B1');
}
