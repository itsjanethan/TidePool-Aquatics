/** Family tree of one fish: grandparents, parents, siblings and young. */
import { getSpecies } from '../../data/species';
import type { GameController } from '../../game/GameController';
import { getMorph } from '../../sim/fish';
import { familyOf } from '../../sim/lineage';
import type { FishEntity, LineageCard } from '../../sim/types';
import { h } from '../dom';
import { portrait } from '../portraits';

export function openFamily(c: GameController, f: FishEntity): void {
  const s = c.state;
  const fam = familyOf(s, f);
  const node = (card: LineageCard | null, role: string, self = false): HTMLElement => {
    if (!card) return h('div', { class: 'fam-card unknown' }, h('div', { class: 'portrait blank' }, '?'), h('div', { class: 'small dim' }, role));
    const here = s.fish[card.id];
    const look = getMorph(getSpecies(card.speciesId), card.morphId).name;
    return h('div', { class: `fam-card ${self ? 'self' : ''}` },
      portrait(card.speciesId, card.morphId, card.sex),
      h('div', { class: 'fam-name' }, `${card.sex === 'male' ? '♂' : card.sex === 'female' ? '♀' : ''} ${card.name ?? look}`),
      h('div', { class: 'small dim' }, `${role}${here ? (here.alive ? '' : ' · died') : ' · moved on'}`));
  };
  const group = (title: string, list: LineageCard[]): HTMLElement | null => {
    if (!list.length) return null;
    const looks = new Map<string, LineageCard[]>();
    for (const x of list) looks.set(x.morphId, [...(looks.get(x.morphId) ?? []), x]);
    return h('div', null,
      h('div', { class: 'section-title' }, `${title} (${list.length})`),
      h('div', { class: 'fam-row' }, ...[...looks.values()].map((g) => node(g.find((x) => x.name) ?? g[0], g.length > 1 ? `×${g.length}` : 'one'))));
  };
  const sp = getSpecies(f.speciesId);
  const hasTree = fam.parents.some(Boolean);
  const scr = c.ui.menu({
    title: `${f.name ?? sp.commonName}: family`,
    className: 'wide tall book',
    body: h('div', { class: 'family' },
      fam.grandparents.some(Boolean) ? h('div', { class: 'fam-row four' }, ...fam.grandparents.map((g, i) => node(g, ['Mother’s mother', 'Mother’s father', 'Father’s mother', 'Father’s father'][i]))) : null,
      hasTree ? h('div', { class: 'fam-row two' }, node(fam.parents[0], 'Mother'), node(fam.parents[1], 'Father')) : null,
      h('div', { class: 'fam-row one' }, node(fam.self, f.generation ? `Generation ${f.generation}` : 'Founder', true)),
      hasTree ? null : h('div', { class: 'small dim' }, `Came to the shop from ${f.originDetail || 'elsewhere'}, so the line starts here.`),
      group('Brothers and sisters', fam.siblings),
      group('Young', fam.young)),
    items: [{ label: 'Back', action: () => c.ui.remove(scr) }],
  });
}
