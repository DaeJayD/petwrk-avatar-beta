import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';
import type { RoomSpecies } from './species-room';
import { welcomePivot } from './welcome-timing';

type Key = readonly [frame:number,value:number];
type Attrs = Record<string,string|number>;
type Tracks = Map<string,{keys:Key[];hold:boolean}>;
export const furnishingFrames={arrive:156,leave:176} as const;
export const wakeFrames=220;
export const wakeCameraStart=183;

export function authorFurnishingRoom(document:Document,species:RoomSpecies) {
  const all=Array.from(document.getElementsByTagName('*'));
  const byId=new Map(all.map(node=>[node.getAttribute('id'),node]));
  const get=(value:number)=>{
    const node=byId.get('0:'+value);
    if(!node)throw new Error(`Missing Pets Room component ${value}.`);
    return node;
  };
  let nextId=all.reduce((max,node)=>Math.max(max,Number(node.getAttribute('id')?.match(/^0:(\d+)$/)?.[1]??0)),0)+1;
  const id=()=>`0:${nextId++}`;
  function add(parent:Element,tag:string,attrs:Attrs={}) {
    const node=document.createElement(tag);
    for(const [name,value] of Object.entries(attrs))node.setAttribute(name,String(value));
    parent.appendChild(node);
    return node;
  }
  const value=(node:Element,name:string,fallback=0)=>Number(node.getAttribute(name)??fallback);
  const cat=species==='cat';
  const label=cat?'Window Perch':'Storybook Bed';
  const model=get(70001), instance=get(70002), artboard=get(2), scene=get(70034);
  function field(name:string,kind:'Number'|'String',initial:string|number) {
    const fieldId=id();
    add(model,'ViewModelProperty'+kind,{id:fieldId,name});
    add(instance,'ViewModelInstance'+kind,{viewModelPropertyId:fieldId,propertyValue:initial});
    return (target:Element,propertyKey:number)=>add(target,'DataBindContext',{sourcePathIds:'0:70001-'+fieldId,propertyKey});
  }
  field('furnishingState','Number',0);
  field('furnishingReady','Number',0);
  field('furnishingPhase','Number',0);
  field('furnishingRequest','String','');
  field('wakePhase','Number',0);
  field('wakeShown','Number',0);
  const visible=field('furnishingOpacity','Number',0);
  const hitY=field('furnishingHitY','Number',1000);
  const actionY=field('furnishingActionY','Number',1000);
  const actionLabel=field('furnishingActionLabel','String','Unlock');

  function shape(parent:Element,name:string,tag:string,geometry:Attrs,x:number,y:number,fill:string,ink?:string) {
    const object=add(parent,'Shape',{name,x,y});
    add(object,tag,geometry);
    add(add(object,'Fill'),'SolidColor',{colorValue:fill});
    if(ink)add(add(object,'Stroke',{thickness:1.4,cap:'round',join:'round'}),'SolidColor',{colorValue:ink});
    return object;
  }
  const oval=(parent:Element,name:string,x:number,y:number,width:number,height:number,fill:string,ink?:string)=>
    shape(parent,name,'Ellipse',{width,height},x,y,fill,ink);
  const rect=(parent:Element,name:string,x:number,y:number,width:number,height:number,radius:number,fill:string,ink?:string)=>
    shape(parent,name,'Rectangle',{width,height,cornerRadiusTL:radius},x,y,fill,ink);
  const purchase=add(get(70082),'Node',{name:'Furnishing unlock and equip',y:1000});
  get(70082).insertBefore(purchase,get(70109));
  actionY(purchase,14);
  const copy=add(purchase,'Text',{name:'Furnishing action label',x:275,y:563});
  const style=id();
  const paint=add(copy,'TextStylePaint',{id:style,fontAssetId:'0:1',fontSize:13});
  add(add(paint,'Fill'),'SolidColor',{colorValue:'FF49326B'});
  actionLabel(add(copy,'TextValueRun',{styleId:style,text:'Unlock'}),268);
  const purchaseButton=rect(purchase,'Furnishing reward action',308,575,98,44,13,'FFECF5F5','FFCCE3E5');
  for(const node of [get(70065),get(70113)])node.getElementsByTagName('TextValueRun')[0].setAttribute('text',label);
  if(cat){
    const icon=get(70109);
    for(const [part,name,y,width,height] of [[70110,'Sill bracket',5,9,12],[70111,'Padded perch',-2,26,8]] as const) {
      const component=get(part), geometry=children(component)[0];
      component.setAttribute('name',name);
      component.setAttribute('y',String(y));
      geometry.setAttribute('width',String(width));
      geometry.setAttribute('height',String(height));
    }
    icon.setAttribute('name','Window perch swatch');
  }

  const back=add(scene,'Node',{name:label+' · cushion and supports',opacity:0});
  const rim=add(scene,'Node',{name:label+' · near edge',opacity:0});
  const camera=get(10069);
  const cameraWrap=camera.parentNode!.parentNode as Element;
  scene.insertBefore(back,get(10070));
  scene.insertBefore(rim,cameraWrap);
  visible(back,18);
  visible(rim,18);
  const contact=cat?334:404, center=cat?284:279;
  const y=contact-value(scene,'y');
  let cushion:Element;
  let perchEdge:Element|undefined, perchEdgeBehind:Element|undefined;
  if(cat){
    perchEdge=add(rim,'Node',{id:id(),name:'Perch edge in front of paws',opacity:0});
    perchEdgeBehind=add(back,'Node',{id:id(),name:'Perch edge behind cat'});
    for(const edge of [perchEdge,perchEdgeBehind]){
      for(const x of [249,268,288,309,328])oval(edge,'Cushion stitch',x,y+3,4,1.4,'FFDCCFE3');
      rect(edge,'Stitched cushion edge',center,y+5,161,12,6,'FF9C87AD','FF5D4A72');
    }
    cushion=oval(back,'Tufted sage cushion',center,y-2,159,20,'FFB7C9BC','FF63796D');
    rect(back,'Window perch seat rail',center,y+5,160,12,5,'FFC9B8D4','FF5D4A72');
    rect(back,'Left perch leg',228,y+40,10,72,4,'FF8E7C9B','FF5D4A72');
    rect(back,'Right perch leg',339,y+40,10,72,4,'FF8E7C9B','FF5D4A72');
    rect(back,'Lower support rail',283,y+60,104,7,3,'FFA18DAC','FF5D4A72');
    oval(back,'Perch floor shadow',277,y+77,146,16,'38544263');
  }else{
    perchEdge=add(rim,'Node',{id:id(),name:'Bolster in front of resting paws',opacity:0});
    perchEdgeBehind=add(back,'Node',{id:id(),name:'Bolster behind floor path'});
    for(const edge of [perchEdge,perchEdgeBehind]){
      for(const x of [240,258,279,300,319])oval(edge,'Flax stitch',x,y+14,5,1.5,'FFDDCDE4');
      oval(edge,'Front bolster',center,y+13,155,20,'FF9C86AD','FF5D4A72');
    }
    cushion=oval(back,'Inset quilted cushion',center,y+2,141,30,'FFE7D7EA','FF806B91');
    oval(back,'Soft rear bolster',center,y-5,157,39,'FFC7AFD1','FF5D4A72');
    oval(back,'Bed contact shadow',center-4,y+17,159,24,'4A544263');
  }
  cushion.setAttribute('id',id());
  const hitGroup=add(get(70145),'Node',{name:label+' · keyboard and pointer target',y:1000});
  hitY(hitGroup,14);
  const roomButton=rect(hitGroup,label+' touch area',327,contact-1,76,44,0,'00000000');
  function listener(target:Element,label:string,command:string) {
    const targetId=id();
    target.setAttribute('id',targetId);
    add(target,'SemanticData',{role:'button',label});
    const listener=add(get(819),'StateMachineListener',{name:label,targetId});
    add(listener,'ListenerInputType',{listenerTypeValue:'click'});
    add(add(listener,'ListenerInputTypeSemantic',{listenerTypeValue:'semanticAction'}),'SemanticInput',{actionType:'tap'});
    const change=add(add(listener,'ListenerViewModelChange'),'BindablePropertyString',{propertyValue:command});
    add(change,'DataBindContext',{sourcePathIds:'0:70001-0:70003',propertyKey:635,direction:'true'});
  }
  listener(purchaseButton,cat?'Manage window perch':'Manage dog bed','furnishing-toggle');
  listener(roomButton,cat?'Use window perch':'Use dog bed','furnishing-use');

  const walk=all.find(node=>node.tagName==='LinearAnimation'&&node.getAttribute('name')==='Walk')!;
  const original:Tracks=new Map();
  for(const object of children(walk)){
    for(const property of children(object)){
      const frames=children(property);
      if(!frames.length||frames.some(node=>node.tagName!=='KeyFrameDouble'))continue;
      original.set(object.getAttribute('objectId')+':'+property.getAttribute('propertyKey'),{
        keys:frames.map(node=>[value(node,'frame'),value(node,'value')]),
        hold:frames.every(node=>node.getAttribute('interpolationType')==='hold'),
      });
    }
  }
  function sample(keys:Key[],frame:number,hold:boolean) {
    const next=keys.findIndex(([time])=>time>=frame);
    if(next<0)return keys.at(-1)![1];
    const [end,to]=keys[next];
    if(next===0||end===frame)return to;
    const [start,from]=keys[next-1];
    return hold?from:from+(to-from)*(frame-start)/(end-start);
  }
  function remap(timing:Key[]) {
    const output:Tracks=new Map();
    for(const [property,track] of original){
      const remapped=new Map<number,number>();
      for(let i=1;i<timing.length;i++){
        const [start,from]=timing[i-1], [end,to]=timing[i];
        remapped.set(start,sample(track.keys,from,track.hold));
        if(to>from)for(const [frame,value] of track.keys){
          if(frame>from&&frame<to)remapped.set(Math.round(start+(end-start)*(frame-from)/(to-from)),value);
        }
        remapped.set(end,sample(track.keys,to,track.hold));
      }
      output.set(property,{keys:[...remapped],hold:track.hold});
    }
    return output;
  }
  const arriving=remap([[0,0],[48,48],[106,112],[130,119],[156,119]]);
  const leaving=remap([[0,119],[26,121],[44,146],[67,178],[112,249],[124,276],[143,296],[176,346]]);
  const sleepDirection=get(651);
  const sleepPaws=[685,683,679,677,660,658,654,652].map(get);
  const foldedLegs=[add(sleepDirection,'Node',{id:id(),name:'Nap · folded forelegs',opacity:0}),
    add(sleepDirection,'Node',{id:id(),name:'Nap · tucked hind legs',opacity:0})];
  for(const group of foldedLegs)sleepDirection.insertBefore(group,sleepPaws[0]);
  {
    function folded(group:Element,number:number,x:number,y:number,rotation:number,scaleX:number,scaleY:number) {
      const copy=get(number).cloneNode(true) as Element;
      for(const child of Array.from(copy.getElementsByTagName('*'))){
        if(child.tagName==='Skin'||child.tagName.endsWith('Constraint'))child.parentNode!.removeChild(child);
        else child.removeAttribute('id');
      }
      copy.removeAttribute('id');
      for(const [key,value] of Object.entries({x,y,rotation,scaleX,scaleY}))copy.setAttribute(key,String(value));
      group.appendChild(copy);
    }
    const [fore,hind]=foldedLegs;
    folded(fore,685,19,-4,.06,.91,.87);
    folded(fore,683,35,-19,.94,.81,.49);
    folded(hind,679,-25,-4,-.06,.89,.86);
    folded(hind,677,-32,-20,-1.02,.88,.50);
  }
  function set(tracks:Tracks,node:Element,property:number,keys:Key[],hold=false) {
    tracks.set(node.getAttribute('id')+':'+property,{keys,hold});
  }
  function easePose(tracks:Tracks,node:Element,property:number,keys:Key[]) {
    const speeds=keys.slice(1).map(([end,to],index)=>(to-keys[index][1])/(end-keys[index][0]));
    const tangent=keys.map((_,index)=>{
      const before=speeds[index-1]??0, after=speeds[index]??0;
      return before*after<=0?0:2*before*after/(before+after);
    });
    const smoothed:Key[]=[];
    for(let index=0;index<keys.length-1;index++){
      const [start,from]=keys[index], [end,to]=keys[index+1];
      const span=end-start;
      for(let frame=start;frame<end;frame+=2){
        const t=(frame-start)/span, t2=t*t, t3=t2*t;
        smoothed.push([frame,(2*t3-3*t2+1)*from+(-2*t3+3*t2)*to+
          ((t3-2*t2+t)*tangent[index]+(t3-t2)*tangent[index+1])*span]);
      }
    }
    smoothed.push(keys.at(-1)!);
    set(tracks,node,property,smoothed);
  }
  function overlap(tracks:Tracks,front:Key[]) {
    if(!perchEdge||!perchEdgeBehind)return;
    set(tracks,perchEdge,18,front);
    set(tracks,perchEdgeBehind,18,front.map(([frame,value])=>[frame,1-value]));
  }
  const stage=get(397);
  const portraitScale=value(camera,'scaleX',2.54);
  const expandedWidth=original.get('0:397:16')?.keys.map(([,scale])=>scale)??[];
  const width=1.02/Math.max(1,value(stage,'scaleX',1),...expandedWidth);
  const worldStart=416-value(scene,'y');
  const endpointX=(center-(cat?11:25)-value(camera,'x'))/width;
  const poseValue=(tracks:Tracks,node:Element,property:number,frame:number,fallback:number)=>{
    const track=tracks.get(node.getAttribute('id')+':'+property);
    return track?sample(track.keys,frame,track.hold):fallback;
  };
  function holdPaw(tracks:Tracks,goal:Element,side:1|-1,start:number,end:number) {
    const track=tracks.get(goal.getAttribute('id')+':13');
    if(!track)return;
    const travel=(frame:number)=>poseValue(tracks,stage,13,frame,0);
    const scale=(frame:number)=>poseValue(tracks,stage,16,frame,value(stage,'scaleX',1));
    const anchor=travel(start)+side*scale(start)*sample(track.keys,start,false);
    const held:Key[]=Array.from({length:end-start+1},(_,index)=>{
      const frame=start+index;
      return [frame,(anchor-travel(frame))/(side*scale(frame))];
    });
    set(tracks,goal,13,[...track.keys.filter(([f])=>f<start),...held,...track.keys.filter(([f])=>f>end)]);
  }
  function landFromPerch(tracks:Tracks,release:number,peak:number,front:number,hind:number,end:number,keepApproach=false) {
    // The paws cross the near edge while the cat is above the cushion.
    overlap(tracks,[[0,1],[peak-2,1],[peak+2,0],[end,0]]);
    const body=get(667),tail=get(664), head=get(689);
    const compression:Key[]=[[0,0],[release,7],[peak,-3],[front,6],[front+5,14],[hind,6],[end,0]];
    function landing(valueNode:Element,property:number,keys:Key[]) {
      if(keepApproach){
        const approach=tracks.get(valueNode.getAttribute('id')+':'+property);
        const join=release-8;
        if(approach){
          keys=[...approach.keys.filter(([frame])=>frame<join),[join,sample(approach.keys,join,false)],
            ...keys.filter(([frame])=>frame>=release)];
        }
      }
      set(tracks,valueNode,property,keys);
    }
    for(const part of [body,tail]){
      landing(part,14,compression.map(([f,amount])=>[f,value(part,'y')+amount*(part===tail?.68:1)]));
    }
    landing(head,15,[[0,0],[release,.13],[peak,.20],[front,.18],[hind,.07],[end,0]]);
    landing(tail,15,[[0,0],[release,-.13],[peak,-.31],[front,.15],[hind,.12],[end,0]]);
    for(const part of Array.from(get(650).getElementsByTagName('*'))){
      const name=part.getAttribute('name')??'';
      if(part.tagName==='RootBone'&&(name.endsWith(' shoulder')||name.endsWith(' hip'))){
        const fore=name.endsWith(' shoulder');
        landing(part,91,compression.map(([f,v])=>[f,value(part,'y')+v*(fore?1:.64)]));
      }
      if(!name.endsWith('animated paw target'))continue;
      const fore=name.includes('foreleg');
      const at=value(part,'y');
      const reach=fore?-10:-16;
      landing(part,14,[[0,at],[release,at],[peak,at+reach],[front,at+(fore?0:-12)],[hind,at],[end,at]]);
      holdPaw(tracks,part,-1,fore?front:hind,hind+3);
    }
  }
  for(const [tracks,entering] of [[arriving,true],[leaving,false]] as const){
    const cameraKeys:Key[]=entering?[[0,0],[40,1],[156,1]]:[[0,1],[148,1],[176,0]];
    for(const property of [16,17])set(tracks,camera,property,cameraKeys.map(([frame,mix])=>[frame,portraitScale+mix*(width-portraitScale)]));
    set(tracks,camera,13,[[0,value(camera,'x')]]);
    set(tracks,camera,14,cameraKeys.map(([frame,mix])=>[frame,value(camera,'y')+mix*(worldStart-value(camera,'y'))]));
    const x:Key[]=entering?[[0,0],[48,0],[75,23],[96,endpointX*.66],[122,endpointX],[156,endpointX]]
      :cat?[[0,endpointX],[66,endpointX],[73,endpointX*.78],[82,endpointX*.45],[100,7],[115,3],[141,0],[176,0]]
        :[[0,endpointX],[67,endpointX],[89,endpointX*.58],[112,endpointX*.27],[141,0],[176,0]];
    const vertical=(contact-416)/width;
    const elevation:Key[]=entering?(cat?[[0,0],[78,0],[86,4],[99,-58],[107,vertical-16],[118,vertical],[156,vertical]]
      :[[0,0],[82,0],[104,-16],[126,vertical],[156,vertical]])
      :(cat?[[0,vertical],[66,vertical],[73,vertical+3],[82,vertical-13],[91,-45],[100,0],[176,0]]
        :[[0,vertical],[68,vertical],[86,-15],[104,0],[176,0]]);
    set(tracks,stage,13,x);
    set(tracks,stage,14,elevation);
    const settle=cat?12:34;
    const weight:Key[]=entering?[[0,0],[78,0],[89,.18],[100,0],[112,.13],[122,.46],[136,.88],[145,1],[156,1]]
      :[[0,1],[15,.78],[34,0],[176,0]];
    for(const [number,property,base,delta] of [
      [586,14,'y',settle],[608,15,'rotation',cat?-.12:.27],[583,14,'y',settle],[583,15,'rotation',cat?-.25:.06],
    ] as const){
      const part=get(number);
      set(tracks,part,property,weight.map(([f,w])=>[f,value(part,base)+w*delta]));
    }
    const compression:Key[]=cat?weight.map(([f,w])=>[f,1-w*.12])
      :entering?[[0,1],[108,1],[118,.92],[128,.81],[137,.70],[146,.74],[156,.73]]
        :[[0,.73],[16,.82],[30,1.035],[42,1],[176,1]];
    set(tracks,cushion,17,compression);
    if(entering)overlap(tracks,[[0,0],[cat?106:114,0],[cat?113:124,1],[156,1]]);
    else if(!cat)overlap(tracks,[[0,1],[73,1],[89,0],[176,0]]);
    const rig=Array.from(get(569).getElementsByTagName('*'));
    for(const root of rig.filter(part=>part.tagName==='RootBone')){
      const key=original.get(root.getAttribute('id')+':91');
      const track=tracks.get(root.getAttribute('id')+':91');
      if(!key||!track)continue;
      const frames=[...new Set([...track.keys.map(([f])=>f),...weight.map(([f])=>f)])].sort((a,b)=>a-b);
      set(tracks,root,91,frames.map(f=>[f,sample(track.keys,f,false)+settle*sample(weight,f,false)]));
    }
    for(const goal of rig.filter(part=>part.getAttribute('name')?.endsWith('animated paw target'))){
      const front=goal.getAttribute('name')?.includes('foreleg');
      const key=goal.getAttribute('id')+':14';
      const track=tracks.get(key);
      if(!track)continue;
      const lift:Key[]=entering?(cat?(front?[[0,0],[84,0],[102,-17],[118,0],[156,0]]
        :[[0,0],[91,0],[106,-15],[118,-10],[131,0],[156,0]]):[[0,0],[83,0],[100,front?-9:0],[122,0],[156,0]])
        :[[0,0],[176,0]];
      const frames=[...new Set([...track.keys.map(([f])=>f),...lift.map(([f])=>f)])].sort((a,b)=>a-b);
      set(tracks,goal,14,frames.map(f=>[f,sample(track.keys,f,false)+sample(lift,f,false)]));
      if(entering)holdPaw(tracks,goal,1,cat?(front?118:131):126,145);
    }
    // The shadow stays on the floor during a hop and fades at the perch.
    const shadow=get(398);
    set(tracks,shadow,14,elevation.map(([f,h])=>[f,cat?-h:0]));
    set(tracks,shadow,18,cat?elevation.map(([f,h])=>[f,Math.max(.14,1+h/110)]):[[0,1]]);
    if(cat&&!entering)landFromPerch(tracks,73,82,100,110,128);
  }

  const owner=get(825);
  const arrivalId=id(),leaveId=id();
  const idle=get(827);
  function transition(from:Element,to:string,match:string,duration=65) {
    const line=add(from,'StateTransition',{stateToId:to,duration,enableEarlyExit:'true'});
    const condition=add(line,'TransitionViewModelCondition',{opValue:'equal'});
    const source=add(add(condition,'TransitionPropertyViewModelComparator'),'BindablePropertyString');
    add(source,'DataBindContext',{sourcePathIds:'0:70001-0:70004',propertyKey:635});
    add(condition,'TransitionValueStringComparator',{value:match});
  }
  function timeline(name:string,duration:number,tracks:Tracks,stateId:string,x:number,y=390) {
    const timelineId=id();
    const animation=add(artboard,'LinearAnimation',{id:timelineId,name,duration,fps:60,loopValue:'oneShot'});
    const objects=new Map<string,Element>();
    for(const [key,track] of tracks){
      const split=key.lastIndexOf(':');
      const objectId=key.slice(0,split),propertyKey=key.slice(split+1);
      let object=objects.get(objectId);
      if(!object){
        object=add(animation,'KeyedObject',{objectId});
        objects.set(objectId,object);
      }
      const property=add(object,'KeyedProperty',{propertyKey});
      const constant=track.keys.every(([,value])=>value===track.keys[0][1]);
      for(const [index,[frame,value]] of (constant?[track.keys[0]]:track.keys).entries()){
        const step=track.hold||track.keys[index+1]?.[0]===frame+1;
        add(property,'KeyFrameDouble',{frame,value,interpolationType:step?'hold':'linear'});
      }
    }
    return add(owner,'AnimationState',{id:stateId,animationId:timelineId,reset:'true',x,y});
  }
  const arrive=timeline(label+' · approach and settle',furnishingFrames.arrive,arriving,arrivalId,570);
  const leave=timeline(label+' · return to owner',furnishingFrames.leave,leaving,leaveId,815);
  transition(idle,arrivalId,'furnishing-arrive');
  transition(arrive,leaveId,'furnishing-leave');
  transition(leave,'0:827','');

  for(const equipped of [false,true]){
    // Hold one side view through rest, stretch and recovery. Use just the
    // last turn to meet the same front pose that opens Welcome Home.
    const turnStart=equipped&&cat?186:170;
    const tracks=remap([[0,275],[turnStart,275],[turnStart+22,296],[wakeFrames,346]]);
    // An equipped perch has its own contact plane. A planted Walk target
    // sampled from the last stride would pull a waking paw through that seat.
    for(const constraint of all.filter(part=>part.getAttribute('name')==='Lock paw in room space')){
      set(tracks,constraint,172,[[0,0]],true);
    }
    const depth=equipped?(contact-416)/width:0;
    const offset=equipped?endpointX:0;
    for(const property of [16,17])set(tracks,camera,property,[[0,portraitScale]]);
    set(tracks,camera,13,[[0,value(camera,'x')]]);
    set(tracks,camera,14,[[0,value(camera,'y')]]);
    easePose(tracks,stage,13,equipped&&cat?[[0,offset],[130,offset],[140,offset*.82],[149,offset*.57],[161,offset*.25],[172,8],[185,0],[wakeFrames,0]]
      :[[0,offset],[117,offset],[129,offset*.90],[143,offset*.50],[158,offset*.13],[172,0],[wakeFrames,0]]);
    const elevation:Key[]=equipped&&cat?[[0,depth],[130,depth],[140,depth+3],[149,depth-13],[156,-29],[161,0],[wakeFrames,0]]
      :[[0,depth],[117,depth],[132,depth*.72],[147,depth*.17],[155,0],[wakeFrames,0]];
    set(tracks,stage,14,elevation);
    const shoulders:Key[]=cat?[[0,41],[16,39],[31,41],[49,36],[65,23],[80,20],[94,18],[104,9],[117,-7],[127,0],[wakeFrames,0]]
      :[[0,45],[16,43],[32,45],[48,41],[62,26],[79,20],[91,25],[104,23],[116,13],[132,0],[wakeFrames,0]];
    const hips:Key[]=cat?[[0,42],[20,40],[34,42],[55,39],[72,22],[90,0],[101,-11],[113,-12],[127,0],[wakeFrames,0]]
      :[[0,43],[17,42],[33,43],[54,36],[72,14],[87,-6],[101,-11],[114,-6],[128,0],[wakeFrames,0]];
    const body=get(667);
    const bodyFrames=[...new Set([...shoulders,...hips].map(([f])=>f))].sort((a,b)=>a-b);
    easePose(tracks,body,14,bodyFrames.map(f=>[f,value(body,'y')+(sample(shoulders,f,false)+sample(hips,f,false))/2]));
    easePose(tracks,body,15,bodyFrames.map(f=>[f,Math.atan2(sample(shoulders,f,false)-sample(hips,f,false),76)]));
    const head=get(689), tail=get(664), nearEar=get(717), eye=get(703);
    set(tracks,tail,14,hips.map(([f,v])=>[f,value(tail,'y')+v]));
    easePose(tracks,head,15,[[0,cat?.83:.63],[31,cat?.83:.63],[45,cat?.74:.53],[59,.25],
      [73,.07],[88,.19],[101,cat?.25:.30],[118,.10],[136,0],[wakeFrames,0]]);
    const headX=value(head,'x'),headY=value(head,'y');
    easePose(tracks,head,13,[[0,headX-10],[38,headX-10],[51,headX-5],[70,headX],[95,headX+5],[118,headX+2],[135,headX],[wakeFrames,headX]]);
    easePose(tracks,head,14,[[0,headY+(cat?17:13)],[17,headY+(cat?16:12)],[34,headY+(cat?17:13)],
      [51,headY+8],[71,headY-5],[88,headY-2],[105,headY+3],[135,headY],[wakeFrames,headY]]);
    for(const [index,group] of foldedLegs.entries()){
      const reveal=index===0?[49,54]:[59,65];
      const folded:Key[]=[[0,1],[reveal[0],1],[reveal[1],0],[wakeFrames,0]];
      set(tracks,group,18,folded);
      for(const leg of sleepPaws.filter((_,part)=>(part%4<2)===(index===0))){
        set(tracks,leg,18,folded.map(([f,w])=>[f,1-w]));
      }
    }
    const tailScale=value(tail,'scaleX');
    set(tracks,tail,16,[[0,cat?.62:.74],[46,cat?.62:.74],[80,.90],[112,1],[wakeFrames,1]]
      .map(([frame,length])=>[frame,tailScale*length]));
    easePose(tracks,tail,15,cat?[[0,.72],[44,.72],[69,.42],[87,.11],[107,-.21],[121,-.06],[135,0],[wakeFrames,0]]
      :[[0,.24],[51,.24],[82,.12],[101,-.12],[118,-.04],[134,0],[wakeFrames,0]]);
    easePose(tracks,nearEar,15,[[0,.09],[24,.09],[32,-.18],[39,-.07],[46,.07],[55,.03],[65,0],[92,.05],[121,0],[wakeFrames,0]]);
    const irisHeight=value(eye,'scaleY',1);
    set(tracks,eye,17,[[0,.055],[38,.055],[47,.27],[56,.73],[65,1],[77,.45],[86,.96],[97,1],[wakeFrames,1]]
      .map(([f,scale])=>[f,irisHeight*scale]));
    const rig=Array.from(sleepDirection.getElementsByTagName('*'));
    for(const root of rig.filter(part=>part.tagName==='RootBone')){
      const track=tracks.get(root.getAttribute('id')+':91');
      if(!track)continue;
      const bend=root.getAttribute('name')?.endsWith(' shoulder')?shoulders:hips;
      const blendFrames=[...new Set([...track.keys.map(([f])=>f),...bend.map(([f])=>f)])].sort((a,b)=>a-b);
      set(tracks,root,91,blendFrames.map(f=>[f,sample(track.keys,f,false)+sample(bend,f,false)]));
    }
    for(const goal of rig.filter(part=>part.getAttribute('name')?.endsWith('animated paw target'))){
      const track=tracks.get(goal.getAttribute('id')+':13');
      if(!track)continue;
      const fore=goal.getAttribute('name')?.includes('foreleg');
      const near=goal.getAttribute('name')?.startsWith('Near');
      const reach:Key[]=fore?[[0,-16],[48,-16],[62,2],[near?78:83,21],[111,21],[124,10],[137,0],[wakeFrames,0]]
        :[[0,15],[57,15],[73,9],[96,3],[114,0],[wakeFrames,0]];
      const blendFrames=[...new Set([...track.keys.map(([f])=>f),...reach.map(([f])=>f)])].sort((a,b)=>a-b);
      set(tracks,goal,13,blendFrames.map(f=>[f,sample(track.keys,f,false)+sample(reach,f,false)]));
      const pawY=value(goal,'y');
      const lift:Key[]=fore?[[0,0],[48,0],[58,-3],[near?69:73,-10],[near?78:83,0],[110,0],[120,-6],[137,0],[wakeFrames,0]]
        :[[0,0],[59,0],[71,-5],[81,0],[wakeFrames,0]];
      set(tracks,goal,14,lift.map(([f,h])=>[f,pawY+h]));
      if(fore)holdPaw(tracks,goal,-1,near?78:83,111);
      if(equipped&&!cat){
        const step=fore?(near?121:125):(near?137:142);
        const plant=step+(fore?16:14);
        const plantedThrough=fore?150:163;
        const key=tracks.get(goal.getAttribute('id')+':13')!;
        const base=sample(key.keys,step,false);
        set(tracks,goal,13,[...key.keys.filter(([frame])=>frame<step),[step,base],
          [step+6,base+13],[plant,value(goal,'x')+15],[plantedThrough,value(goal,'x')+15],[turnStart,value(goal,'x')],[wakeFrames,value(goal,'x')]]);
        const surface=(frame:number)=>depth-poseValue(tracks,stage,14,frame,depth);
        set(tracks,goal,14,[...lift.filter(([frame])=>frame<step).map(([f,h])=>[f,pawY+h] as const),
          [step,pawY+surface(step)],[step+7,pawY-12],[plant,pawY],
          [plantedThrough,pawY],[wakeFrames,pawY]]);
        holdPaw(tracks,goal,-1,plant,plantedThrough);
      }
    }
    const shadow=get(398);
    set(tracks,shadow,14,elevation.map(([f,h])=>[f,-h]));
    set(tracks,shadow,18,elevation.map(([f,h])=>[f,Math.max(.17,1+h/110)]));
    if(equipped&&cat)landFromPerch(tracks,140,149,161,171,184,true);
    if(equipped&&!cat)overlap(tracks,[[0,1],[122,1],[145,0],[wakeFrames,0]]);
    if(equipped)set(tracks,cushion,17,[[0,.78],[47,.78],[81,.89],[105,.84],[129,.95],[147,1.025],[157,1],[wakeFrames,1]]);
    const wakeId=id();
    const wake=timeline((cat?'Cat stretch and wake':'Dog stretch and wake')+' · '+(equipped?label:'rug'),
      wakeFrames,tracks,wakeId,equipped?820:575,570);
    transition(idle,wakeId,equipped?'wake-item':'wake-rug',0);
    transition(wake,'0:827','',80);
  }
  const zoom=width/portraitScale;
  return {zoom,pan:worldStart-welcomePivot.y-(value(camera,'y')-welcomePivot.y)*zoom};
}
