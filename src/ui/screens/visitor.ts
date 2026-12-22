/** The travelling dealer's one-day offer. */
import { getSpecies } from '../../data/species';
import { formatMoney } from '../../core/math';
import type { GameController } from '../../game/GameController';
import { varietyName } from '../../sim/fish';
import { bestHome } from '../../sim/proposals';
import { acceptVisitor } from '../../sim/visitor';
import { h } from '../dom';
import { portrait } from '../portraits';
import { stars } from './common';
import { locked } from './locks';

export function openVisitor(c: GameController, done?: () => void): void {
  const s = c.state;
  const o = s.visitor?.offer;
  if (!o) return;
  const sp = getSpecies(o.speciesId);
  const fresh = !s.collection?.[sp.id]?.morphs.includes(o.morphId);
  const home = bestHome(s, sp.id);
  const close = () => { c.ui.remove(scr); done?.(); };
  const scr = c.ui.menu({
    title: `${o.dealer} is here today`,
    className: 'wide',
    body: h('div', { class: 'visitor' },
      portrait(sp.id, o.morphId, o.sex),
      h('div', null,
        h('div', { class: 'fish-name' }, `${o.sex === 'male' ? '♂' : '♀'} ${varietyName(sp.id, o.morphId)}`, fresh ? h('span', { class: 'nfs-badge' }, 'NEW FOR YOU') : null),
        h('div', { class: 'small' }, `“One of a kind, ${o.story}. I am only here today.”`),
        h('div', null, `Quality ${stars(o.quality)}`),
        h('div', { class: home ? 'small good' : 'small warn' }, home ? `Would do well in ${s.tanks[home].name}.` : `None of your tanks suits it: needs ${sp.minTankLitres}L, ${sp.temperature.min} to ${sp.temperature.max}°C.`))),
    items: [
      locked(c, 'order', { label: 'Take it in', right: formatMoney(o.price), disabled: !home || s.money < o.price, hint: 'It arrives now and is marked not for sale, so nobody buys it by accident.', action: () => { if (c.perform(acceptVisitor(s, c.sim!.rng)).ok) close(); } }),
      { label: 'Not this time', action: close },
    ],
  });
}
