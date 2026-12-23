import { describe, expect, it } from 'vitest';
import { DECOR } from '../src/data/catalog';
import { alternatives, aquascapeScale, cutouts, floaterCuts, lookCount } from '../src/render/art/aquariumArt';
import { WALLS } from '../src/render/tank/scenery';
import { BACKGROUNDS } from '../src/data/catalog';
import { nextLook, numberLooks } from '../src/sim/decorLook';
import { newGame } from '../src/sim/newGame';
import { placeDecorFromStorage, removeToStorage } from '../src/sim/plants';
import { deserialize, serialize } from '../src/sim/save';
import { addDecor } from '../src/sim/tank';

describe('decoration shapes', () => {
  it('gives each new item of a kind a different shape from the one before', () => {
    const s = newGame({ seed: 5 });
    s.money = 500;
    const t = s.tanks.B1;
    t.decor = [];
    for (const x of [0.2, 0.5, 0.8]) {
      const expected = nextLook(t.decor, 'hornwort');
      expect(addDecor(s, t, 'hornwort', x, 1).ok).toBe(true);
      expect(t.decor.at(-1)!.look).toBe(expected);
    }
    expect(t.decor.map((d) => d.look)).toEqual([0, 1, 2]);
  });

  it('keeps every other item as it was when one is taken out, and works from the stockroom', () => {
    const s = newGame({ seed: 5 });
    s.money = 500;
    const t = s.tanks.B1;
    t.decor = [];
    for (const x of [0.2, 0.5, 0.8]) addDecor(s, t, 'river_stone', x, 1);
    const last = t.decor[2];
    removeToStorage(s, t, t.decor[0].uid);
    expect(last.look).toBe(2);
    expect(placeDecorFromStorage(s, t, 'river_stone', 0.1, 1).ok).toBe(true);
    expect(t.decor.at(-1)!.look).toBeTypeOf('number');
  });

  it('numbers starting tanks and older saves, and leaves chosen shapes alone', () => {
    const s = newGame({ seed: 5 });
    for (const t of Object.values(s.tanks)) for (const d of t.decor) expect(d.look).toBeTypeOf('number');
    for (const t of Object.values(s.tanks)) for (const d of t.decor) delete d.look;
    const back = deserialize(JSON.parse(JSON.stringify(serialize(s, 'auto'))));
    for (const t of Object.values(back.tanks)) for (const d of t.decor) expect(d.look).toBeTypeOf('number');
    expect(numberLooks([{ defId: 'a', look: 5 }, { defId: 'a' }, { defId: 'b' }]).map((d) => d.look)).toEqual([5, 1, 0]);
  });

  it('keeps moss and ferns out of marine and desert tanks', () => {
    expect(lookCount('river_stone', 'fresh')).toBe(2);
    expect(lookCount('river_stone', 'marine')).toBe(1);
    expect(lookCount('slate_stack', 'dry')).toBe(1);
    expect(lookCount('climb_branch', 'humid')).toBe(2);
    expect(lookCount('climb_branch', 'dry')).toBe(1);
    expect(lookCount('live_rock', 'marine')).toBe(3);
  });

  it('cuts every extra shape from inside its sheet and keeps its area', () => {
    for (const [id, list] of Object.entries(alternatives)) {
      expect(DECOR.some((d) => d.id === id)).toBe(true);
      expect(cutouts[id]).toBeTruthy();
      list.forEach(({ cut: [, x, y, w, h] }, i) => {
        expect(x + w).toBeLessThanOrEqual(1254);
        expect(y + h).toBeLessThanOrEqual(1254);
        const first = aquascapeScale(id, 2, 1);
        const other = aquascapeScale(id, 2, 1, i + 1, 'fresh');
        expect(other.w * other.h).toBeCloseTo(first.w * first.h, 3);
      });
    }
    for (const [, x, y, w, h] of Object.values(floaterCuts)) {
      expect(x + w).toBeLessThanOrEqual(1152);
      expect(y + h).toBeLessThanOrEqual(768);
    }
  });

  it('has a photograph for every enclosure wall on sale', () => {
    for (const b of BACKGROUNDS) if (b.land) expect(WALLS[b.id]).toBeTruthy();
  });
});
