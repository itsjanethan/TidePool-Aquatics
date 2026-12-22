import { SPECIES } from '../../data/species';
import { GENETICS } from '../../data/genetics';
import { createFish } from '../../sim/fish';
import { newGame } from '../../sim/newGame';
import { Rng } from '../../core/rng';
import type { TankState } from '../../sim/types';
import type { SubjectAgent } from './portrait';

// Explicitly choose representative adult genotypes. A random supplier draw can
// mask another trait (a Mickey spot hides the colour in a platy's morph name).
const variants:Record<string, Array<[string, Record<string,string>, 'female'?]>>={
  guppy:[['red_delta',{tail:'SS'}],['red_delta',{tail:'rr'}],['red_delta',{dorsal:'BB'}],
    ['red_delta',{albino:'aa'}],['blue_mosaic',{metal:'Mm'}],['blue_mosaic',{metal:'MM'}],['blue_mosaic',{},'female']],
  endler:[['black_bar',{tail:'ss'}],['japan_blue',{metal:'MM'}],['tiger',{},'female']],
  platy:[['red',{tux:'TT'}],['red',{wag:'WW'}],['red',{fins:'HH'}],['mickey',{colour:'bb'}],['sunset',{tux:'TT',fins:'HH'}]],
  molly:[['black',{sail:'SS'}],['dalmatian',{lyre:'LL'}],['gold',{sail:'SS',lyre:'LL'}]],
  neon_tetra:[['standard',{fins:'ll'}],['standard',{albino:'aa'}],['gold',{fins:'ll'}]],
  zebra_danio:[['wild',{gold:'gg'}],['leopard',{fins:'FF'}]],
  white_cloud:[['meteor',{colour:'gg'}]],
  bronze_cory:[['bronze',{fins:'ll'}],['albino',{fins:'ll'}]],
  bristlenose:[['common',{fins:'LL'}],['super_red',{fins:'LL'}]],
  fancy_goldfish:[['oranda',{tail:'vv'}],['calico',{eyes:'tt'}]],
};
// Keep preview animals out of the shop, player's RNG stream and journal.
export function showcase(tank: TankState) {
  const s=newGame({seed:6413}),rng=new Rng(133);
  return SPECIES.map(sp=>{
    const habitat=sp.terra?(sp.terra.climate==='arid'?'terrarium':'vivarium'):undefined;
    const display:TankState={...tank,habitat,waterType:sp.waterType};
    function sample(morphId:string,edits:Record<string,string>={},sex:'male'|'female'='male'):SubjectAgent{
      const loci:Record<string,[string,string]>={};
      const g=GENETICS[sp.id];
      if(g){
        for(const l of g.loci){
          const a=l.alleles[0].id;
          loci[l.id]=[a,a];
        }
        if(sp.id==='platy')loci.spot=['n','n'];
        if(sp.id==='zebra_danio'||sp.id==='white_cloud')loci.fins=['s','s'];
        if(sp.id==='platy'&&morphId==='mickey')loci.colour=['S','S'];
        const rule=g.rules.find(r=>r.morph===morphId);
        const colourFallback:Record<string,string>={guppy:'w',endler:'j',platy:'b',molly:'g',neon_tetra:'g',fancy_goldfish:'w'};
        if(colourFallback[sp.id] && morphId===g.rules[g.rules.length-1].morph){
          const a=colourFallback[sp.id];loci.colour=[a,a];
        }
        for(const [key,a] of Object.entries(rule?.when??{}))loci[key]=[a,a];
        for(const [key,pair] of Object.entries(edits))loci[key]=[pair[0],pair[1]];
      }
      const fish=createFish(s,rng,{speciesId:sp.id,morphId,sex,origin:'starter',sizeFraction:1,ageDays:sp.maturityDays+3,genes:{loci,quality:.89,size:1},tankId:null});
      fish.id='preview-'+fish.id;
      fish.health=100;fish.stress=0;
      return {fish,sp,x:480,y:sp.swimLevel==='bottom'||sp.terra?501:285,z:1,heading:1,sprite:{rotation:0},mode:'rest'};
    }
    const examples=[...sp.morphs.map(m=>sample(m.id)),...(variants[sp.id]??[]).map(([m,loci,sex])=>sample(m,loci,sex))];
    const a=sp.id==='guppy'?examples[2]:examples[0];
    return {name:sp.commonName,display,a,examples};
  });
}
