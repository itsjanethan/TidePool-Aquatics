import {h} from '../../ui/dom';
import {lookName} from './looks';
import {pigment} from './plates';
import {rig} from './anatomy';
import type {SubjectAgent} from './portrait';
import {sizeLabel} from '../../sim/fish';

export function comparison(list:SubjectAgent[],demo:boolean,selected:string|null,choose:(a:SubjectAgent)=>void,close:()=>void){
  const grid=h('div',{class:'fish-grid'});
  const heading=demo?list[0].sp.commonName+' varieties':'Compare residents';
  const done=h('button',{onclick:close},'Done');
  const panel=h('div',{class:'fish-compare',role:'dialog','aria-label':heading},
    h('div',{class:'compare-title'},h('div',null,h('strong',null,heading),h('div',null,demo?'Choose a fish to see it in motion.':'Tap a resident for a close-up.')),done),grid);
  for(const [index,a] of list.entries()){
    const f=a.fish;
    const cv=h('canvas',{'aria-hidden':'true'});
    const card=h('button',{onclick:()=>choose(a),'aria-pressed':String(f.id===selected)},cv,
      h('b',null,(demo?'':(f.name||a.sp.commonName+' '+(index+1))+' · ')+lookName(f)),
      h('span',null,(f.sex==='male'?'Male':'Female')+' · '+(demo?'Adult':sizeLabel(f)+' · '+f.sizeCm.toFixed(1)+' cm')));
    grid.append(card);
    void pigment(f,334).then(tex=>{
      if(!panel.isConnected)return;
      const shape=rig(tex);
      shape.frameAt(.7,0,.07,0,0);
      cv.width=shape.canvas.width;cv.height=shape.canvas.height;
      cv.getContext('2d')?.drawImage(shape.canvas,0,0);
      shape.dispose();
    }).catch(()=>cv.remove());
  }
  return panel;
}
