import { SPECIES } from '../../data/species';
import type { GameController } from '../../game/GameController';
import { fishInTank } from '../../sim/fish';
import { OBJECTIVES } from '../../sim/progression';
import {
  buildSite,
  enterShow,
  exchange,
  exhibitScore,
  initialProgramme,
  maintain,
  nextSite,
  pondTemperature,
  show,
  toggleExhibit,
} from '../../sim/projects';
import { seasonOf } from '../../sim/time';
import { h } from '../dom';
import type { MenuItem } from '../menu';
import { locked } from './locks';

export function openCollection(c: GameController) {
  const s = c.state,
    book = s.collection ?? {};
  const rows = SPECIES.map((sp) => {
    const d = book[sp.id];
    const traits = d ? [d.bred ? 'Bred' : '', d.raised ? 'Raised' : '', d.photographed ? 'Photographed' : ''].filter(Boolean) : [];
    return h(
      'div',
      { class: 'goal' },
      h(
        'div',
        { class: 'row' },
        h('b', null, sp.commonName),
        h(
          'span',
          { class: traits.length === 3 ? 'good' : 'dim' },
          d ? (traits.length === 3 ? 'Mastered' : 'Kept') : 'Undiscovered',
        ),
      ),
      d
        ? h(
            'div',
            { class: 'small' },
            [
              sp.morphs
                .filter((m) => d.morphs.includes(m.id))
                .map((m) => m.name)
                .join(', '),
              ...traits,
            ].join(' · '),
          )
        : null,
    );
  });
  const menu = c.ui.menu({
    title: 'Species journal · ' + Object.keys(book).length + ' / ' + SPECIES.length,
    body: h(
      'div',
      null,
      h(
        'div',
        { class: 'small' },
        'Records update hourly. Raise shop-bred young to maturity and photograph a resident in Follow or Macro. Idle Mode keeps the journal unchanged.',
      ),
      ...rows,
    ),
    className: 'wide tall',
    items: [{ label: 'Back', action: () => c.ui.remove(menu) }],
  });
}

export function openProjects(c: GameController) {
  const s = c.state;
  const refresh = () => menu.refresh(items());
  const describe = (id: string) => OBJECTIVES.find((g) => g.id === id)?.title ?? id;
  const body = () => {
    const p = s.programme ?? initialProgramme(),
      next = nextSite(s);
    return h(
      'div',
      null,
      h(
        'div',
        { class: 'small' },
        'Manage off-site projects here. Each operates alongside your six shop floors. See Goals for qualifications.',
      ),
      next
        ? h(
            'div',
            { class: 'goal' },
            'Stage ' + next.level + ' · ' + next.site.title + ' · £' + next.site.cost,
            h('div', { class: next.needs.length ? 'warn' : 'good' }, next.needs.map(describe).join(' · ') || 'Ready to open'),
          )
        : null,
      p.stage >= 7
        ? h(
            'div',
            { class: 'goal' },
            'Aquatic gardens · ' + seasonOf(s.minute) + ' · ' + pondTemperature(s) + '°C · ' + p.pondDays + ' healthy days',
            h(
              'div',
              { class: 'small' },
              'Keep 2–6 lilies and run the £4/day pump in summer for £55 daily ticket sales. Lilies spread every four days outside winter.',
            ),
          )
        : null,
      p.stage >= 8
        ? h(
            'div',
            { class: 'goal' },
            'Ant colony · ' + p.workers + ' workers · ' + p.brood + ' brood · ' + p.moisture + '% moisture · ' + p.food + ' meals',
            h(
              'div',
              { class: 'small' },
              'Keep moisture at 40–75% and food available. Each day uses one meal and five moisture points.',
            ),
          )
        : null,
      p.stage >= 9
        ? h(
            'div',
            { class: 'goal' },
            'International exchange · ' + p.exchanges.length + ' records',
            h('div', { class: 'small' }, 'Raise and photograph a species to share its breeding record for a £350 grant.'),
          )
        : null,
      p.stage >= 10
        ? h(
            'div',
            { class: 'goal' },
            'Public aquarium · ' + p.visitors + ' visitors · £' + p.lastAttendance * 4 + ' last day',
            h(
              'div',
              { class: 'small' },
              'Choose up to four live exhibits. Daily ticket income depends on animal welfare and aquascaping.',
            ),
          )
        : null,
      p.lastResult ? h('div', { class: 'small' }, 'Last show · ' + p.lastResult) : null,
    );
  };
  function selection(exhibition: boolean) {
    const event = show(s);
    const rows = (): MenuItem[] => [
      ...s.tankOrder
        .filter((id) => exhibition || event.eligible(s.tanks[id]))
        .map((id) => {
          const score = exhibitScore(s, s.tanks[id]),
            selected = s.programme?.exhibits.includes(id);
          return locked(c, 'expand', {
            label: (selected && exhibition ? '✓ ' : '') + s.tanks[id].name,
            right: score + '/100',
            disabled: exhibition ? !selected && (!fishInTank(s, id).length || (s.programme?.exhibits.length ?? 0) >= 4) : !score,
            action: () => {
              if (exhibition) {
                toggleExhibit(s, id);
                panel.refresh(rows());
                refresh();
                return;
              }
              void c.ui.confirm('Enter ' + s.tanks[id].name + '? You get one entry this season.').then((ok) => {
                if (ok && enterShow(s, id)) {
                  c.ui.remove(panel);
                  refresh();
                  c.ui.toast(s.programme!.lastResult!, 'good');
                }
              });
            },
          });
        }),
      { label: 'Back', action: () => c.ui.remove(panel) },
    ];
    const panel = c.ui.menu({
      title: exhibition ? 'Select exhibits' : event.theme,
      body: h(
        'div',
        { class: 'small' },
        exhibition
          ? 'Select up to four. Select again to remove.'
          : 'Beauty 42% · layout 28% · welfare 30%. Scores of 70, 80 and 90 earn £100, £300 and £600. All residents must be alive with health 80+ and stress 40 or less. ' +
              [
                'Use three or more plants.',
                'Use 60L or less.',
                'Include live coral in a reef tank.',
                'Any occupied habitat can enter.',
              ][event.index % 4],
      ),
      items: rows(),
      className: 'wide',
    });
  }
  const items = (): MenuItem[] => {
    const p = s.programme ?? initialProgramme(),
      next = nextSite(s),
      event = show(s);
    const list: MenuItem[] = [
      { label: 'Species journal', action: () => openCollection(c) },
      {
        label: 'Seasonal show · ' + event.theme,
        right: s.shopLevel < 2 ? 'Level 2' : p.lastShow === event.index ? 'Entered' : 'Choose tank',
        disabled: s.shopLevel < 2 || p.lastShow === event.index,
        action: () => selection(false),
      },
    ];
    if (next)
      list.push(
        locked(c, 'expand', {
          label: 'Open ' + next.site.title,
          right: '£' + next.site.cost,
          disabled: !!next.needs.length,
          action: () =>
            void c.ui.confirm('Open ' + next.site.title + ' for £' + next.site.cost + '?').then((ok) => {
              if (ok && buildSite(s)) refresh();
            }),
        }),
      );
    const care = (action: Parameters<typeof maintain>[1], label: string, right: string, disabled = false) =>
      list.push(
        locked(c, 'maintenance', {
          label,
          right,
          disabled,
          action: () => {
            if (!maintain(s, action)) c.ui.toast('Check funds and capacity.', 'warn');
            refresh();
          },
        }),
      );
    if (p.stage >= 7) {
      care('air', 'Pond pump', p.aeration ? 'On' : 'Off');
      care('plant', 'Plant a lily · £20', p.lilies + ' lilies', p.lilies >= 10);
      care('trim', 'Thin lilies', '−1', !p.lilies);
    }
    if (p.stage >= 8) {
      care('mist', 'Mist the nest', '+20%', p.moisture >= 90);
      care('feed', 'Buy five meals', '£12', p.food > 10);
    }
    if (p.stage >= 9)
      for (const sp of SPECIES) {
        const d = s.collection?.[sp.id];
        if (d?.raised && d.photographed && !p.exchanges.includes(sp.id))
          list.push(
            locked(c, 'expand', {
              label: 'Share ' + sp.commonName + ' record',
              right: '£350',
              action: () => {
                exchange(s, sp.id);
                refresh();
              },
            }),
          );
      }
    if (p.stage >= 10)
      list.push({ label: 'Select public exhibits', right: p.exhibits.length + '/4', action: () => selection(true) });
    return [...list, { label: 'Back', action: () => c.ui.remove(menu) }];
  };
  const menu = c.ui.menu({ title: 'Projects & competitions', body, items: items(), className: 'wide tall' });
}
