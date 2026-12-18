import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';
import { limbParts, skinLeg, skinAxis } from './species-limbs';
import { catWalkPhase, dogWalkPhase, ease, gaitSettings, pawPath, unit, walkWeight } from './profile-gait';

export type RoomSpecies = 'dog' | 'cat';
type Key = readonly [frame:number, value:number];

function valueAt(keys:readonly Key[], frame:number, fallback:number, hold=false):number {
  if(!keys.length)return fallback;
  const next=keys.findIndex(([time])=>time>=frame);
  if(next<0)return keys.at(-1)![1];
  const [end,to]=keys[next];
  if(next===0||end===frame)return to;
  const [start,from]=keys[next-1];
  return hold?from:from+(to-from)*(frame-start)/(end-start);
}

export function authorSpeciesMotion(document:Document, species:RoomSpecies) {
  const nodes=Array.from(document.getElementsByTagName('*'));
  const byId=new Map(nodes.filter(node=>node.hasAttribute('id')).map(node=>[node.getAttribute('id'),node]));
  const named=(tag:string,name:string)=>{
    const node=nodes.find(item=>item.tagName===tag&&item.getAttribute('name')===name);
    if(!node)throw new Error(`Missing ${name} in the Pets Room.`);
    return node;
  };
  const byNumber=(number:number)=>{
    const node=byId.get(`0:${number}`);
    if(!node)throw new Error(`Missing Pets Room component ${number}.`);
    return node;
  };
  const idOf=(node:Element)=>node.getAttribute('id')!;
  let nextId=Math.max(...Array.from(byId.keys(),id=>Number(id?.match(/^0:(\d+)$/)?.[1]??0)))+1;
  function create(parent:Element,tag:string,attrs:Record<string,string|number>={}) {
    const node=document.createElement(tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
    parent.appendChild(node);
    return node;
  }
  function track(animation:Element,node:Element,propertyKey:number) {
    const objectId=idOf(node);
    const objects=children(animation).filter(item=>item.getAttribute('objectId')===objectId);
    const property=objects.flatMap(children).find(item=>item.getAttribute('propertyKey')===String(propertyKey));
    return property??create(objects[0]??create(animation,'KeyedObject',{objectId}),'KeyedProperty',{propertyKey});
  }
  function write(animation:Element,node:Element,property:number,keys:readonly Key[],mode='linear') {
    const target=track(animation,node,property);
    for(const child of children(target))target.removeChild(child);
    for(const [frame,value] of keys)create(target,'KeyFrameDouble',{frame,value,interpolationType:mode});
  }
  function keys(animation:Element,node:Element,property:number):Key[] {
    const source=children(animation).filter(item=>item.getAttribute('objectId')===idOf(node))
      .flatMap(children).find(item=>item.getAttribute('propertyKey')===String(property));
    return (source?children(source):[]).map(frame=>
      [Number(frame.getAttribute('frame')),Number(frame.getAttribute('value'))]);
  }
  const value=(node:Element,attribute:string,defaultValue=0)=>Number(node.getAttribute(attribute)??defaultValue);
  const camera=byNumber(10069);
  const stage=byNumber(397);
  const walk=named('LinearAnimation','Walk');
  const play=named('LinearAnimation','Play');
  const model=named('ViewModel','Pets Room demo');
  const instance=byId.get(model.getAttribute('defaultInstanceId'))!;
  const artboard=named('Artboard','Pets Room');
  const bindNumber=(name:string,initial=0)=>{
    const id=`0:${nextId++}`;
    create(model,'ViewModelPropertyNumber',{name,id});
    create(instance,'ViewModelInstanceNumber',{viewModelPropertyId:id,propertyValue:initial});
    return (node:Element,propertyKey:number)=>create(node,'DataBindContext',
      {sourcePathIds:`${idOf(model)}-${id}`,propertyKey});
  };
  const showRig=bindNumber('rigOpacity');

  // The nearer eye keeps its anatomical side from the portrait to profile.
  // The farther eye recedes toward the far edge of the face as its width closes.
  function turnEyes(drawing:Element, farInk:Element, farBrow:Element, facing:number,
    entry:readonly [number,number], exit:readonly [number,number]) {
    const walkObjects=new Map(children(walk).map(object=>[object.getAttribute('objectId'),object]));
    const parts=children(drawing).flatMap(part=>/ iris artwork$/.test(part.getAttribute('name')??'')?children(part):[part]);
    const nearInk=parts.find(part=>part!==farInk&&part.getAttribute('name')==='Eye ink');
    if(!nearInk)throw new Error('Missing the near eye in the drawn turn.');
    const sample=(node:Element,key:number,attribute:string,frame:number,fallback=0)=>{
      const object=walkObjects.get(idOf(node));
      const property=object&&children(object).find(item=>item.getAttribute('propertyKey')===String(key));
      const frames=property?children(property):[];
      return valueAt(frames.map(key=>[value(key,'frame'),value(key,'value')]),frame,value(node,attribute,fallback));
    };
    const center=(shape:Element,frame:number)=>{
      const vertices=Array.from(shape.getElementsByTagName('*')).filter(part=>part.tagName.endsWith('Vertex'));
      const middle=(key:number,attribute:string)=>{
        const positions=vertices.map(vertex=>sample(vertex,key,attribute,frame));
        return (Math.min(...positions)+Math.max(...positions))/2;
      };
      return [middle(24,'x')*sample(shape,16,'scaleX',frame,1)+sample(shape,13,'x',frame),
        middle(25,'y')+sample(shape,14,'y',frame)] as const;
    };
    const first=center(nearInk,entry[0])[0], profile=center(nearInk,entry[1])[0];
    const frames=[entry,exit].flatMap(([start,end])=>Array.from({length:end-start+1},(_,i)=>start+i));
    const poses=frames.map(frame=>{
      const [nearX,nearY]=center(nearInk,frame),[farX,farY]=center(farInk,frame);
      const yaw=unit((nearX-first)/(profile-first));
      const width=ease(unit((.79-yaw)/.54));
      const placement=ease(unit((.90-yaw)/.73));
      const gap=Math.abs(nearX-farX);
      // The farther eye stays beyond the near eye in screen space as the muzzle turns.
      const farCenter=nearX+facing*gap*Math.max(0,.15*Math.sin(Math.PI*yaw));
      return {frame,width,nearX,nearY,farX,farY,farCenter,
        farCenterY:farY+(nearY-farY)*yaw,nearOffset:(farX-nearX)*placement,placement};
    });
    const group=(ink:Element,name:string)=>{
      const parent=ink.parentNode as Element;
      if(parent!==drawing)return parent; // Reuse the personalized iris artwork group.
      const index=parts.indexOf(ink), eyeParts=parts.slice(index-4,index+1);
      const eye=create(drawing,'Node',{name,id:`0:${nextId++}`});
      drawing.insertBefore(eye,eyeParts[0]);
      for(const part of eyeParts)eye.appendChild(part);
      return eye;
    };
    const far=group(farInk,'Far eye · turn pivot'), near=group(nearInk,'Near eye · turn pivot');
    // Remove the old per-shape fades from the sclera, iris, pupil and highlights.
    for(const part of children(far)) {
      const object=walkObjects.get(idOf(part));
      const opacity=object&&children(object).find(item=>item.getAttribute('propertyKey')==='18');
      if(opacity)object!.removeChild(opacity);
    }
    const visible:Key[]=poses.flatMap(({frame,width},i)=>
      i===0||(width>.018)!==(poses[i-1].width>.018)?[[frame,Number(width>.018)] as const]:[]);
    const scale=(width:number)=>Math.max(.01,width);
    write(walk,far,16,poses.map(({frame,width})=>[frame,scale(width)]));
    write(walk,far,13,poses.map(({frame,width,farX,farCenter})=>[frame,farCenter-farX*scale(width)]));
    write(walk,far,14,poses.map(({frame,farY,farCenterY})=>[frame,farCenterY-farY]));
    write(walk,far,18,visible,'hold');
    write(walk,near,13,poses.map(({frame,nearOffset})=>[frame,nearOffset]));
    write(walk,near,14,poses.map(({frame,placement,nearY,farY})=>[frame,(farY-nearY)*placement]));
    if(keys(walk,farBrow,18).some(([,opacity])=>opacity>0)){
      const brows=poses.map(({frame,width,farCenter})=>({frame,width,farCenter,x:center(farBrow,frame)[0],
        originalScale:sample(farBrow,16,'scaleX',frame,1),originalX:sample(farBrow,13,'x',frame)}));
      const initialOffset=brows[0].x-poses[0].farCenter;
      write(walk,farBrow,13,brows.map(({frame,width,farCenter,x,originalX})=>
        [frame,farCenter+(initialOffset+originalX-x)*scale(width)]));
      write(walk,farBrow,16,brows.map(({frame,width,originalScale})=>[frame,originalScale*scale(width)]));
      write(walk,farBrow,18,visible,'hold');
    }
  }
  turnEyes(byNumber(98000),byNumber(98460),byNumber(98455),1,[28,48],[146,158]);
  turnEyes(byNumber(99109),byNumber(99569),byNumber(99564),-1,[161,178],[276,296]);

  function leadWithHead(animation:Element,drawing:Element,spans:readonly (readonly [number,number,number?])[]) {
    const parts=children(drawing);
    const start=parts.findIndex(part=>part.getAttribute('name')==='Umber brush hair');
    const end=parts.findIndex(part=>part.getAttribute('name')==='Equipped violet bandana');
    if(start<0||end<=start)throw new Error('Missing artwork for the directional head turn.');
    const face=new Set(parts.slice(start,end).flatMap(part=>[part,...Array.from(part.getElementsByTagName('*'))])
      .filter(part=>part.hasAttribute('id')).map(idOf));
    const nearEye=parts.find(part=>part.getAttribute('name')==='Near eye · turn pivot');
    for(const object of children(animation)){
      if(!face.has(object.getAttribute('objectId')!))continue;
      for(const property of children(object)){
        const original=children(property);
        if(original.length<2||original.some(key=>key.tagName!=='KeyFrameDouble'))continue;
        const frames=original.map(key=>[value(key,'frame'),value(key,'value')] as const);
        const hold=original.every(key=>key.getAttribute('interpolationType')==='hold');
        for(const [from,to,sourceEnd=to] of spans){
          if(!frames.some(([frame])=>frame>=from&&frame<=to))continue;
          const samples=Array.from({length:to-from+1},(_,index)=>{
            const progress=index/(to-from);
            // Accelerate into the glance and ease into the existing profile drawing.
            const pivot=from===146||from===161;
            // Speed through the center of the reversal, without snapping at the view swap.
            const p=progress;
            const lead=pivot ? from===146 ? p*(.86+.14*p) : 1-(1-p)**1.8
              : ease(unit(p/(species==='cat'?.73:.79)));
            return valueAt(frames,from+lead*(sourceEnd-from),frames[0][1],hold);
          });
          if(samples.every(sample=>sample===samples[0]))continue;
          const next=children(property).find(key=>value(key,'frame')>to)??null;
          for(const key of children(property)){
            const frame=value(key,'frame');
            if(frame>=from&&frame<=to)property.removeChild(key);
          }
          for(const [index,sample] of samples.entries()){
            if(!hold&&nearEye&&object.getAttribute('objectId')===idOf(nearEye)&&index%2===1&&index<to-from)continue;
            const key=create(property,'KeyFrameDouble',{frame:from+index,value:sample,interpolationType:hold?'hold':'linear'});
            property.insertBefore(key,next);
          }
        }
      }
    }
  }
  const leadWalkTurns=()=>{
    leadWithHead(walk,byNumber(98000),[[28,48],[146,161,158]]);
    leadWithHead(walk,byNumber(99109),[[161,178],[276,296]]);
  };
  function connectCatHeadDuringBrake(drawing:Element,offsets:Key[]) {
    const parts=children(drawing);
    const start=parts.findIndex(part=>part.getAttribute('name')==='Umber brush hair');
    const end=parts.findIndex(part=>part.getAttribute('name')==='Equipped violet bandana');
    const head=create(drawing,'Node',{id:'0:'+nextId++,name:'Drawn head · neck contact during pivot'});
    drawing.insertBefore(head,parts[start]);
    for(const part of parts.slice(start,end))head.appendChild(part);
    write(walk,head,14,offsets);
  }

  type Foot = {bone:Element; angle:number; ankleX:number; ankleY:number; toeX:number; toeY:number; contact:Element};
  type Chain = ReturnType<typeof limbParts>[number] & {root:Element; goal:Element; reach:number; foot?:Foot};

  function profileJoint(direction:Element,name:string) {
    const node=Array.from(direction.getElementsByTagName('Node')).find(item=>item.getAttribute('name')===name);
    if(!node)throw new Error(`Missing profile rig part: ${name}.`);
    return node;
  }

  function marker(parent:Element,length:number,color:string) {
    const guide=create(parent,'Node',{name:'Skeleton overlay',opacity:0});
    showRig(guide,18);
    if(length){
      const bar=create(guide,'Shape',{name:'Bone segment',x:length/2});
      create(bar,'Rectangle',{width:length,height:2.2});
      create(create(bar,'Fill'),'SolidColor',{colorValue:color});
    }
    const ring=create(guide,'Shape',{name:'Joint'});
    create(ring,'Ellipse',{width:6.5,height:6.5});
    create(create(ring,'Fill'),'SolidColor',{colorValue:'FFFDF9FF'});
    create(create(ring,'Stroke',{thickness:1.6}),'SolidColor',{colorValue:color});
  }

  function articulate(direction:Element):Chain[] {
    return limbParts(direction).map(part=>{
      const {name,limb,paw,fore,far}=part;
      const x=value(limb,'x'), y=value(limb,'y');
      const ankleX=species==='dog'?(fore?2.5:3.5):(fore?1.8:2.7);
      const ankleY=species==='dog'?4.5:3.6;
      const restX=value(paw,'x')-ankleX, restY=value(paw,'y')-ankleY;
      const reach=Math.hypot(restX-x,restY-y)+(species==='dog'?(fore?4.25:4.7):(fore?3.3:4.1));
      const upperLength=reach*(fore?.49:.53), lowerLength=reach-upperLength;
      const goal=create(direction,'Node',{name:`${name} · animated paw target`,id:`0:${nextId++}`,x:restX,y:restY});
      const root=create(direction,'RootBone',{name:fore?`${name} · shoulder`:`${name} · hip`,id:`0:${nextId++}`,
        x,y,rotation:Math.PI/2,length:upperLength});
      direction.insertBefore(root,direction.firstChild);
      const lower=create(root,'Bone',{name:fore?'Elbow':'Knee',id:`0:${nextId++}`,length:lowerLength});
      create(lower,'IKConstraint',{name:'Bend toward paw target',targetId:idOf(goal),strength:1,
        parentBoneCount:1,invertDirection:String(!fore)});
      const tip=create(lower,'Node',{name:fore?'Wrist':'Hock',id:`0:${nextId++}`,x:lowerLength});
      skinLeg(limb,direction,idOf(root),idOf(lower),upperLength,create);
      const color=fore?(far?'FF75D9D7':'FF16827E'):(far?'FFCBA9FA':'FF6F36A6');
      marker(root,upperLength,color);
      marker(lower,lowerLength,color);
      let attachment=tip;
      let foot:Foot|undefined;
      {
        const toeX=ankleX+(species==='dog'?7:6), toeY=ankleY+4;
        const angle=Math.atan2(toeY,toeX), length=Math.hypot(toeX,toeY);
        const bone=create(direction,'RootBone',{name:`${name} · ankle to toe`,id:`0:${nextId++}`,
          x:restX,y:restY,rotation:angle,length});
        direction.insertBefore(bone,direction.firstChild);
        create(bone,'TranslationConstraint',{name:'Follow solved ankle',targetId:idOf(tip),strength:1});
        attachment=create(bone,'Node',{name:'Paw artwork pivot',id:`0:${nextId++}`,
          x:ankleX*Math.cos(angle)+ankleY*Math.sin(angle),y:ankleY*Math.cos(angle)-ankleX*Math.sin(angle)});
        marker(bone,length,color);
        const toe=create(bone,'Node',{name:'Toe contact',x:length});
        const guide=create(toe,'Node',{name:'Floor contact overlay',opacity:0});
        showRig(guide,18);
        const disc=(parent:Element,fill:string)=>{
          const dot=create(parent,'Shape',{name:'Toe marker'});
          create(dot,'Ellipse',{width:6,height:6});
          create(create(dot,'Fill'),'SolidColor',{colorValue:fill});
        };
        const contact=create(guide,'Node',{name:'Loaded toe',id:`0:${nextId++}`});
        disc(contact,'FF00F49D');
        disc(guide,'FFFF6347');
        foot={bone,angle,ankleX,ankleY,toeX,toeY,contact};
      }
      create(paw,'TranslationConstraint',{name:'Follow solved paw',targetId:idOf(attachment),strength:1});
      return {...part,root,goal,reach,foot};
    });
  }

  function contact(animation:Element,goal:Element,point:Element,weights:readonly Key[]) {
    const constraint=create(goal,'TranslationConstraint',{name:'Lock paw in room space',id:`0:${nextId++}`,
      targetId:idOf(point),strength:0});
    write(animation,constraint,172,weights);
  }

  const profiles=[569,650].map(id=>children(byNumber(id)).find(node=>node.getAttribute('name')==='Direction')!);
  const chains=profiles.map(articulate);
  const cat=species==='cat';
  const axes=profiles.map(direction=>{
    const torso=profileJoint(direction,'Shoulders and pelvis');
    const head=profileJoint(direction,'Head · neck pivot');
    const tail=profileJoint(direction,'Tail · base pivot');
    const paths=(owner:Element)=>Array.from(owner.getElementsByTagName('PointsPath'))
      .filter(path=>{for(let n=path.parentNode as Element;n!==owner;n=n.parentNode as Element){
        if(n===head||n.getAttribute('name')==='Equipped violet bandana')return false;
      }return true;});
    const spinePaths=paths(torso),tailPaths=paths(tail);
    const bone=(parent:Element,name:string,length:number,rotation=0,base?:number[])=>{
      const joint=create(parent,base?'RootBone':'Bone',{id:`0:${nextId++}`,name,length,rotation,
        ...(base?{x:base[0],y:base[1]}:{})});
      parent.insertBefore(joint,parent.firstChild);
      marker(joint,length,'FFFFB636');
      return joint;
    };
    const hip=bone(torso,'Pelvis pivot',25,0,[-37,0]);
    const lumbar=bone(hip,'Lumbar flex',25);
    const chest=bone(lumbar,'Rib cage',23);
    skinAxis(torso,spinePaths,[hip,lumbar,chest],[-32,0,29],false,create);
    const neckX=value(head,'x')-13,neckY=value(head,'y');
    const neckAngle=Math.atan2(neckY,neckX);
    const neck=bone(chest,'Neck aim',Math.hypot(neckX,neckY),neckAngle,[0,0]);
    const joint=create(neck,'Node',{name:'Skull anchor',x:value(neck,'length'),id:`0:${nextId++}`});
    const carrier=create(torso,'Node',{name:'Head follow',x:value(head,'x'),y:neckY});
    torso.insertBefore(carrier,head);
    create(carrier,'TranslationConstraint',{name:'Follow neck tip',targetId:idOf(joint),strength:1});
    create(carrier,'Node',{name:'Head rest offset',x:-value(head,'x'),y:-neckY}).appendChild(head);
    const tailLength=Math.max(8,...tailPaths.flatMap(p=>children(p).map(v=>Math.hypot(value(v,'x'),value(v,'y')))));
    const segment=tailLength*.355;
    const base=bone(tail,'Tail root',segment,-.21,[0,0]);
    const middle=bone(base,'Tail middle',segment,-.39);
    const tip=bone(middle,'Tail tip follow',segment,-.37);
    skinAxis(tail,tailPaths,[base,middle,tip],[segment*.5,segment*1.5,segment*2.5],true,create);
    const rig=[hip,lumbar,chest,neck,base,middle,tip];
    function bend(animation:Element,frames:number[],wave:(frame:number)=>number[]){
      const offsets=frames.map(wave);
      rig.forEach((part,i)=>write(animation,part,15,frames.map((f,j)=>[f,value(part,'rotation')+offsets[j][i]])));
    }
    return {bend,torso,tail,head};
  });
  const distance=65.52;
  // A foot that becomes the far foot keeps its old depth until its next swing.
  const depthShift=new Map<Element,Map<number,number>>();
  {
    // The reversal passes between the two drawn turns, without flashing the sitting portrait.
    write(walk,byNumber(407),18,[[0,1],[28,0],[296,1]],'hold');
    const right=byNumber(98000);
    write(walk,right,18,[[0,0],[28,1],[48,0],[146,1],[161,0]],'hold');
    write(walk,right,15,[[0,0],[28,0],[37,.035],[48,0],[146,0],[151,-.035],[157,.025],[161,0],[346,0]]);
    write(walk,byNumber(99109),15,[[0,0],[161,0],[166,.035],[174,-.022],[178,0],[276,0],[285,.028],[296,0]]);
    const easeWindow=12, traverseLength=88;
    // Give each departure and brake zero velocity at its end, without changing mid-stride pace.
    const ramp=(elapsed:number)=>{
      const t=elapsed/easeWindow;
      return elapsed*(2*t-t*t);
    };
    const travel=(frame:number)=>{
      const elapsed=Math.min(traverseLength,Math.max(0,frame-(frame<182?52:182)));
      const traversed=elapsed<easeWindow?ramp(elapsed):
        elapsed>traverseLength-easeWindow?traverseLength-ramp(traverseLength-elapsed):elapsed;
      return distance*(frame<182?traversed/traverseLength:1-traversed/traverseLength);
    };
    const travelFrames=[0,52,...Array.from({length:12},(_,i)=>53+i),
      ...Array.from({length:13},(_,i)=>128+i),182,...Array.from({length:12},(_,i)=>183+i),
      ...Array.from({length:13},(_,i)=>258+i),346];
    write(walk,stage,13,travelFrames.map(frame=>[frame,travel(frame)]));
    const scale=valueAt(keys(walk,stage,16),90,value(stage,'scaleX',1));
    const strideDistance=distance/scale;
    for(const [view,from,to,sign] of [[0,48,146,1],[1,178,276,-1]] as const){
      const {torso,head,tail,bend}=axes[view];
      const span=value(chains[view][0].root,'x')-value(chains[view][1].root,'x');
      const avgReach=chains[view].reduce((s,c)=>s+c.reach,0)/4;
      const settings=gaitSettings(cat,strideDistance,avgReach);
      const samples=Array.from({length:to-from+1},(_,index)=>{
        const frame=from+index;
        const distanceTravelled=(sign===1?travel(frame):distance-travel(frame))/scale;
        const weight=walkWeight(distanceTravelled,strideDistance,cat,settings.cycles);
        const phase=2*Math.PI*distanceTravelled/strideDistance*settings.cycles;
        const amplitude=ease(unit(distanceTravelled/7))*ease(unit((strideDistance-distanceTravelled)/8));
        const load=Math.sin(Math.PI*unit(index/14))**2;
        const brake=Math.sin(Math.PI*unit((index-80)/18))**2;
        const compression=(load*.9+brake*1.4)*(cat?1.85:1.4);
        const tilt=Math.atan2(weight.shoulders-weight.hips,span);
        return {frame,distanceTravelled,weight,phase,amplitude,compression,tilt,brake};
      });
      type Sample=typeof samples[number];
      function bake(node:Element,property:number,rest:number,measure:(sample:Sample)=>number){
        write(walk,node,property,[[0,rest],...samples.filter((_,i)=>i%2===0)
          .map(s=>[s.frame,Math.round(measure(s)*100000)/100000] as const),[346,rest]]);
      }
      const average=({weight,compression}:Sample)=>(weight.hips+weight.shoulders)/2+compression;
      bake(torso,14,value(torso,'y'),s=>value(torso,'y')+average(s));
      bake(torso,15,value(torso,'rotation'),s=>s.tilt);
      bake(head,15,value(head,'rotation'),s=>s.weight.head-s.tilt*(cat?.90:.54)-s.brake*.036);
      bake(head,14,value(head,'y'),s=>value(head,'y')-s.weight.shoulders*(cat?.88:.40)+s.amplitude*Math.sin(s.phase*2-.9)*.65);
      bake(tail,14,value(tail,'y'),s=>value(tail,'y')+s.weight.hips+s.compression);
      bake(tail,15,value(tail,'rotation'),s=>s.weight.tail+s.brake*(cat?.16:.11));
      // The iris and its reflections glance inward before the skull turns.
      const eye=profileJoint(head,'Eye · blink pivot');
      for(const part of children(eye).filter(p=>/iris|pupil|glint|catchlight/i.test(p.getAttribute('name')??''))){
        const rest=value(part,'x');
        const glance=cat?2.2:1.65;
        write(walk,part,13,[[0,rest],[from,rest-glance*.6],[from+5,rest],[to-9,rest],
          [to-6,rest-glance],[to-4,rest-glance],[to,rest],[346,rest]]);
      }
      const offsets=[0,...samples.filter((_,i)=>i%2===0).map(s=>s.frame),346];
      bend(walk,offsets,f=>{
        const s=samples[f-from];
        if(!s)return [0,0,0,0,0,0,0];
        const lag=(delay:number)=>s.amplitude*Math.sin(s.phase-delay);
        const arch=s.amplitude*Math.cos(2*s.phase-.65)*(cat?.056:.030)+s.brake*.045;
        return [-arch,arch*2,-arch,-s.tilt*.65+lag(.35)*.027,lag(.8)*.06,lag(1.5)*.13,lag(2.3)*.18];
      });
      for(const ear of Array.from(head.getElementsByTagName('Node')).filter(n=>n.getAttribute('name')?.includes('floppy ear'))){
        if(cat)continue;
        const rest=value(ear,'rotation'),lag=ear.getAttribute('name')?.startsWith('Far')?1.2:.8;
        bake(ear,15,rest,s=>rest+s.amplitude*.08*Math.cos(s.phase*2-lag)+s.brake*.08);
      }
      chains[view].forEach(({paw,goal,root,foot,reach,fore,far},index)=>{
        if(!foot)throw new Error('Walk requires an articulated toe.');
        const target=pawPath(strideDistance,(cat?catWalkPhase:dogWalkPhase)[index],settings);
        const restX=value(goal,'x'), restY=value(goal,'y');
        const posed=samples.map(s=>{
          const step=target(s.distanceTravelled,settings.clearance*(fore?1:.79));
          const roll=step.roll,sine=Math.sin(roll),cosine=Math.cos(roll);
          const dx=step.toe-s.distanceTravelled;
          const x=restX+dx+foot.toeX*(1-cosine)+foot.toeY*sine;
          const y=restY-step.lift+foot.toeY*(1-cosine)-foot.toeX*sine;
          const sweep=(fore?(cat?.30:.22):.15)*dx;
          const rollShoulder=(far?-1:1)*s.amplitude*Math.sin(s.phase+.35)*(fore?1.6:1);
          const preferred=value(root,'y')+s.compression+(fore?s.weight.shoulders:s.weight.hips)+rollShoulder;
          const lateral=x-value(root,'x')-sweep;
          const verticalReach=Math.sqrt(Math.max(0,(reach-.55)**2-lateral**2));
          return {x,y,roll,jointY:Math.max(preferred,y-verticalReach),sweep};
        });
        const at=(s:Sample)=>posed[s.frame-from];
        bake(goal,13,restX,s=>at(s).x);
        bake(goal,14,restY,s=>at(s).y);
        bake(root,90,value(root,'x'),s=>value(root,'x')+at(s).sweep);
        bake(root,91,value(root,'y'),s=>at(s).jointY);
        bake(foot.bone,15,foot.angle,s=>foot.angle+at(s).roll);
        bake(paw,15,value(paw,'rotation'),s=>at(s).roll);
      });
    }
  }
  {
    const stageTravel=keys(walk,stage,13);
    const turnTravel=(frame:number)=>valueAt(stageTravel,frame,value(stage,'x'));
    // Lock the pulled-back view to the room during the walk. The old X pan moved
    // even a planted toe across the floor because only the character was panned.
    const cameraScale=keys(walk,camera,16);
    const portraitX=value(camera,'x');
    const widest=Math.min(...cameraScale.map(([,zoom])=>zoom));
    const portrait=value(camera,'scaleX',1);
    const wideX=portraitX-distance*widest/2;
    write(walk,camera,13,cameraScale.map(([frame,zoom])=>[
      frame,wideX+(portraitX-wideX)*unit((zoom-widest)/(portrait-widest)),
    ]));
    // Both articulated views land on one standing pose before the opposite profile opens.
    const turns=[
      {view:byNumber(569),head:byNumber(608),drawing:byNumber(98000),inFrame:146,outFrame:161,mirror:1},
      {view:byNumber(650),head:byNumber(689),drawing:byNumber(99109),inFrame:161,outFrame:178,mirror:-1},
    ];
    const centerFrame=161;
    const scaleAt=(frame:number)=>valueAt(keys(walk,stage,16),frame,value(stage,'scaleX',1));
    const support=chains[0][1];
    const supportToe=support.foot?.toeX??0;
    const turnAnchor=turnTravel(146)+scaleAt(146)*(valueAt(keys(walk,support.goal,13),146,value(support.goal,'x'))+supportToe);
    const frontStance=[turnAnchor+17,turnAnchor,turnAnchor+48,turnAnchor+46];
    const replaceSpan=(track:Key[],patch:Key[]):Key[]=>
      [...track.filter(([frame])=>frame<patch[0][0]),...patch,...track.filter(([frame])=>frame>patch.at(-1)![0])];
    for(const {view,head,drawing,inFrame,outFrame,mirror} of turns){
      const parts=children(drawing);
      const headStart=parts.findIndex(shape=>shape.getAttribute('name')==='Umber brush hair');
      const bodyStart=parts.findIndex(shape=>shape.getAttribute('name')==='Flank hair');
      if(headStart<1||bodyStart<=headStart)throw new Error('The turn artwork has changed.');
      for(const segment of [parts.slice(0,headStart),parts.slice(bodyStart)]){
        const group=create(drawing,'Node',{name:'Drawn body outside reversal',id:`0:${nextId++}`});
        drawing.insertBefore(group,segment[0]);
        for(const shape of segment)group.appendChild(shape);
        write(walk,group,18,[[0,1],[inFrame,0],[outFrame,1]],'hold');
      }
      write(walk,head,18,[[0,1],[inFrame,0],[outFrame,1]],'hold');
      write(walk,view,18,mirror===1?[[0,0],[48,1],[161,0]]:[[0,0],[161,1],[276,0]],'hold');
      const profileIndex=mirror===1?0:1;
      const torso=profileJoint(profiles[profileIndex],'Shoulders and pelvis');
      const tail=profileJoint(profiles[profileIndex],'Tail · base pivot');
      const samples=Array.from({length:outFrame-inFrame+1},(_,offset)=>{
        const frame=inFrame+offset;
        const turn=mirror===1?offset/(outFrame-inFrame):1-offset/(outFrame-inFrame);
        const front=ease(turn);
        const delay=(species==='cat'?.64:.44)*mirror*turn*(1-turn);
        const chest=ease(turn+delay), pelvis=ease(turn-delay);
        return {frame,front,turn,chest,pelvis};
      });
      const angles:Key[]=[[0,1],...samples.map(({frame,front})=>[frame,1-.35*front] as const),[346,1]];
      write(walk,view,16,angles);
      const shifts:Key[]=angles.map(([frame,width])=>[frame,mirror*(1-width)*4]);
      write(walk,view,13,shifts);
      // Project both profiles onto the same standing chest underneath the
      // front-facing skull. The leg and toe chains stay in floor space.
      const breadth=species==='cat'?.86:1;
      const frontal:Record<string,readonly (readonly [number,number])[]>={
        // At the handoff, these closed curves and their handles are symmetric.
        'Profile torso':[[-42,0],[-35,-17],[-27,-25],[-17,-35],[0,-39],[17,-35],[27,-25],[35,-17],
          [42,0],[37,12],[26,20],[10,23],[-10,23],[-26,20],[-37,12]],
        'Cream bib':[[-14,-33],[14,-33],[21,-20],[20,-8],[18,3],[11,12],
          [0,18],[-11,12],[-18,3],[-20,-8],[-21,-20]],
      };
      const shapeFrames=samples.filter(({frame})=>
        frame===inFrame||frame===outFrame||Math.abs(centerFrame-frame)%2===0);
      for(const shape of children(torso)){
        const name=shape.getAttribute('name')??'';
        if(name==='Coat highlight'||name==='Flank hair'||name==='body photo marking clip'){
          if(!shape.hasAttribute('id'))shape.setAttribute('id','0:'+nextId++);
          // Side surfaces recede behind the breast as the pet faces the viewer.
          const alpha=value(shape,'opacity',1);
          write(walk,shape,18,[[0,alpha],...samples.map(({frame,front})=>
            [frame,alpha*(1-ease(unit((front-.33)/.66)))] as const),[346,alpha]]);
        }
        const contour=frontal[name];
        if(!contour)continue;
        const vertices=Array.from(shape.getElementsByTagName('CubicDetachedVertex'));
        if(vertices.length!==contour.length)continue;
        vertices.forEach((vertex,i)=>{
          if(!vertex.hasAttribute('id'))vertex.setAttribute('id','0:'+nextId++);
          const [x,y]=contour[i], prev=contour[(i+contour.length-1)%contour.length], next=contour[(i+1)%contour.length];
          const frontX=x*breadth, restX=value(vertex,'x');
          const shoulder=unit((restX+16)/56);
          const centerHandle=Math.atan2(next[1]-prev[1],(next[0]-prev[0])*breadth);
          const handles=[['in',84,85,centerHandle+Math.PI,prev],['out',86,87,centerHandle,next]] as const;
          const blend=(pose:typeof samples[number])=>pose.pelvis+(pose.chest-pose.pelvis)*shoulder;
          function morph(key:number,rest:number,target:number){
            write(walk,vertex,key,[[0,rest],...shapeFrames.map(pose=>
              [pose.frame,rest+(target-rest)*blend(pose)] as const),[346,rest]]);
          }
          morph(24,restX,frontX-2);
          morph(25,value(vertex,'y'),y);
          for(const [side,angleKey,distanceKey,angle,neighbor] of handles){
            const restAngle=value(vertex,side+'Rotation');
            const delta=angle-restAngle;
            morph(angleKey,restAngle,restAngle+Math.atan2(Math.sin(delta),Math.cos(delta)));
            morph(distanceKey,value(vertex,side+'Distance'),.30*Math.hypot((neighbor[0]-x)*breadth,neighbor[1]-y));
          }
        });
      }
      const profileFrame=mirror===1?inFrame:outFrame;
      const bodyY=keys(walk,torso,14);
      const bodyAngle=keys(walk,torso,15);
      const restY=valueAt(bodyY,profileFrame,value(torso,'y'));
      const restAngle=valueAt(bodyAngle,profileFrame,value(torso,'rotation'));
      const bodyX=keys(walk,torso,13);
      const lean=species==='cat'?3.5:5.5;
      const torsoX=({front,pelvis}:typeof samples[number])=>
        value(torso,'x')-mirror*(lean*front+1.8*pelvis*(1-front));
      write(walk,torso,13,replaceSpan(bodyX,samples.map(pose=>[pose.frame,torsoX(pose)])));
      write(walk,torso,14,replaceSpan(bodyY,samples.map(({frame,front,chest,pelvis})=>
        [frame,restY+(value(torso,'y')-restY+2.3)*front+
          (species==='dog'?5.1:3.3)*chest*(1-pelvis)])));
      write(walk,torso,15,replaceSpan(bodyAngle,samples.map(({frame,front,chest,pelvis})=>
        [frame,restAngle*(1-front)+mirror*(.034*front+(chest-pelvis)*.18)])));
      // The profile art grows along local +X and its parent mirrors the whole pet.
      // Keep the tail's authored negative scale even when foreshortening at the pivot.
      const tailScale=value(tail,'scaleX',-1);
      const tailSpan=(rest:number,pose:(front:number)=>number):Key[]=>[
        [0,rest],[inFrame-18,rest],...samples.map(({frame,front})=>[frame,pose(front)] as const),
        [outFrame+18,rest],[346,rest],
      ];
      write(walk,tail,16,tailSpan(tailScale,front=>tailScale*(1-.86*front**1.5)));
      const tailX=value(tail,'x');
      write(walk,tail,13,tailSpan(tailX,front=>tailX+(8-tailX)*front));
      write(walk,tail,18,tailSpan(1,front=>1-ease(unit((front-.70)/.30))));
      const tailY=keys(walk,tail,14);
      const tailRestY=valueAt(tailY,profileFrame,value(tail,'y'));
      write(walk,tail,14,replaceSpan(tailY,samples.map(({frame,pelvis,chest})=>
        [frame,tailRestY+4.4*pelvis+(species==='cat'?4.5:2.8)*(chest-pelvis)])));
      const tailRotation=keys(walk,tail,15);
      const restTail=valueAt(tailRotation,profileFrame,value(tail,'rotation'));
      write(walk,tail,15,replaceSpan(tailRotation,samples.map(({frame,turn,front})=>
        [frame,restTail*(1-front)+Math.sin(Math.PI*turn)**2*(species==='dog'?.28:.36)])));

      chains[profileIndex].forEach(({goal,foot,root,reach,fore,far},index)=>{
        const slot=mirror===1?index:(index+2)%4;
        const horizontal=keys(walk,goal,13);
        const vertical=keys(walk,goal,14);
        const rootY=keys(walk,root,91);
        const rolls=foot?keys(walk,foot.bone,15):[];
        const restGoalX=valueAt(horizontal,profileFrame,value(goal,'x'));
        const restGoalY=valueAt(vertical,profileFrame,value(goal,'y'));
        const restRootY=valueAt(rootY,profileFrame,value(root,'y'));
        const restRootX=value(root,'x');
        const baseFootAngle=foot?.angle??0;
        const profileAngle=valueAt(rolls,profileFrame,baseFootAngle);
        const toeAt=(angle:number)=>foot?[
          foot.toeX*Math.cos(angle-baseFootAngle)-foot.toeY*Math.sin(angle-baseFootAngle),
          foot.toeX*Math.sin(angle-baseFootAngle)+foot.toeY*Math.cos(angle-baseFootAngle),
        ]:[0,0];
        const profileToe=toeAt(profileAngle);
        const profileX=turnTravel(profileFrame)+mirror*scaleAt(profileFrame)*(restGoalX+profileToe[0]);
        const planted=slot===1;
        const depths=new Map<number,number>();
        depthShift.set(goal,depths);
        const oldDepth=value(chains[0][slot].paw,'y')-value(chains[profileIndex][index].paw,'y');
        const posed=samples.map(pose=>{
          const {frame,front,turn}=pose;
          const width=valueAt(angles,frame,1), shift=valueAt(shifts,frame,0);
          const scale=scaleAt(frame);
          const progress=mirror===1?turn:1-turn;
          const start=slot===0?.01:slot===2?.30:.53;
          const swingPhase=unit((progress-start)/(slot===3?.45:.57));
          const swing=ease(swingPhase);
          const release=centerFrame+(species==='cat'?6:4);
          const transfer=ease(unit((frame-release)/Math.max(1,outFrame-release)));
          const lift=planted?(mirror===1?0:Math.sin(Math.PI*transfer)*4):
            Math.sin(Math.PI*swingPhase)**2*(fore?8:5.5);
          const worldX=planted?turnAnchor+(mirror===1?0:(profileX-turnAnchor)*transfer):
            profileX+(frontStance[slot]-profileX)*(mirror===1?swing:1-swing);
          // Bring the toe underneath the ankle in the front view. Matching the
          // toe alone still let the whole paw swing sideways when the drawing flipped.
          const angle=baseFootAngle+(profileAngle-baseFootAngle)*(1-front)+
            (Math.PI/2-baseFootAngle)*front**2;
          const [toeX,toeY]=toeAt(angle);
          const x=((worldX-turnTravel(frame))/scale-shift)/(mirror*width)-toeX;
          const depth=oldDepth*(1-(planted?transfer:swing));
          depths.set(frame,depth);
          const y=restGoalY+profileToe[1]-toeY-lift+depth;
          // As the chest faces the viewer, bring the upper limb into the
          // chest silhouette. Solve reach by lowering the joint if needed.
          const side=slot<2?-1:1;
          const frontJoint=torsoX(pose)-2+mirror*side*(fore?14:17)*breadth;
          const gathering=front**1.55;
          const preferredX=restRootX+(frontJoint-restRootX)*gathering;
          const compression=(fore?3.8:6.2)*Math.sin(Math.PI*turn);
          const catHip=restRootY+(fore?2.4:3.4)*Math.sin(Math.PI*turn)**2;
          const rootX=Math.max(x-reach*.8,Math.min(x+reach*.8,preferredX));
          const roomReach=Math.sqrt(Math.max(0,(reach-.5)**2-(x-rootX)**2));
          const hipY=Math.max(species==='cat'?catHip:restRootY+compression,y-roomReach);
          return {frame,x,y,rootX,hipY,angle};
        });
        write(walk,goal,13,replaceSpan(horizontal,posed.map(({frame,x})=>[frame,x])));
        write(walk,goal,14,replaceSpan(vertical,posed.map(({frame,y})=>[frame,y])));
        const joints=posed;
        write(walk,root,90,replaceSpan(keys(walk,root,90),joints.filter(({frame})=>
          frame===profileFrame||Math.abs(frame-centerFrame)%2===0).map(({frame,rootX})=>[frame,rootX])));
        // Start loading the joint during braking and release it into the next
        // stride. Keep the reach correction continuous across the profile key.
        const first=mirror===1?inFrame-18:inFrame;
        const last=mirror===1?outFrame:outFrame+18;
        const loaded=Array.from({length:last-first+1},(_,index)=>{
          const frame=first+index;
          const steady=posed[frame-inFrame]?.hipY??valueAt(rootY,frame,restRootY);
          const reachCorrection=Math.max(...posed.map(pose=>pose.hipY-Math.abs(pose.frame-frame)*.5));
          return [frame,Math.max(steady,reachCorrection)] as const;
        });
        write(walk,root,91,replaceSpan(rootY,loaded));
        if(foot)write(walk,foot.bone,15,replaceSpan(rolls,posed.map(({frame,angle})=>[frame,angle])));
      });
    }
  }
  // Reconstruct the actual toe from the ankle and roll tracks, including
  // foreshortening through the pivot. Draw both the debug dot and its shadow
  // from that sample instead of leaving a second set of footprints behind.
  function showContacts(animation:Element,index:number,from:number,to:number){
    const sign=index?-1:1;
    const view=byNumber(index?650:569);
    const at=(part:Element,key:number,field:string,rest=0)=>{
      const track=keys(animation,part,key);
      return (f:number)=>valueAt(track,f,value(part,field,rest));
    };
    const width=at(view,16,'scaleX',1),shift=at(view,13,'x'),rise=at(view,14,'y');
    chains[index].forEach(({foot,goal,paw},leg)=>{
      if(!foot)return;
      const x=at(goal,13,'x'),y=at(goal,14,'y'),angle=at(foot.bone,15,'rotation');
      const horizontal:Key[]=[],alpha:Key[]=[[0,0],[from-1,0]],loaded:Key[]=[];
      const shadow=byNumber((index?730:649)-leg);
      for(let frame=from;frame<to;frame++){
        const a=angle(frame)-foot.angle,cos=Math.cos(a),sin=Math.sin(a);
        const depth=animation===walk?depthShift.get(goal)?.get(frame)??0:0;
        const lift=value(paw,'y')+4+depth-(y(frame)+rise(frame)+foot.toeY*cos+foot.toeX*sin);
        const grounded=Number(Math.abs(lift)<.08);
        if(loaded.at(-1)?.[1]!==grounded)loaded.push([frame,grounded]);
        const center=x(frame)+foot.ankleX*cos-foot.ankleY*sin;
        horizontal.push([frame,shift(frame)+sign*width(frame)*center]);
        alpha.push([frame,.64*(1-ease(unit(lift/9)))]);
      }
      alpha.push([to,0]);
      write(animation,foot.contact,18,loaded,'hold');
      write(animation,shadow,13,horizontal);
      if(animation===walk&&index===1){
        const base=value(shadow,'y');
        write(animation,shadow,14,[[0,base],...Array.from(depthShift.get(goal)!,([f,offset])=>[f,base+offset] as const),[346,base]]);
      }
      write(animation,shadow,18,alpha,'hold');
    });
  }
  showContacts(walk,0,48,161);
  showContacts(walk,1,161,276);
  write(walk,byNumber(401),18,[[0,1],[27,1],[28,0],[296,1]],'hold');
  if(species==='dog'){
    leadWalkTurns();
    // Chase on the same planted rig. Shorten only the two strides, keeping
    // both drawn turns, the standing reversal and their contact keys intact.
    const ball=byNumber(771);
    for(const obj of children(play)){
      if(![idOf(ball),idOf(camera)].includes(obj.getAttribute('objectId')!))play.removeChild(obj);
    }
    const chaseTime=(frame:number)=>frame-20*unit((frame-52)/88)-20*unit((frame-182)/88);
    for(const object of children(walk)){
      if(object.getAttribute('objectId')===idOf(camera))continue;
      const copy=object.cloneNode(true) as Element;
      for(const prop of children(copy)){
        const frames=children(prop);
        const original=frames.map(k=>[value(k,'frame'),value(k,'value')] as const);
        let last=-1;
        for(const key of frames){
          const frame=value(key,'frame');
          // Sample the leg chains on a common two-frame grid. Rounding
          // each key separately introduces one-frame kicks at toe-off.
          const stride=(frame>52&&frame<140)||(frame>182&&frame<270);
          const step=stride&&key.tagName==='KeyFrameDouble'&&key.getAttribute('interpolationType')==='linear'?2:1;
          const time=Math.round(chaseTime(frame)/step)*step;
          if(time===last){prop.removeChild(key);continue;}
          last=time;
          key.setAttribute('frame',String(time));
          if(key.tagName==='KeyFrameDouble'&&key.getAttribute('interpolationType')==='linear'&&chaseTime(frame)!==time){
            const source=time+20*unit((time-52)/68)+20*unit((time-162)/68);
            key.setAttribute('value',String(valueAt(original,source,0)));
          }
        }
      }
      play.appendChild(copy);
    }
    // Center the whole run, including the snout at the right-hand brake.
    // The prop lives in room coordinates, outside the portrait camera.
    const zoom=keys(play,camera,16),wide=Math.min(...zoom.map(([,s])=>s));
    const pan=distance*wide/2;
    write(play,camera,13,zoom.map(([frame,s])=>[frame,value(camera,'x')-pan*unit((zoom[0][1]-s)/(zoom[0][1]-wide))]));
    write(play,ball,18,[[0,0],[10,0],[16,1],[257,1],[273,0]]);
    write(play,ball,13,[[0,42],[10,42],[22,94],[33,201-pan],[48,281-pan],[70,327-pan],[104,347-pan],
      [121,345-pan],[141,298-pan],[175,191-pan],[213,99-pan],[235,86-pan],[254,94-pan],[273,104-pan]]);
    write(play,ball,14,[[0,476],[10,476],[19,452],[28,460],[47,434],[65,459],
      [81,445],[96,459],[123,459],[144,447],[163,459],[220,459],[255,465],[273,506]]);
    write(play,ball,15,[[0,0],[10,0],[48,3.8],[100,5],[121,5.05],[212,-2.4],[270,-2]]);
    // Keep front paws at the floor while the chest loads and recovers.
    const chest=byNumber(422),neck=byNumber(442);
    const load:Key[]=[[0,1],[18,1],[25,.956],[28,.97],[35,1],[256,1],[262,.94],[269,.967],[284,1],[306,1]];
    write(play,chest,17,load.map(([f,s])=>[f,s*value(chest,'scaleY',1)]));
    const y=value(neck,'y');
    write(play,neck,14,[[0,y],[16,y],[24,y+4],[28,y+2],[36,y],[256,y],[264,y+5],[274,y+1],[286,y],[306,y]]);
    write(play,neck,15,[[0,0],[13,0],[20,-.065],[28,.035],[36,0],[256,0],[265,-.035],[280,0],[306,0]]);
    for(const id of [456,462]){
      for(const part of children(byNumber(id)).filter(p=>/iris|pupil|glint|catchlight/i.test(p.getAttribute('name')??''))){
        const x=value(part,'x'),y=value(part,'y');
        write(play,part,13,[[0,x],[9,x],[15,x-2.8],[21,x-2],[28,x+1.6],[34,x],[306,x]]);
        write(play,part,14,[[0,y],[9,y],[16,y+2],[27,y+2],[34,y],[306,y]]);
      }
    }
    return;
  }

  const dot=create(artboard,'Node',{name:'Laser dot',x:264,y:424,opacity:0});
  // Rive draws earlier siblings above later ones. Place the dot above the room paint.
  artboard.insertBefore(dot,artboard.firstChild);
  const posX=bindNumber('laserX',264), posY=bindNumber('laserY',424);
  posX(dot,13);
  posY(dot,14);
  bindNumber('laserVisible')(dot,18);
  bindNumber('laserActive');
  const dotShape=create(dot,'Shape',{name:'Laser core'});
  create(dotShape,'Ellipse',{width:7,height:5});
  create(create(dotShape,'Fill'),'SolidColor',{colorValue:'FFFF2D57'});
  const glow=create(dot,'Shape',{name:'Laser glow'});
  create(glow,'Ellipse',{width:13,height:9});
  create(create(glow,'Fill'),'SolidColor',{colorValue:'4FFF2D57'});

  const pursuit=create(camera,'Node',{name:'Cat pursuit · room-relative travel'});
  pursuit.appendChild(stage);
  bindNumber('laserTravelX')(pursuit,13);
  const rightTurn=byNumber(98000);
  const profile=byNumber(569);
  const direction=profiles[0];
  const landingScale=valueAt(keys(play,stage,16),136,value(stage,'scaleX',1));
  const landingHeight=valueAt(keys(play,stage,17),136,value(stage,'scaleY',1));
  bindNumber('laserLandingOffset',(value(chains[0][0].paw,'x')+12)*landingScale);
  const getPart=(name:string)=>{
    const node=Array.from(direction.getElementsByTagName('Node')).find(item=>item.getAttribute('name')===name);
    if(!node)throw new Error(`Missing cat rig part ${name}.`);
    return node;
  };
  const preserved=new Set([idOf(camera),idOf(stage)]);
  for(const object of children(play))if(!preserved.has(object.getAttribute('objectId')??''))play.removeChild(object);
  // Reuse the personalized camera and its scale tracks, and keep the travel root independent.
  write(play,stage,13,[[0,0],[306,0]]);
  const turnEnd=277;
  write(play,byNumber(407),18,[[0,1],[28,0],[turnEnd,1]],'hold');
  write(play,rightTurn,18,[[0,0],[28,1],[48,0],[256,1],[turnEnd,0]],'hold');
  write(play,profile,18,[[0,0],[48,1],[256,0]],'hold');
  write(play,byNumber(401),18,[[0,1],[28,0],[turnEnd,1]],'hold');
  write(play,byNumber(771),18,[[0,0]],'hold');
  // Take the already personalized drawn front↔profile turn tracks into this action.
  const walkObjects=new Map(children(walk).map(item=>[item.getAttribute('objectId'),item]));
  for(const node of Array.from(rightTurn.getElementsByTagName('*'))){
    const object=walkObjects.get(idOf(node));
    if(!object)continue;
    for(const property of children(object)){
      const source=children(property);
      if(!source.length)continue;
      const hold=source.every(frame=>frame.getAttribute('interpolationType')==='hold');
      const motion:Key[]=source.map(frame=>[value(frame,'frame'),value(frame,'value')]);
      const segment:Key[]=[[28,valueAt(motion,28,0,hold)],...motion.filter(([frame])=>frame>28&&frame<48),
        [48,valueAt(motion,48,0,hold)]];
      if(segment.every(([,v])=>v===segment[0][1])){
        write(play,node,Number(property.getAttribute('propertyKey')),[segment[0]],'hold');
      }else if(hold) {
        // A held value on the way out must switch one frame later on the way back.
        const mirrored:Key[]=[[256,segment.at(-1)![1]],...segment.slice(1).reverse().map(([frame],index)=>
          [305-frame,segment[segment.length-2-index][1]] as const)];
        write(play,node,Number(property.getAttribute('propertyKey')),[...segment,...mirrored],'hold');
      }else write(play,node,Number(property.getAttribute('propertyKey')),
        [...segment,...segment.slice().reverse().map(([frame,v])=>[304-frame,v] as const)]);
    }
  }
  const head=getPart('Head · neck pivot');
  const body=getPart('Shoulders and pelvis');
  const tail=getPart('Tail · base pivot');
  const beats=[{look:58,crouch:74,stalk:98,load:108,push:118,peak:126,fore:136,compress:142,hind:148,settle:158},
    {look:165,crouch:176,stalk:196,load:204,push:214,peak:222,fore:232,compress:238,hind:244,settle:253}];
  const wave=(pattern:readonly number[],defaultValue=0):Key[]=>[
    [0,defaultValue],[48,defaultValue],
    ...beats.flatMap(beat=>Object.values(beat).map((frame,index)=>[frame,pattern[index]] as const)),
    [turnEnd,defaultValue],
  ];
  const nearEar=getPart('Near floppy ear');
  const eye=getPart('Eye · blink pivot');
  const gaze=create(eye,'Node',{name:'Laser · track before crouch'});
  eye.insertBefore(gaze,eye.firstChild);
  for(const part of children(eye).filter(p=>/iris|pupil|glint|catchlight/i.test(p.getAttribute('name')??'')))gaze.appendChild(part);
  bindNumber('laserGazeX')(gaze,13);
  bindNumber('laserGazeY')(gaze,14);
  write(play,nearEar,15,wave([-.14,-.09,-.06,-.15,-.08,.03,.12,.09,.03,0]));
  write(play,head,15,wave([.09,.19,.14,.20,-.06,-.075,.12,.20,.09,0]));
  write(play,head,14,wave([2,6,6,9,-1,-2,3,6,2,0].map(offset=>value(head,'y')+offset),value(head,'y')));
  write(play,body,14,wave([0,15,13,20,3,0,6,14,6,0].map(offset=>value(body,'y')+offset),value(body,'y')));
  write(play,body,15,wave([0,.02,.01,.08,-.11,-.09,.05,.11,.03,0]));
  write(play,tail,14,wave([0,14,12,18,3,0,5,12,5,0].map(offset=>value(tail,'y')+offset),value(tail,'y')));
  write(play,tail,15,[[0,0],[48,0],...beats.flatMap(b=>[
    [b.look,-.04],[b.crouch,.03],[b.stalk,.08],[b.load,.14],[b.push,-.26],[b.peak,-.37],
    [b.fore,-.17],[b.compress,.10],[b.hind,.22],[b.settle-2,.06],[b.settle+2,0],
  ] as const),[turnEnd,0]]);
  write(play,profile,14,wave([0,0,0,0,-3,-19,0,0,0,0]));
  for(const {name,limb,root,goal,fore:front,far} of chains[0]){
    const x=value(goal,'x'), y=value(goal,'y');
    const rootY=value(limb,'y');
    write(play,root,91,wave((front?[0,15,13,17,2,-4,6,18,6,0]:[0,16,14,22,4,-2,1,7,7,0])
      .map(offset=>rootY+offset),rootY));
    const horizontal=front?(far?[0,1,1,1,6,18,10,10,10,0]:[0,2,10,9,12,24,12,12,12,0])
      :(far?[0,3,3,6,-4,-11,-9,-3,2,0]:[0,5,5,8,-8,-17,-13,-7,2,0]);
    const vertical=front?(far?[0,0,0,0,-4,-11,0,0,0,0]:[0,0,-9,0,-5,-12,0,0,0,0])
      :(far?[0,0,0,0,0,-12,-10,-7,0,0]:[0,0,0,0,0,-15,-13,-8,0,0]);
    write(play,goal,13,wave(horizontal.map(offset=>x+offset),x));
    write(play,goal,14,wave(vertical.map(offset=>y+offset),y));
    const point=create(pursuit,'Node',{name:`Laser ${name.toLowerCase()} landing target`,id:`0:${nextId++}`,
      x:(x+(front?(far?10:12):2))*landingScale,y:y*landingHeight});
    const plant=beats.flatMap(({fore,hind,settle})=>{
      const frame=front?fore:hind;
      return [[frame-2,0],[frame,1],[settle-2,1],[settle,0]] as const;
    });
    contact(play,goal,point,[[0,0],...plant,[306,0]]);
  }
  const spring=wave([0,.065,.028,.11,-.064,-.07,.025,.105,.048,0]);
  axes[0].bend(play,spring.map(([frame])=>frame),frame=>{
    const flex=(lag:number)=>valueAt(spring,frame-lag,0);
    const a=flex(0);
    return [-a,2*a,-a,-a*.45,flex(2),flex(5)*1.9,flex(9)*2.1];
  });
  showContacts(play,0,48,256);
  leadWithHead(play,rightTurn,[[28,48],[256,276]]);
  leadWalkTurns();
  // The drawn cat head sits higher than the standing torso during the
  // pivot. Lower it with the weight transfer to keep the neck joined.
  connectCatHeadDuringBrake(rightTurn,[[0,0],[28,0],[38,5],[48,8],[146,8],[151,9],[156,10],[161,11],[346,0]]);
  connectCatHeadDuringBrake(byNumber(99109),[[0,0],[161,11],[166,10],[171,9],[178,8],[276,8],[286,3],[296,0],[346,0]]);
  const playHead=children(rightTurn).find(node=>node.getAttribute('name')==='Drawn head · neck contact during pivot')!;
  write(play,playHead,14,[[0,0],[28,0],[38,5],[48,8],[256,8],[266,3],[276,0],[306,0]]);
}
