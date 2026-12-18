import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';
import { compactWalkGeometry } from '../src/walk-geometry';

// The two hand-drawn turns contain thousands of sampled straight vertices.
// Keep one common contour for all poses, including both laser transitions.
export function simplifyTurns(doc:Document,species:'dog'|'cat') {
  const turns=Array.from(doc.getElementsByTagName('Node')).filter(n=>['0:98000','0:99109'].includes(n.getAttribute('id')!));
  const animations=Array.from(doc.getElementsByTagName('LinearAnimation'));
  const targets=new Map<string,Element[]>();
  for(const animation of animations){
    if(['Walk','Play'].includes(animation.getAttribute('name')!))compactWalkGeometry(animation,true);
    for(const object of children(animation)){
      const id=object.getAttribute('objectId')!;
      const refs=targets.get(id)??[];
      refs.push(object);
      targets.set(id,refs);
    }
  }
  const tracks=(node:Element)=>targets.get(node.getAttribute('id')!)??[];
  function samples(node:Element) {
    const frames=new Map<Element,Map<string,number[][]>>();
    for(const object of tracks(node)){
      const props=new Map<string,number[][]>();
      for(const property of children(object)){
        const keys=children(property);
        if(keys.some(k=>k.getAttribute('interpolationType')!=='linear'))return;
        props.set(property.getAttribute('propertyKey')!,keys.map(k=>[Number(k.getAttribute('frame')),Number(k.getAttribute('value'))]));
      }
      frames.set(object.parentNode as Element,props);
    }
    const x=Number(node.getAttribute('x')),y=Number(node.getAttribute('y'));
    const points=[x,y];
    function at(keys:number[][]|undefined,t:number,base:number) {
      if(!keys?.length)return base;
      const i=keys.findIndex(([frame])=>frame>=t);
      if(i<=0)return keys[i===0?0:keys.length-1][1];
      const [a,v]=keys[i-1],[b,w]=keys[i];
      return v+(w-v)*(t-a)/(b-a);
    }
    for(const animation of animations){
      const times=animation.getAttribute('name')==='Walk'?[28,48,146,178,276,296]:
        animation.getAttribute('name')==='Play'?(species==='dog'?[28,48,126,158,236,256]:[28,48,256,276]):[];
      const props=frames.get(animation);
      if(!times.length&&props)return;
      for(let i=0;i<times.length;i+=2)for(let f=times[i];f<=times[i+1];f++){
        points.push(at(props?.get('24'),f,x),at(props?.get('25'),f,y));
      }
    }
    return points;
  }
  for(const turn of turns)for(const path of Array.from(turn.getElementsByTagName('PointsPath'))){
    const vertices=children(path);
    if(vertices.length<6||vertices.some(v=>v.tagName!=='StraightVertex'))continue;
    const shape=path.parentNode as Element;
    const hidden=shape.getAttribute('opacity')==='0'&&tracks(shape).every(object=>children(object)
      .every(p=>p.getAttribute('propertyKey')!=='18'||children(p).every(k=>Number(k.getAttribute('value'))===0)));
    const poses=vertices.map(samples);
    const keep=new Set([0,vertices.length-1]);
    const ranges=[[0,vertices.length-1]];
    while(!hidden&&ranges.length){
      const [from,to]=ranges.pop()!;
      const a=poses[from],b=poses[to];
      // The drawn turns appear only in the wide camera. Keep thin features
      // intact while taking redundant samples out of large contours.
      let max=(vertices.length>=15?.58:.34)**2,split=-1;
      for(let index=from+1;index<to;index++){
        const p=poses[index];
        if(!a||!b||!p){split=index;break;}
        for(let i=0;i<p.length;i+=2){
          const dx=b[i]-a[i],dy=b[i+1]-a[i+1],x=p[i]-a[i],y=p[i+1]-a[i+1];
          const t=Math.min(1,Math.max(0,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
          const error=(x-t*dx)**2+(y-t*dy)**2;
          if(error>max){max=error;split=index;}
        }
      }
      if(split>0){keep.add(split);ranges.push([from,split],[split,to]);}
    }
    if(!hidden&&path.getAttribute('isClosed')==='true'&&keep.size<5)continue;
    vertices.forEach((v,i)=>{
      if(!hidden&&keep.has(i))return;
      for(const obj of tracks(v))obj.parentNode?.removeChild(obj);
      if(!hidden)path.removeChild(v);
    });
  }
}

// Skip a drawing's deformation data in actions where that drawing never shows.
export function pruneHiddenTurns(doc:Document){
  const ids=new Map<string,string>();
  for(const node of Array.from(doc.getElementsByTagName('Node'))){
    const id=node.getAttribute('id')!;
    if(!['0:98000','0:99109'].includes(id))continue;
    for(const child of Array.from(node.getElementsByTagName('*')))if(child.hasAttribute('id'))ids.set(child.getAttribute('id')!,id);
  }
  for(const animation of Array.from(doc.getElementsByTagName('LinearAnimation'))){
    const tracks=children(animation);
    for(const turn of ['0:98000','0:99109']){
      const visibility=tracks.find(o=>o.getAttribute('objectId')===turn);
      const opacity=visibility&&children(visibility).find(p=>p.getAttribute('propertyKey')==='18');
      if(!opacity||children(opacity).some(k=>Number(k.getAttribute('value'))!==0))continue;
      for(const obj of tracks)if(ids.get(obj.getAttribute('objectId')!)===turn)animation.removeChild(obj);
    }
    // Final pass after mirrored tracks and furniture actions are authored.
    // Only vertex positions use this budget. Toe anchors, transforms,
    // visibility, color, easing and action timing keep their original keys.
    compactWalkGeometry(animation,true,.42);
  }
}
