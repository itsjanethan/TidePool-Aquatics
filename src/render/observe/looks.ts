import { getSpecies } from '../../data/species';
import { getMorph } from '../../sim/fish';
import { shownTraits, traitLabels } from '../../sim/genetics';
import { phenotypeOf, hashString } from '../../sim/phenotype';
import type { FishEntity } from '../../sim/types';

// Keep these decisions shared between the inspection camera, the card and the
// swimming sheets. Only visible alleles are allowed to change an animal.
export function appearance(f: FishEntity) {
  const sp = getSpecies(f.speciesId);
  const traits = shownTraits(f);
  const has = (locus: string, allele: string) => traits.some(t=>t.locus.id===locus && t.allele.id===allele);
  const p = phenotypeOf(f);
  const id=sp.id;
  const femaleType = (id==='guppy'||id==='endler') && (!p.male || f.ageDays<sp.maturityDays);
  const veil = !!(traits.some(t=>t.allele.visual?.finSize) || getMorph(sp,f.morphId).finStyleOverride==='long'
      || (id==='zebra_danio' && has('fins','F')) || (id==='white_cloud' && has('fins','M')));
  const form = femaleType ? 'female' : has('tail','S') && id==='guppy' ? 'sword' : has('tail','r') && id==='guppy' ? 'round'
    : veil && f.morphId!=='leopard' && !p.fry ? 'long' : f.morphId;
  const seed = hashString(f.id);
  const signed=(n:number)=>((seed>>>n)&255)/127.5-1;
  return {
    p, form, femaleType,
    golden: has('gold','g') || (id==='white_cloud' && has('colour','g')),
    tux:has('tux','T'), wag:has('wag','W') || f.morphId==='blue_wag',
    mickeyBody: id==='platy' && f.morphId==='mickey' ? (has('colour','b')?'blue':has('colour','R')?'red':'gold') : '',
    metal: p.metallic,
    dorsal: traits.reduce((k,t)=>Math.max(k,t.allele.visual?.dorsalSize??1),1),
    lyre: has('lyre','L') || (id==='endler' && has('tail','s') && !femaleType),
    extend: (id==='fancy_goldfish' && has('tail','v')) || (veil && f.morphId==='leopard'),
    telescope:has('eyes','t')&&f.morphId!=='moor',
    flank:p.heightRatio/sp.body.heightRatio*(0.94+0.06*p.maturity),
    hue: signed(8), contrast:signed(16), tail:signed(0), phase:seed%997,
  };
}

export function lookKey(f:FishEntity){
  return [f.speciesId,f.morphId,f.sex,f.ageDays>=getSpecies(f.speciesId).maturityDays?1:0,
    Math.floor(12*f.sizeCm/f.adultSizeCm),Math.floor(f.stress/15),Math.floor(f.health/10),
    Math.floor(5*f.breedingReadiness),f.pregnancy?Math.ceil(f.pregnancy.daysRemaining):'-',
    f.genes.quality,JSON.stringify(f.genes.loci),f.id].join('/');
}
export function lookName(f:FishEntity) {
  const sp=getSpecies(f.speciesId);
  const labels=traitLabels(f);
  if(f.morphId==='leopard' && appearance(f).extend)labels.push('Longfin');
  if(f.morphId==='meteor' && appearance(f).golden)labels.push('Golden');
  const name=getMorph(sp,f.morphId).name;
  return [name,...labels.filter(l=>!name.toLowerCase().includes(l.toLowerCase()))].join(' · ');
}
