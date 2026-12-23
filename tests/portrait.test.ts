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

import {appearance,lookKey,lookName} from '../src/render/observe/looks';
import {morphFromGenes} from '../src/sim/genetics';
import {cutouts, aquascapeScale} from '../src/render/art/aquariumArt';
import {DECOR} from '../src/data/catalog';
describe('Same-species comparisons',()=>{
 const zoo=showcase(newGame({seed:56}).tanks.A1);
 const group=(id:string)=>zoo.find(g=>g.a.sp.id===id)!.examples.map(a=>a.fish);
 it('covers every catalogue morph and uses real expressed genotypes in the examples',()=>{
  for(const sp of SPECIES){
   const fish=group(sp.id);
   expect(fish.slice(0,sp.morphs.length).map(f=>f.morphId)).toEqual(sp.morphs.map(m=>m.id));
   for(const f of fish){
    const inferred=morphFromGenes(f.speciesId,f.genes.loci);
    if(inferred)expect(f.morphId).toEqual(inferred);
    expect(lookName(f)).toBeTruthy();
   }
  }
 });
 it('gives different silhouettes to a delta, a roundtail, a swordtail and a female guppy',()=>{
   const fish=group('guppy');
   expect(fish.map(f=>appearance(f).form)).toEqual(expect.arrayContaining(['round','sword','red_delta','female']));
   const sword=fish.find(f=>appearance(f).form==='sword')!;
   expect(appearance({...sword,ageDays:0}).form).toEqual('female');
   expect(appearance({...sword,sex:'female'}).form).toEqual('female');
   expect(appearance({...sword,genes:{...sword.genes,loci:{...sword.genes.loci,tail:['D','S']}}}).form).toEqual('red_delta');
 });
 it('keeps a hidden albino gene invisible, distinguishes one and two metallic copies, and tracks maturity',()=>{
   const g=group('guppy');
   expect(g.map(f=>appearance(f).metal)).toEqual(expect.arrayContaining([0,0.5,1]));
   const plain=g[1],single={...plain,genes:{...plain.genes,loci:{...plain.genes.loci,albino:['A','a'] as [string,string]}}};
   expect(appearance(single)).toEqual(appearance(plain));
   expect(lookKey(plain)).not.toEqual(lookKey({...plain,ageDays:0}));
   expect(appearance(g.find(f=>lookName(f).includes('Albino'))!).p.albino).toBe(true);
 });
 it('retains the same fish through reload and supports combined pattern and fin traits',()=>{
   for(const a of zoo.flatMap(g=>g.examples))expect(appearance(a.fish)).toEqual(appearance(JSON.parse(JSON.stringify(a.fish))));
   expect(group('platy').some(f=>appearance(f).tux&&appearance(f).dorsal>1)).toBe(true);
   expect(group('molly').some(f=>appearance(f).lyre&&appearance(f).dorsal>1)).toBe(true);
   expect(group('neon_tetra').some(f=>appearance(f).form==='long')).toBe(true);
 });
 it('has a dedicated cutout for every stocked decoration with growth-aware bounds',()=>{
   for(const def of DECOR){
    const cut=cutouts[def.id];
    expect(cut).toBeTruthy();
    const [,x,y,w,h]=cut;
    expect(x+w).toBeLessThanOrEqual(1254);
    expect(y+h).toBeLessThanOrEqual(1254);
    if(def.kind==='plant')expect(aquascapeScale(def.id,2,1.5).h).toBeGreaterThan(aquascapeScale(def.id,2,0.65).h);
   }
 });
});
