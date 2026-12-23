import type Phaser from 'phaser';
import {clamp} from '../../core/math';
import {getDecor} from '../../data/catalog';
import { load } from '../observe/plates';
import flora from '../observe/textures/flora.webp';
import scape from '../observe/textures/scape.webp';
import reef from '../observe/textures/reefDecor.webp';
import flora2 from '../observe/textures/flora2.webp';
import scape2 from '../observe/textures/scape2.webp';
import floaters from '../tank/art/floaters.webp';
import water from '../observe/textures/water.webp';
import beds from '../observe/textures/beds.webp';

type Cut=[string,number,number,number,number];
export const cutouts: Record<string,Cut>={
  vallisneria:[flora,4,3,408,402],
  hornwort:[flora,420,0,410,406],
  rotala:[flora,838,0,416,405],
  java_fern:[flora,0,417,414,407],
  amazon_sword:[flora,420,422,413,406],
  cryptocoryne:[flora,837,426,417,399],
  java_moss:[flora,0,866,414,350],
  anubias:[flora,422,842,413,373],
  river_stone:[scape,4,96,410,270],
  slate_stack:[scape,420,85,407,268],
  limestone:[scape,836,26,418,378],
  mopani:[scape,5,441,403,367],
  spider_wood:[scape,416,422,414,390],
  clay_cave:[scape,845,489,405,294],
  coconut_cave:[scape,3,885,408,315],
  live_rock:[scape,423,872,408,337],
  reef_rock:[scape,837,869,417,340],
  zoanthids:[reef,0,12,308,285],
  gsp:[reef,314,0,306,303],
  mushroom:[reef,628,2,305,305],
  toadstool:[reef,940,8,314,297],
  hammer:[reef,0,315,309,301],
  torch:[reef,314,314,311,302],
  montipora:[reef,630,315,306,300],
  acropora:[reef,944,310,310,306],
  bromeliad:[reef,0,627,313,307],
  pothos:[reef,333,625,272,309],
  boston_fern:[reef,625,626,312,308],
  cork_hide:[reef,945,663,309,234],
  slate_hide:[reef,0,1000,310,183],
  climb_branch:[reef,355,936,240,318],
  leaf_litter:[reef,630,947,305,275]
};

/** The conditions a picture has to look right in: moss does not grow in the sea or the desert. */
export type Setting='fresh'|'marine'|'humid'|'dry';
interface Alternative {cut:Cut;in?:Setting[]}
const MOSSY:Setting[]=['fresh','humid'];
/** Further shapes for a kind, after its first one in `cutouts`. */
export const alternatives: Record<string,Alternative[]>={
  vallisneria:[{cut:[flora2,20,33,378,351]}],
  hornwort:[{cut:[flora2,435,31,383,355]}],
  rotala:[{cut:[flora2,857,25,376,366]}],
  java_fern:[{cut:[flora2,14,447,390,359]}],
  amazon_sword:[{cut:[flora2,432,433,388,386]}],
  cryptocoryne:[{cut:[flora2,850,466,390,322]}],
  java_moss:[{cut:[flora2,18,904,382,285]}],
  anubias:[{cut:[flora2,432,910,388,270]}],
  mopani:[{cut:[scape2,14,32,389,354],in:MOSSY}],
  spider_wood:[{cut:[scape2,433,35,388,346],in:MOSSY}],
  river_stone:[{cut:[scape2,852,69,388,277],in:MOSSY}],
  slate_stack:[{cut:[scape2,14,479,388,295],in:MOSSY}],
  limestone:[{cut:[scape2,433,499,388,254]}],
  live_rock:[{cut:[scape2,867,442,356,370]},{cut:[scape2,15,925,387,239]}],
  cork_hide:[{cut:[scape2,434,898,387,295]}],
  climb_branch:[{cut:[scape2,850,867,390,355],in:['humid']}]
};
/** Floating plants: a wide mat and a small clump of each. */
export const floaterCuts={
  frogbit:[floaters,89,434,207,252],
  duckweed:[floaters,494,447,164,98],
  redroot:[floaters,858,437,205,243],
  frogbit_mat:[floaters,12,50,359,269],
  duckweed_mat:[floaters,398,54,358,106],
  redroot_mat:[floaters,780,52,360,279]
} satisfies Record<string,Cut>;
export type FloaterArt=keyof typeof floaterCuts;

function shapes(id:string,setting:Setting):Cut[]{
  const first=cutouts[id];
  if(!first)return [];
  return [first,...(alternatives[id]??[]).filter(a=>!a.in||a.in.includes(setting)).map(a=>a.cut)];
}
/** How many shapes a kind comes in, in this sort of tank. */
export const lookCount=(id:string,setting:Setting)=>shapes(id,setting).length;
function shapeOf(id:string,look:number,setting:Setting):[Cut,number]|null{
  const all=shapes(id,setting);
  if(!all.length)return null;
  const n=((look%all.length)+all.length)%all.length;
  // A sheet that failed to load leaves the first shape in use.
  return atlas.has(all[n][0])?[all[n],n]:[all[0],0];
}
const atlas=new Map<string,HTMLImageElement>();
export async function prepareAquarium(){
  await Promise.all([flora,scape,water,beds,reef,flora2,scape2,floaters].map(async url=>{
    try{atlas.set(url,await load(url))}catch{ /* The procedural painter remains available if an image is missing. */ }
  }));
}

/** How a shape's proportions differ from its kind's first picture, keeping its area the same. */
function proportion(id:string,look:number,setting:Setting){
  const shape=shapeOf(id,look,setting), first=cutouts[id];
  if(!shape||!first)return 1;
  const [,,,w,h]=shape[0];
  return Math.sqrt((w/h)/(first[3]/first[4]));
}

export function aquascapeScale(id:string,scale:number,size=1,look=0,setting:Setting='fresh'){
  const def=getDecor(id);
  const plant=def.kind==='plant', coral=def.kind==='coral';
  const growth=plant?0.3+0.7*Math.min(1.82,size):coral?Math.min(size,2):1;
  const spread=plant?1.88*Math.sqrt(growth):coral?1.22*growth:def.kind==='wood'?1.47:1.18;
  const height=plant?1.48*growth:coral?1.25*growth:def.kind==='wood'?1.41:1.15;
  const k=look?proportion(id,look,setting):1;
  return {w:def.width*scale*spread*k,h:def.height*scale*height/k};
}

// Each canvas is made once, tightly cropped to avoid texture bleed when
// filtering at phone scale. The same frames are used for placement and play.
export function decorTexture(scene:Phaser.Scene,id:string,look=0,setting:Setting='fresh'){
  const shape=shapeOf(id,look,setting);
  if(!shape)return;
  const [cut,n]=shape;
  return cutTexture(scene,'botany:'+id+(n?':'+n:''),cut,cut[0]===flora||cut[0]===flora2?'plant':'solid');
}

export const floaterTexture=(scene:Phaser.Scene,art:FloaterArt)=>cutTexture(scene,'floater:'+art,floaterCuts[art] as Cut,'plain');

function cutTexture(scene:Phaser.Scene,key:string,[url,x,y,w,h]:Cut,finish:'plant'|'solid'|'plain'){
  if(scene.textures.exists(key))return key;
  const im=atlas.get(url); if(!im)return;
  const tex=scene.textures.createCanvas(key,w,h)!;
  const c=tex.getContext();
  c.drawImage(im,x,y,w,h,0,0,w,h);
  if(finish!=='plain'){
    // Attenuate undergrowth in shade and dissolve the stem bases into gravel.
    const pix=c.getImageData(0,0,w,h),d=pix.data;
    const plant=finish==='plant';
    for(let j=0;j<h;j++){
      const v=j/h;
      for(let i=0;i<w;i++){
        const k=4*(i+j*w);
        if(d[k+3]<26){d[k+3]=0;continue}
        const val=plant?1.03-0.4*v**2:1.01-0.27*v**3;
        d[k]*=val*0.94; d[k+1]*=val; d[k+2]=d[k+2]*val+4;
        if(plant)d[k+3]*=clamp((1-v)*16+0.16*Math.sin(i*2.65),0,1);
      }
    }
    c.putImageData(pix,0,0);
  }
  tex.refresh();tex.setFilter(0);
  return key;
}

export function contactTexture(scene:Phaser.Scene){
  const key='tank:contact';
  if(!scene.textures.exists(key)){
    const tex=scene.textures.createCanvas(key,160,160)!;
    const ctx=tex.getContext(),g=ctx.createRadialGradient(80,80,0,80,80,80);
    g.addColorStop(0,'rgba(2,9,7,.94)');g.addColorStop(.48,'rgba(0,10,7,.48)');g.addColorStop(1,'rgba(0,9,5,0)');
    ctx.fillStyle=g;ctx.fillRect(0,0,160,160);
    tex.refresh();tex.setFilter(0);
  }
  return key;
}

export function waterTexture(scene:Phaser.Scene,bg:string,sub:string,marine:boolean){
  const im=atlas.get(water),bed=atlas.get(beds);
  if(!im||!bed)return;
  const key='aquarium:'+bg+':'+sub+':'+marine;
  if(scene.textures.exists(key))return key;
  const w=1356,h=768;
  const tex=scene.textures.createCanvas(key,w,h)!;
  const c=tex.getContext();
  c.imageSmoothingQuality='high';
  c.drawImage(im,0,0,w,h);
  c.save();
  if(bg==='rocky'){
    const rock=atlas.get(scape);
    if(rock){
      c.globalAlpha=.34;
      for(let i=-1;i<5;i++)
        c.drawImage(rock,836,26,418,378,i*314,160+91*Math.sin(i*3.98),522,533);
      c.globalAlpha=1;
    }
  }
  const shade=c.createLinearGradient(0,0,0,h);
  const tint=bg==='black'?'1,8,14':bg==='blue'||marine?'8,56,138':bg==='rocky'?'8,28,35':'4,33,38';
  const intensity=bg==='black'?.86:bg==='blue'||marine?.65:bg==='rocky'?.56:.08;
  shade.addColorStop(0,'rgba('+tint+',.13)');
  shade.addColorStop(.5,'rgba('+tint+','+intensity+')');
  shade.addColorStop(.78,'rgba('+tint+','+intensity+')');
  shade.addColorStop(.96,'rgba('+tint+',0)');
  c.fillStyle=shade;c.fillRect(0,0,w,h);
  c.restore();
  if(sub!=='gravel'){
    const layer=document.createElement('canvas');
    const th=188;
    layer.width=w;layer.height=th;
    const b=layer.getContext('2d')!;
    if(sub==='bare'){
      const grad=b.createLinearGradient(0,0,0,th);
      grad.addColorStop(0,'#073640');grad.addColorStop(.45,'#36737b');grad.addColorStop(1,'#152f39');
      b.fillStyle=grad;b.fillRect(0,0,w,th);
    }else{
      const row=sub==='sand'?1:sub==='river_pebbles'?3:sub==='fine_gravel'||sub==='black_gravel'?0:2;
      b.drawImage(bed,0,256*row+5,1536,246,0,0,w,th);
      if(sub==='black_gravel'||sub==='shrimp_soil'){b.fillStyle='rgba(6,16,30,.72)';b.fillRect(0,0,w,th);}
    }
    b.globalCompositeOperation='destination-in';
    const grad=b.createLinearGradient(0,0,0,th);
    grad.addColorStop(0,'transparent');grad.addColorStop(.29,'#fff');
    b.fillStyle=grad;b.fillRect(0,0,w,th);
    c.drawImage(layer,0,h-th);
    layer.width=layer.height=1;
  }
  tex.refresh();tex.setFilter(0);
  return key;
}

/**
 * A photographic bed for enclosures: soil or desert sand under a gently uneven
 * top edge. `top(x)` is the height of the ground from the top of the texture.
 */
export function landBedTexture(scene:Phaser.Scene,key:string,sub:string,w:number,h:number,top:(x:number)=>number){
  if(scene.textures.exists(key))return key;
  const bed=atlas.get(beds);
  if(!bed)return;
  const tex=scene.textures.createCanvas(key,w,h)!;
  const c=tex.getContext();
  const desert=sub==='desert_clay'||sub==='sand';
  const edge=(dy:number)=>{
    c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w;x+=6)c.lineTo(x,top(x)+dy+0.8*Math.sin(x*0.09)+0.6*Math.sin(x*0.31));
    c.lineTo(w,h);c.closePath();
  };
  c.save();edge(0);c.clip();
  c.imageSmoothingQuality='high';
  c.drawImage(bed,0,256*(desert?1:sub==='gravel'||sub==='fine_gravel'?0:sub==='river_pebbles'?3:2)+30,1536,220,0,0,w,h);
  c.globalCompositeOperation='multiply';
  c.fillStyle=desert?'#e8a468':'#d8b494';c.fillRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'rgba(255,236,200,.10)');g.addColorStop(.35,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(6,4,2,.62)');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  c.restore();
  // A thin lit rim where the ground catches the lamp.
  c.globalCompositeOperation='source-atop';
  c.strokeStyle=desert?'rgba(255,214,158,.3)':'rgba(206,178,138,.18)';c.lineWidth=5;
  c.beginPath();
  for(let x=-4;x<=w+4;x+=6)c.lineTo(x,top(x)+2+0.8*Math.sin(x*0.09)+0.6*Math.sin(x*0.31));
  c.stroke();
  c.globalCompositeOperation='source-over';
  tex.refresh();tex.setFilter(0);
  return key;
}

/**
 * Photographic soil laid over the painted face of a paludarium's bank. It only
 * covers what the bank already covers; roots are kept by lightening through.
 * Damp and dark below the pool's water level, crumbly and lighter above it.
 */
export function soilFace(scene:Phaser.Scene,key:string,sub:string,waterY:number){
  const bed=atlas.get(beds);
  const tex=scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  if(!bed||!tex?.getContext||(tex.customData as {soil?:boolean}).soil)return;
  (tex.customData as {soil?:boolean}).soil=true;
  const w=tex.width,h=tex.height;
  const layer=document.createElement('canvas');layer.width=w;layer.height=h;
  const c=layer.getContext('2d')!;
  c.imageSmoothingQuality='high';
  const row=sub==='sand'||sub==='desert_clay'?1:sub==='river_pebbles'?3:2;
  // Three courses of the same soil, flipped and offset so nothing repeats in line.
  for(let i=0;i*110<h;i++){
    c.save();
    if(i%2){c.translate(w,0);c.scale(-1,1);}
    c.drawImage(bed,140*(i%3),256*row+44,1180,190,0,i*110-8,w,130);
    c.restore();
  }
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'rgba(120,78,44,.30)');
  g.addColorStop(Math.min(.95,Math.max(.05,waterY/h)),'rgba(44,28,18,.30)');
  g.addColorStop(1,'rgba(8,6,6,.80)');
  c.fillStyle=g;c.fillRect(0,0,w,h);
  // A wet band where the water stands.
  const damp=c.createLinearGradient(0,waterY-10,0,waterY+26);
  damp.addColorStop(0,'rgba(10,10,10,0)');damp.addColorStop(.5,'rgba(10,14,14,.42)');damp.addColorStop(1,'rgba(10,14,14,.18)');
  c.fillStyle=damp;c.fillRect(0,waterY-10,w,h-waterY+10);
  // Shade towards the back wall and the foot of the bank.
  const side=c.createLinearGradient(0,0,w,0);
  side.addColorStop(0,'rgba(0,0,0,.35)');side.addColorStop(.3,'rgba(0,0,0,0)');side.addColorStop(.8,'rgba(0,0,0,0)');side.addColorStop(1,'rgba(0,0,0,.4)');
  c.fillStyle=side;c.fillRect(0,0,w,h);
  const t=tex.getContext();
  t.save();t.globalCompositeOperation='source-atop';
  t.globalAlpha=.86;t.drawImage(layer,0,0);
  t.restore();
  tex.refresh();tex.setFilter(0);
}

/** A soft round glow (basking spot, lamp spill). */
export function glowTexture(scene:Phaser.Scene){
  const key='tank:glow';
  if(!scene.textures.exists(key)){
    const tex=scene.textures.createCanvas(key,128,128)!;
    const c=tex.getContext(),g=c.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.4,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.fillRect(0,0,128,128);tex.refresh();tex.setFilter(0);
  }
  return key;
}
