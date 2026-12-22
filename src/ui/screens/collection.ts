/** The collection book: every species and variety, found or still to find. */
import { SPECIES } from '../../data/species';
import type { GameController } from '../../game/GameController';
import { claimCollection, COLLECTION_STEPS, nextCollectionStep, TOTAL_VARIETIES, varietiesFound } from '../../sim/collection';
import { speciesAvailable } from '../../sim/proposals';
import { h, meter } from '../dom';
import { portrait } from '../portraits';

type Page = 'all' | 'found' | 'missing';

export function openCollection(c: GameController): void {
  const s = c.state;
  for (const step of claimCollection(s)) c.ui.toast(`Collection reward: ${step.title} (+£${step.reward})`, 'good');
  let page: Page = 'all';
  const cards = (): HTMLElement[] => SPECIES.flatMap((sp) => {
    const d = s.collection?.[sp.id];
    const have = sp.morphs.filter((m) => d?.morphs.includes(m.id));
    if (page === 'found' && !have.length) return [];
    if (page === 'missing' && have.length === sp.morphs.length) return [];
    const open = speciesAvailable(s, sp.id);
    const badge = (on: boolean | undefined, label: string, how: string) => h('span', { class: `col-badge ${on ? 'on' : ''}`, title: how }, label);
    return [h('div', { class: `col-species ${have.length === sp.morphs.length ? 'complete' : ''}` },
      h('div', { class: 'col-head' },
        h('b', null, have.length || open ? sp.commonName : 'Not seen yet'),
        h('span', { class: 'dim small' }, open ? `${have.length} of ${sp.morphs.length}` : `Level ${sp.shopLevel ?? 1}`)),
      h('div', { class: 'col-row' }, ...sp.morphs.map((m) => {
        const got = d?.morphs.includes(m.id);
        return h('div', { class: `col-card ${got ? '' : 'unknown'}`, title: got ? m.name : 'Not kept yet' },
          got ? portrait(sp.id, m.id) : h('div', { class: 'thumb blank' }, '?'),
          h('div', { class: 'col-name' }, got ? m.name : m.weight < 0.25 ? 'A rare one' : '???'));
      })),
      d ? h('div', { class: 'col-badges' }, badge(d.bred, 'Bred here', 'Breed this species in your shop'), badge(d.raised, 'Raised', 'Raise home-bred young to adulthood'), badge(d.photographed, 'Photographed', 'Follow one in Observe 3D')) : null)];
  });
  const body = (): HTMLElement => {
    const n = varietiesFound(s);
    const step = nextCollectionStep(s);
    const from = COLLECTION_STEPS[(s.collectionStep ?? 0) - 1]?.at ?? 0;
    return h('div', { class: 'collection' },
      h('div', { class: 'row' }, h('b', null, `${n} of ${TOTAL_VARIETIES} varieties`), h('span', { class: 'dim' }, step ? `Next: ${step.title} at ${step.at} (£${step.reward})` : 'Complete. Astonishing.')),
      meter(step ? (n - from) / (step.at - from) : 1, 'gold'),
      ...cards());
  };
  const tab = (id: Page, label: string) => ({ label: `${page === id ? '● ' : ''}${label}`, action: () => { page = id; scr.renderBody(); scr.refresh(items()); } });
  const items = () => [tab('all', 'Everything'), tab('found', 'What I have kept'), tab('missing', 'Still to find'), { label: 'Back', action: () => c.ui.remove(scr) }];
  const scr = c.ui.menu({ title: 'Collection', body, items: items(), className: 'wide tall book' });
}
