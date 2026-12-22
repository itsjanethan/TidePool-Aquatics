import { describe, expect, it } from 'vitest';
import { SPECIES } from '../src/data/species';
import { newGame } from '../src/sim/newGame';
import { plateFor } from '../src/render/observe/plates';
import { section } from '../src/render/observe/anatomy';
import { showcase } from '../src/render/observe/showcase';

describe('Animal portraits', () => {
  it('provides a surface and finite depth for every species and colour morph', () => {
    for (const sp of SPECIES) {
      for (const morph of sp.morphs) {
        const [atlas, x, y, w, h, kind = 'fish'] = plateFor({ speciesId: sp.id, morphId: morph.id });
        expect(atlas).toBeTruthy();
        expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
        expect(w).toBeGreaterThan(300);
        for (const u of [0, 0.33, 0.7, 1]) {
          const { q, z } = section(kind, sp.id, u, 0.49, h / w);
          expect(Number.isFinite(q)).toBe(true);
          expect(z).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
  it('keeps tours independent from shop progress and uses the matching biome', () => {
    const shop = newGame({ seed: 55 });
    const before = JSON.stringify(shop);
    const list = showcase(shop.tanks.B1);
    expect(list.length).toBe(SPECIES.length);
    expect(list.find((i) => i.a.sp.id === 'clownfish')?.display.waterType).toEqual('marine');
    expect(list.find((i) => i.a.sp.id === 'dart_frog')?.display.habitat).toEqual('vivarium');
    expect(list.find((i) => i.a.sp.id === 'leopard_gecko')?.display.habitat).toEqual('terrarium');
    expect(JSON.stringify(shop)).toBe(before);
  });
});
