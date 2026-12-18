import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';
import { compactWalkGeometry } from '../src/walk-geometry';

const segments=[
  [0,27,0,27],
  [28,47,295,276],
  [48,145,178,275],
  [146,177,177,146],
  [178,275,48,145],
  [276,295,47,28],
  [296,346,296,346],
] as const;
const segmentEnds=new Set<number>(segments.map(([,end])=>end));

export function authorOppositeWalk(document:Document) {
  const nodes=Array.from(document.getElementsByTagName('*'));
  const name=(node:Element)=>node.getAttribute('name');
  const idOf=(node:Element)=>node.getAttribute('id')!;
  const objects=new Map(nodes.filter(node=>node.hasAttribute('id')).map(node=>[idOf(node),node]));
  const walk=nodes.find(node=>node.tagName==='LinearAnimation'&&name(node)==='Walk');
  const model=objects.get('0:70001'), instance=objects.get('0:70002'), idle=objects.get('0:827');
  const state=walk&&nodes.find(node=>node.tagName==='AnimationState'&&node.getAttribute('animationId')===idOf(walk));
  const entry=idle&&state&&children(idle).find(node=>node.getAttribute('stateToId')===idOf(state));
  if(!walk||!model||!instance||!idle||!state||!entry)throw new Error('Missing Walk direction components.');
  let nextId=nodes.reduce((max,node)=>Math.max(max,Number(idOf(node)?.match(/^0:(\d+)$/)?.[1]??0)),0)+1;
  const id=()=> '0:'+nextId++;
  function add(parent:Element,tag:string,attrs:Record<string,string|number>={}) {
    const node=document.createElement(tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
    parent.appendChild(node);
    return node;
  }
  const direction=id();
  add(model,'ViewModelPropertyNumber',{id:direction,name:'walkLeftFirst'});
  add(instance,'ViewModelInstanceNumber',{viewModelPropertyId:direction,propertyValue:1});
  const alternate=walk.cloneNode(false) as Element;
  alternate.setAttribute('id',id());
  alternate.setAttribute('name','Walk · left first');
  walk.parentNode!.insertBefore(alternate,walk.nextSibling);
  const time=(node:Element)=>Number(node.getAttribute('frame'));
  const sample=(keys:Element[],frame:number)=>{
    const index=keys.findIndex(node=>time(node)>=frame);
    if(index<=0)return keys[index===-1?keys.length-1:0].getAttribute('value')!;
    const end=keys[index],start=keys[index-1];
    if(time(end)===frame)return end.getAttribute('value')!;
    const a=start.getAttribute('value')!;
    if(start.tagName!=='KeyFrameDouble'||start.getAttribute('interpolationType')==='hold')return a;
    const b=Number(end.getAttribute('value'));
    return String(Number(a)+(b-Number(a))*(frame-time(start))/(time(end)-time(start)));
  };
  const walkObjects=new Map(children(walk).map(node=>[node.getAttribute('objectId'),node]));
  const viewIds=new Set(['0:407','0:569','0:650','0:98000','0:99109']);
  function viewOpacity(target:string) {
    let parent=objects.get(target)?.parentNode;
    while(parent?.nodeType===1){
      const element=parent as Element;
      if(viewIds.has(idOf(element))){
        const tracks=walkObjects.get(idOf(element));
        const opacity=tracks&&children(tracks).find(track=>track.getAttribute('propertyKey')==='18');
        return opacity?children(opacity):[];
      }
      parent=parent.parentNode;
    }
    return [];
  }
  for(const object of children(walk)){
    const target=object.getAttribute('objectId')!;
    const copy=add(alternate,'KeyedObject',{objectId:target});
    const opacity=viewOpacity(target);
    for(const property of children(object)){
      const keys=children(property);
      if(!keys.length)continue;
      const propertyKey=property.getAttribute('propertyKey')!;
      const track=add(copy,'KeyedProperty',{propertyKey});
      if(target==='0:397'||target==='0:10069'){
        const pivot=target==='0:10069'?Number(objects.get(target)!.getAttribute('x')):0;
        for(const original of keys){
          const key=original.cloneNode(true) as Element;
          if(propertyKey==='13')key.setAttribute('value',String(2*pivot-Number(original.getAttribute('value'))));
          track.appendChild(key);
        }
        continue;
      }
      const hold=keys.every(key=>key.tagName!=='KeyFrameDouble'||key.getAttribute('interpolationType')==='hold');
      const geometry=keys[0].tagName==='KeyFrameDouble';
      const sampled=new Map<number,string>();
      for(const [begin,end,sourceStart,sourceEnd] of segments){
        if(opacity.length&&!Number(sample(opacity,sourceStart))&&!Number(sample(opacity,sourceEnd))&&
          !opacity.some(key=>time(key)>Math.min(sourceStart,sourceEnd)&&time(key)<Math.max(sourceStart,sourceEnd)&&Number(key.getAttribute('value'))))continue;
        const rate=(sourceEnd-sourceStart)/(end-begin);
        const phase=new Set<number>([begin,end]);
        for(const key of keys){
          const frame=Math.round(begin+(time(key)-sourceStart)/rate);
          if(frame>begin&&frame<end)phase.add(frame);
          if(hold&&rate<0&&frame+1>begin&&frame+1<end)phase.add(frame+1);
        }
        for(const frame of [...phase].sort((a,b)=>a-b)){
          sampled.set(frame,sample(keys,sourceStart+(frame-begin)*rate));
        }
      }
      const values=[...sampled];
      for(const [index,[frame,value]] of values.entries()){
        const previous=values[index-1]?.[1],next=values[index+1]?.[1];
        if(value===previous&&(hold||value===next))continue;
        const directionStep=propertyKey==='16'&&next!==undefined&&Number(value)*Number(next)<0;
        const interpolationType=hold||segmentEnds.has(frame)||directionStep?'hold':'linear';
        add(track,keys[0].tagName,{frame,value,...(geometry?{interpolationType}:{})});
      }
      if(!track.firstChild)copy.removeChild(track);
    }
    if(!copy.firstChild)alternate.removeChild(copy);
  }
  compactWalkGeometry(alternate,true);
  const alternateState=state.cloneNode(true) as Element;
  alternateState.setAttribute('id',id());
  alternateState.setAttribute('animationId',idOf(alternate));
  alternateState.setAttribute('x','650');
  state.parentNode!.appendChild(alternateState);
  const alternateEntry=entry.cloneNode(true) as Element;
  alternateEntry.setAttribute('stateToId',idOf(alternateState));
  idle.appendChild(alternateEntry);
  for(const [transition,expected] of [[entry,0],[alternateEntry,1]] as const){
    const condition=add(transition,'TransitionViewModelCondition',{opValue:'equal'});
    const source=add(add(condition,'TransitionPropertyViewModelComparator'),'BindablePropertyNumber');
    add(source,'DataBindContext',{sourcePathIds:idOf(model)+'-'+direction,propertyKey:636});
    add(condition,'TransitionValueNumberComparator',{value:expected});
  }
}

export function alternateWalkProgression(source:string) {
  const action='    animate(model, action)';
  if(!source.includes(action))throw new Error('Missing the care animation dispatch.');
  return source.replace(action,`    if action == 'walk' then
        local direction = model:getNumber('walkLeftFirst')
        if direction then direction.value = 1 - direction.value end
    end
    animate(model, action)`);
}
