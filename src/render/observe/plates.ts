import strains from './textures/strains.webp';
import streamers from './textures/streamers.webp';
import patterns from './textures/patterns.webp';
import { appearance } from './looks';
import river from './textures/river.webp';
import live from './textures/livebearers.webp';
import temperate from './textures/temperate.webp';
import colour from './textures/colour.webp';
import inverts from './textures/inverts.webp';
import forest from './textures/forest.webp';
import planted from './textures/planted.webp';
import substrate from './textures/substrate.webp';
import reefWater from './textures/reef.webp';
import type { FishEntity, TankState } from '../../sim/types';
import { clamp } from '../../core/math';

export type Kind = 'fish' | 'bottom' | 'gecko' | 'frog' | 'shell' | 'shrimp' | 'spider';
type Plate = [string, number, number, number, number, Kind?];
const plates: Record<string, Plate> = {
  'guppy/cobra_green':[strains,10,119,499,310],
  'guppy/female':[strains,516,145,499,254],
  'endler/female':[strains,516,145,499,254],
  'guppy/sword':[strains,6,637,502,275],
  'guppy/round':[strains,518,635,496,241],
  'endler/black_bar':[strains,12,1175,499,198],
  'endler/japan_blue':[strains,513,1175,503,198],
  'platy/mickey':[patterns,16,80,568,317],
  'platy/sunset':[patterns,610,89,573,305],
  'molly/dalmatian':[patterns,6,483,585,342],
  'molly/gold':[patterns,603,505,595,310],
  'zebra_danio/leopard':[patterns,7,967,587,246],
  'hillstream_loach/spotted':[patterns,603,975,593,213],
  'neon_tetra/long':[streamers,0,140,510,283],
  'zebra_danio/long':[streamers,511,136,511,311],
  'white_cloud/long':[streamers,0,620,510,312],
  'rosy_barb/long':[streamers,512,617,511,310],
  'bronze_cory/long':[streamers,0,1094,511,343,'bottom'],
  'bristlenose/long':[streamers,513,1109,510,318,'bottom'],
  neon_tetra: [river, 4, 139, 1075, 427],
  bronze_cory: [river, 0, 737, 1086, 566, 'bottom'],
  'guppy/red_delta': [live, 5, 85, 584, 369],
  'guppy/blue_mosaic': [live, 595, 75, 602, 375],
  platy: [live, 595, 502, 604, 320],
  'platy/blue_wag': [live, 3, 501, 582, 320],
  bristlenose: [live, 0, 903, 603, 296, 'bottom'],
  guppy: [live, 607, 949, 592, 235],
  endler: [temperate, 6, 123, 531, 208],
  molly: [temperate, 542, 91, 538, 271],
  zebra_danio: [temperate, 0, 449, 542, 205],
  white_cloud: [temperate, 547, 443, 539, 215],
  medaka: [temperate, 0, 784, 537, 203],
  rosy_barb: [temperate, 543, 747, 543, 276],
  hillstream_loach: [temperate, 0, 1131, 535, 179, 'bottom'],
  paradise_fish: [temperate, 543, 1103, 543, 267],
  fancy_goldfish: [colour, 0, 0, 520, 360],
  'fancy_goldfish/calico': [colour, 561, 0, 525, 360],
  'fancy_goldfish/moor': [colour, 0, 365, 520, 368],
  'fancy_goldfish/redcap': [colour, 534, 365, 552, 368],
  german_blue_ram: [colour, 5, 733, 518, 352],
  clownfish: [colour, 538, 751, 548, 307],
  royal_gramma: [colour, 0, 1127, 539, 321],
  banggai_cardinal: [colour, 548, 1060, 538, 388],
  cherry_shrimp: [inverts, 0, 0, 601, 289, 'shrimp'],
  crystal_shrimp: [inverts, 609, 0, 590, 289, 'shrimp'],
  amano_shrimp: [inverts, 0, 302, 594, 306, 'shrimp'],
  cleaner_shrimp: [inverts, 595, 290, 604, 320, 'shrimp'],
  nerite_snail: [inverts, 55, 616, 503, 303, 'shell'],
  mystery_snail: [inverts, 603, 616, 596, 303, 'shell'],
  hermit_crab: [inverts, 0, 925, 602, 387, 'shell'],
  turbo_snail: [inverts, 621, 925, 578, 387, 'shell'],
  dart_frog: [forest, 56, 69, 500, 386, 'frog'],
  whites_tree_frog: [forest, 593, 75, 591, 373, 'frog'],
  fire_bellied_toad: [forest, 31, 538, 522, 341, 'frog'],
  rose_tarantula: [forest, 574, 509, 622, 395, 'spider'],
  leopard_gecko: [forest, 0, 983, 592, 238, 'gecko'],
  crested_gecko: [forest, 564, 983, 635, 238, 'gecko'],
};
export function plateFor(f: Pick<FishEntity, 'speciesId' | 'morphId'>) {
  const key = f.speciesId + '/' + f.morphId;
  return plates[key] || plates[f.speciesId];
}
const sheets = new Map<string, Promise<HTMLImageElement>>();
export function load(url: string) {
  let image = sheets.get(url);
  if (!image) {
    const im = new Image();
    im.src = url;
    image = im
      .decode()
      .then(() => im)
      .catch((err) => {
        sheets.delete(url);
        throw err;
      });
    sheets.set(url, image);
  }
  return image;
}
export async function scenery(t: TankState, floor = false) {
  const dry = t.habitat === 'terrarium',
    land = !!t.habitat,
    reef = t.waterType === 'marine';
  if (!land && !floor) {
    const im = await load(reef ? reefWater : planted);
    return { im, x: 0, y: 0, width: im.width, height: im.height, floor: false };
  }
  const im = await load(substrate);
  const width = im.width / 2,
    height = im.height / 2;
  return { im, x: reef || dry ? width : 0, y: land ? 0 : height, width, height, floor: true };
}

// Fractional heights of the upper and lower edges of the muscular body.
// The rest of the sheet describes the thin fin membranes around the spine.
const tetra = [
  [0, 0.49, 0.5],
  [0.18, 0.42, 0.62],
  [0.25, 0.39, 0.61],
  [0.46, 0.331, 0.718],
  [0.6, 0.241, 0.796],
  [0.71, 0.257, 0.807],
  [0.82, 0.31, 0.78],
  [0.9, 0.378, 0.732],
  [0.956, 0.45, 0.67],
  [1, 0.547, 0.559],
];
const cory = [
  [0, 0.52, 0.53],
  [0.21, 0.43, 0.65],
  [0.36, 0.405, 0.728],
  [0.57, 0.35, 0.82],
  [0.72, 0.34, 0.86],
  [0.8, 0.39, 0.86],
  [0.9, 0.54, 0.852],
  [0.97, 0.736, 0.79],
  [1, 0.79, 0.79],
];
const common = [
  [0, 0.49, 0.51],
  [0.22, 0.38, 0.62],
  [0.35, 0.35, 0.65],
  [0.57, 0.22, 0.76],
  [0.73, 0.216, 0.8],
  [0.84, 0.27, 0.733],
  [0.94, 0.35, 0.617],
  [1, 0.48, 0.49],
];
export function bodyAt(x: number, id: string) {
  const path = id === 'neon_tetra' ? tetra : id === 'bronze_cory' ? cory : common;
  let i = 1;
  while (i < path.length - 1 && x > path[i][0]) i++;
  const a = path[i - 1],
    b = path[i],
    p = (x - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * p, a[2] + (b[2] - a[2]) * p];
}

export async function pigment(f: FishEntity, limit: number) {
  const look=appearance(f);
  const {p,form,femaleType,metal,golden,phase}=look;
  const [url, left, top, width, height, kind = 'fish'] = plateFor({...f,morphId:form});
  const im = await load(url);
  const canvas = document.createElement('canvas');
  const w = (canvas.width = Math.min(limit, width)),
    h = (canvas.height = Math.round((height * w) / width));
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(im, left, top, width, height, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h);
  canvas.width = canvas.height = 1;
  const d = pixels.data,
    id = f.speciesId,
    m = f.morphId;
  const fish = kind==='fish'||kind==='bottom';
  const vivid = clamp(0.76+0.44*f.genes.quality + look.contrast*0.07 -0.34*f.stress/100 -0.3*(1-p.condition),0.12,1.35);
  const saturation = vivid*(fish?0.29+0.71*p.maturity:1);
  const warmth=look.hue*0.095;
  const specialTail=form==='sword'||form==='round';
  const colourFin = femaleType || specialTail && m!=='red_delta';
  const luminance=(i:number)=>0.29*d[i]+0.56*d[i+1]+0.15*d[i+2];
  for(let x=0;x<w;x++){
    const u=x/w;
    const [a,b]=bodyAt(u,id);
    const back=Math.sin(phase+u*16)*0.018;
    const flank=clamp(9*(u-0.2),0,1)*clamp(10*(0.86-u),0,1);
    for(let y=0;y<h;y++){
      const v=y/h, i=(y*w+x)*4;
      if(d[i+3]<18){d[i+3]=0; continue;}
      let r=d[i],g=d[i+1],blue=d[i+2];
      const l=luminance(i);
      // Preserve local scale relief, irises and the white highlights of fin rays.
      const iris=fish && u>0.78 && l<45;
      const mask=Math.max(a-v,v-b,(form==='long'?0.32:0.215)-u);
      const membrane=clamp(23*mask,0,1);
      if(fish){
        if(form!=='long'&&(id==='neon_tetra'||id==='bronze_cory'))
          d[i+3]*=1-membrane*(id==='neon_tetra'?0.77:0.46)*(1-Math.max(0,l-183)/85);
        d[i+3]*=1-p.bodyClarity-0.18*(1-p.maturity)*membrane;
      }
      if(colourFin && (femaleType ? u<0.205 || v<0.24 && u<0.52 : r>blue*1.21 && r>g*1.2)){
        const tone=clamp(l/(femaleType?149:85),0.3,1.65);
        const t= femaleType?0.74:0.98;
        r+=t*(p.fin[0]*tone-r);g+=t*(p.fin[1]*tone-g);blue+=t*(p.fin[2]*tone-blue);
        if(!femaleType&&(m==='blue_mosaic'||m==='cobra_green')){
          const dash = clamp(1.2+Math.sin(u*74+Math.sin(v*14))*Math.cos(v*50+phase)*2.6,0.25,1.12);
          r*=dash;g*=dash;blue*=dash;
        }
      }
      if(id==='platy'){
        if(m==='mickey'&&look.mickeyBody!=='gold'&&r>blue*1.35&&r>55){
          if(look.mickeyBody==='red'){g*=0.38;blue*=0.9;}
          else {r=l*0.45;g=l*0.84;blue=l*1.18;}
        }
        const fin=clamp(Math.max((0.24-u)*38,(0.25-v)*45,(v-0.77)*24),0,1);
        const tux=look.tux?clamp((0.65+back+0.06*Math.sin(v*9)-u)*14,0,1)*clamp((v-0.25+back)*5,0,1):0;
        const dim=Math.max(tux,look.wag?fin:0);
        r+=(0.21*l-r)*dim;g+=(0.22*l-g)*dim;blue+=(0.27*l-blue)*dim;
      }
      if(id==='rosy_barb'){
        if(!p.male){r=l*1.12;g=l*1.02;blue=l*0.73;}
        if(m==='neon'){r*=1.35;g*=0.7;blue*=0.78;}
      }
      if(!iris && (golden || m==='gold' && id!=='molly' || m==='golden' || m==='yellow' || m==='himedaka' ||m==='super_red' || m==='tangerine')){
        const orange=m==='himedaka'||m==='super_red'||m==='tangerine';
        const t=m==='super_red'?0.92:0.78;
        if(id==='neon_tetra'&&r>blue*1.8&&r>90){g+=38;blue*=0.85;}
        else {
          r+=t*(l*1.13+76-r);g+=t*(l*(orange?0.61:0.93)+(orange?14:30)-g);blue+=t*(l*(orange?0.27:0.43)-blue);
        }
      }
      if(m==='electric'||m==='blue'||m==='miyuki'){
        if(!iris){
          const shine=m==='miyuki'?clamp((0.55-v+back)*7,0,1):0;
          const value=id==='cherry_shrimp'?Math.max(r,g)*0.74:l;
          r=value*(m==='electric'?0.24:m==='miyuki'?1.23:0.56);
          g=value*(m==='electric'?0.91:1.02);
          blue=value*(m==='miyuki'?0.56:1.58);
          if(shine){r+=shine*(195-r);g+=shine*(245-g);blue+=shine*(255-blue);}
        }
      }
      if((id==='crystal_shrimp'&&m==='cbs'&&r>g*1.55)||(id==='clownfish'&&m==='black'&&r>blue*1.55)||(id==='cherry_shrimp'&&m==='chocolate')){
        r=l*0.37;g=l*0.26;blue=l*0.21;
      }
      if(id==='clownfish'&&m==='snowflake' && u>0.2&&u<0.79 && v>0.21 && v<0.77 && l>39){
        const d=Math.min(Math.abs(u-0.34),Math.abs(u-0.66))-0.087+0.026*Math.sin(v*31+u*17+phase)+0.016*Math.cos(u*43-v*27);
        if(d<0){r=0.32*l+165;g=0.32*l+173;blue=0.32*l+177;}
        else if(d<0.012){r=l*0.16;g=l*0.18;blue=l*0.2;}
      }
      if(id==='dart_frog'&&m!=='azureus'&&blue>r*1.4){
        if(m==='citronella'&&v>0.48+back){r=l*0.4;g=l*0.4;blue=l*0.44;}
        else if(v<0.64+back || m==='citronella'){r=blue*1.28;g=blue;blue=l*0.18;}
      }
      if(m==='mack_snow'){r=l*1.26;g=l*1.26;blue=l*1.23;}
      if(id==='crested_gecko' && m==='dalmatian'){
        const spot = Math.sin(u*101+phase+Math.sin(v*22))*Math.sin(v*43+Math.sin(u*53));
        const k=spot>0.78?0.17:1.02;
        r=l*k*1.29;g=l*k*1.18;blue=l*k*1.1;
      }
      if(id==='crested_gecko'&&m==='flame'){r*=1.1;g*=0.79;blue*=0.61;}
      if(id==='rose_tarantula'&&m==='red'){r*=1.55;g*=0.84;}
      if(id==='nerite_snail'&&m==='tiger'){r*=1.27;g*=0.64;blue*=0.46;}
      if(p.albino||m==='albino'||m==='ivory'){
        const warm = clamp((r-blue)/120,0,1);
        const val=clamp(l/255,0,1);
        r=134+val*131+warm*52;g=95+val*154-warm*45;blue=81+val*165-warm*34;
        if(iris){r=155+l;g=27+l;blue=44+l;}
      }
      // A permanent per-individual mix of warm and cool iridophores. It follows
      // the flank, so a turn or a change in display resolution won't reroll it.
      const grey=(r+g+blue)/3;
      const mottling=flank*(Math.sin(u*18+v*7+phase)+Math.cos(u*11-v*14+phase))*0.048;
      const shine=metal*flank*clamp(1.2-Math.abs(v-0.425-back)*4,0,1)*clamp((l-22)/100,0,1);
      const tone=1+look.contrast*0.05+mottling;
      d[i]=(grey+(r-grey)*saturation)*tone*(1+warmth) + 29*shine;
      d[i+1]=(grey+(g-grey)*saturation)*tone + 65*shine;
      d[i+2]=(grey+(blue-grey)*saturation)*tone*(1-warmth) + 94*shine;
    }
  }
  return {pixels,kind,id,look};
}
