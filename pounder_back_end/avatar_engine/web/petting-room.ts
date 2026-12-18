import type { Document, Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';
import type { RoomSpecies } from './species-room';
import { welcomePivot, welcomeSeconds } from './welcome-timing';
import { authorIdleRoom } from './idle-room';

type Attrs = Record<string, string|number>;
type Motion = { part:Element; key:number; values:number[] };

export function authorPettingRoom(document:Document,species:RoomSpecies) {
  const all=Array.from(document.getElementsByTagName('*'));
  const ids=new Map(all.filter(node=>node.hasAttribute('id')).map(node=>[node.getAttribute('id'),node]));
  let nextId=Math.max(...Array.from(ids.keys(),id=>Number(id?.match(/^0:(\d+)$/)?.[1]??0)))+1;
  const id=()=>`0:${nextId++}`;
  const get=(number:number)=>{
    const node=ids.get(`0:${number}`);
    if(!node)throw new Error(`Missing petting component ${number}.`);
    return node;
  };
  const add=(parent:Element,tag:string,attributes:Attrs={})=>{
    const node=document.createElement(tag);
    for(const [name,value] of Object.entries(attributes))node.setAttribute(name,String(value));
    parent.appendChild(node);
    return node;
  };
  const model=get(70001), view=ids.get(model.getAttribute('defaultInstanceId'))!;
  const modelId=model.getAttribute('id')!;
  function property(name:string,kind:'Number'|'String',value:string|number) {
    const key=id();
    add(model,`ViewModelProperty${kind}`,{id:key,name});
    add(view,`ViewModelInstance${kind}`,{viewModelPropertyId:key,propertyValue:value});
    return (target:Element,propertyKey:number)=>add(target,'DataBindContext',{sourcePathIds:`${modelId}-${key}`,propertyKey});
  }
  const field=(node:Element,name:string,fallback=0)=>Number(node.getAttribute(name)??fallback);
  const artboard=all.find(node=>node.tagName==='Artboard'&&node.getAttribute('name')==='Pets Room')!;
  const machine=get(819), layer=get(825);
  const cat=species==='cat';

  // The gesture ellipse is authored in the personalized front drawing's coordinates.
  // Use the same world-space projection for native pointer events and the phone overlay.
  const face=get(443);
  const bounds=(shape:Element,axis:'x'|'y')=>{
    const positions=Array.from(shape.getElementsByTagName('*')).filter(node=>node.tagName.endsWith('Vertex'))
      .map(node=>field(node,axis));
    return [Math.min(...positions),Math.max(...positions)];
  };
  const crown=get(449),torso=get(423);
  const [minX,maxX]=bounds(crown,'x'),[top,bottom]=bounds(crown,'y');
  const [left,right]=bounds(torso,'x'),[neck,floor]=bounds(torso,'y');
  const width=maxX-minX,height=bottom-top;
  const zones=[
    {parent:face,name:'Forehead touch area',x:(minX+maxX)/2,y:top+.29*height,rx:width*.35,ry:height*.29},
    {parent:face,name:'Face touch area',x:(minX+maxX)/2,y:top+.60*height,rx:width*.47,ry:height*.40},
    {parent:torso.parentNode as Element,name:'Chest touch area',x:(left+right)/2,y:neck+.39*(floor-neck),
      rx:(right-left)*.43,ry:(floor-neck)*.43},
  ];
  function project(parent:Element,x:number,y:number) {
    for(let node=parent;node!==artboard;node=node.parentNode as Element) {
      x=field(node,'x')+x*field(node,'scaleX',1);
      y=field(node,'y')+y*field(node,'scaleY',1);
    }
    return [x,y];
  }
  const geometry=zones.map(({parent,name,x,y,rx,ry})=>{
    const zone=add(parent,'Shape',{name,x,y,opacity:0});
    add(zone,'Ellipse',{width:2*rx,height:2*ry});
    add(add(zone,'Fill'),'SolidColor',{colorValue:'FF0194AE'});
    const [cx,cy]=project(parent,x,y),[edgeX,edgeY]=project(parent,x+rx,y+ry);
    return {x:cx,y:cy,rx:Math.abs(edgeX-cx),ry:Math.abs(edgeY-cy),head:parent===face};
  });
  const [scaleX,scaleY]=project(face,1,1).map((unit,i)=>unit-project(face,0,0)[i]);

  const bindPose=property('petPose','Number',0);
  const bindLevel=property('bondLabel','String','Bond · Getting to know you');
  const bindDetail=property('bondDetail','String','0 / 20 Bond · More relaxed petting');
  const bindProgress=property('bondBar','Number',0);
  const bindGreeting=property('bondGreetingY','Number',1000);
  const bindWelcome=property('welcomeStage','Number',0);
  const bindWelcomeZoom=property('welcomeZoom','Number',1);
  const bindWelcomeY=property('welcomeCameraY','Number',welcomePivot.y);
  property('welcomeVisit','Number',0);
  property('petPointer','String','');
  property('pettingActive','Number',0);
  property('bondPoints','Number',0);
  property('bondSession','String','');
  property('bondAward','String','');

  function pivot(part:Element,name:string) {
    const parent=part.parentNode as Element,x=field(part,'x'),y=field(part,'y');
    const offset=add(parent,'Node',{id:id(),name,x,y});
    parent.insertBefore(offset,part);
    add(offset,'Node',{name:'Rig origin',x:-x,y:-y}).appendChild(part);
    return offset;
  }
  const head=pivot(get(442),'Petting · head lean');
  const headParent=head.parentNode as Element;
  const follow=add(headParent,'Node',{name:'Petting · follow touch point'});
  headParent.insertBefore(follow,head);
  follow.appendChild(head);
  property('petLeanX','Number',0)(follow,13);
  property('petLeanY','Number',0)(follow,14);
  property('petTilt','Number',0)(head,15);
  const tail=pivot(get(409),cat?'Petting · tail tip curl':'Petting · tail wag');
  const nearEar=pivot(get(478),'Petting · near ear follow-through');
  const farEar=pivot(get(444),'Petting · far ear follow-through');
  const bindGaze=property('petGazeX','Number',0);
  const welcomeEyes:Element[]=[];
  const lids=[456,462].map(number=>{
    const eye=get(number), parts=children(eye);
    const ink=parts.findIndex(part=>part.getAttribute('name')==='Eye ink');
    if(ink<1)throw new Error('Missing eye outline after the iris artwork.');
    const outline=parts[ink];
    const target=add(eye,'Node',{name:'Petting · iris tracking',id:id()});
    eye.insertBefore(target,parts[0]);
    for(const part of parts.slice(0,ink))target.appendChild(part);
    add(target,'ClippingShape',{name:'Petting · lid opening',sourceId:outline.getAttribute('id')!});
    bindGaze(target,13);
    const gaze=pivot(target,'Welcome Home · eye contact');
    welcomeEyes.push(gaze);
    return outline;
  });
  const poseFrames=cat?[0,30,54,68,85,112,145,168]:[0,25,43,60,73,98,129,150];
  function clip(name:string,duration:number,frames:number[],motions:Motion[],loop=false) {
    const clipId=id();
    const animation=add(artboard,'LinearAnimation',{id:clipId,name,duration,loopValue:loop?'loop':'oneShot',fps:60});
    const keyed=new Map<Element,Element>();
    for(const {part,key,values} of motions) {
      let object=keyed.get(part);
      if(!object) {
        object=add(animation,'KeyedObject',{objectId:part.getAttribute('id')!});
        keyed.set(part,object);
      }
      const property=add(object,'KeyedProperty',{propertyKey:key});
      const constant=values.every(value=>value===values[0]);
      for(const [index,frame] of (constant?[frames[0]]:frames).entries()){
        const moving=index+1<frames.length&&values[index]!==values[index+1];
        const keyframe=add(property,'KeyFrameDouble',
          {frame,value:values[index],interpolationType:moving?'cubic':'linear'});
        if(moving)add(keyframe,'CubicEaseInterpolator',{x1:.34,y1:0,x2:.55,y2:1});
      }
    }
    return clipId;
  }
  const pose=(strength:number)=>clip(strength===0?'Petting · neutral':cat?'Cat cheek rub':'Dog head stroke',
    poseFrames.at(-1)!,poseFrames,[
      {part:nearEar,key:15,values:(cat?[.025,.07,.10,.085,.065,.045,.02,.025]:[.02,.06,.12,.14,.085,.055,.02,.02]).map(n=>n*strength)},
      {part:farEar,key:15,values:(cat?[-.025,-.03,-.052,-.07,-.083,-.05,-.024,-.025]:[-.02,-.035,-.065,-.105,-.12,-.07,-.03,-.02]).map(n=>n*strength)},
      {part:tail,key:15,values:(cat?[.04,.07,.13,.19,.20,.13,.065,.04]:[.02,-.12,.18,-.14,.16,-.115,.07,.02]).map(n=>n*strength)},
      ...lids.map(part=>({part,key:17,values:(cat?[.97,.92,.78,.37,.33,.86,.97,.97]:[.99,.97,.94,.88,.67,.95,.99,.99])
        .map(n=>1+(n-1)*strength)})),
    ],true);
  const react=add(machine,'StateMachineLayer',{id:id(),name:'Touch · petting reactions'});
  add(react,'AnyState',{x:-180,y:-120});
  add(react,'ExitState',{x:300,y:-120});
  const blendId=id();
  add(add(react,'EntryState',{x:-180,y:0}),'StateTransition',{stateToId:blendId});
  const blend=add(react,'BlendState1DViewModel',{id:blendId,x:100,y:0});
  bindPose(add(blend,'BindablePropertyNumber'),636);
  for(const strength of [0,1])add(blend,'BlendAnimation1D',{animationId:pose(strength),value:strength});

  // Add offsets around the existing rig so care, idle, and personalized artwork
  // keep their original keys. The welcome layer only animates these offsets.
  const camera=get(10069), cameraParent=camera.parentNode as Element;
  const welcomeCamera=add(cameraParent,'Node',{name:'Welcome Home · portrait framing',id:id(),...welcomePivot});
  cameraParent.insertBefore(welcomeCamera,camera);
  add(welcomeCamera,'Node',{name:'Portrait origin',x:-welcomePivot.x,y:-welcomePivot.y}).appendChild(camera);
  bindWelcomeZoom(welcomeCamera,16);
  bindWelcomeZoom(welcomeCamera,17);
  bindWelcomeY(welcomeCamera,14);

  const welcomeHead=pivot(get(442),'Welcome Home · head and cheek');
  const welcomeChest=pivot(get(422),'Welcome Home · chest weight shift');
  const welcomeTail=pivot(get(409),'Welcome Home · tail follow-through');
  const welcomeNearEar=pivot(get(478),'Welcome Home · near ear');
  const welcomeFarEar=pivot(get(444),'Welcome Home · far ear');
  const welcomeLids=[456,462].map(number=>pivot(get(number),'Welcome Home · blink'));
  const steppingPaw=pivot(get(433),'Welcome Home · stepping paw');
  const stepShadow=pivot(get(403),'Welcome Home · stepping paw contact');
  const frontLegs=[432,437].flatMap((number,index)=>{
    const vertices=Array.from(get(number).getElementsByTagName('*')).filter(node=>node.tagName.endsWith('Vertex'));
    const top=Math.min(...vertices.map(node=>field(node,'y')));
    const bottom=Math.max(...vertices.map(node=>field(node,'y')));
    return vertices.map(part=>{
      if(!part.hasAttribute('id'))part.setAttribute('id',id());
      return {part,step:index===0,weight:Math.pow((field(part,'y')-top)/Math.max(1,bottom-top),1.45)};
    });
  });
  // Shape the cat's actual tip, including its marking, with distance from the
  // attachment point. This keeps the tip joined to the tail as it curls.
  const tailVertices=cat?[410,411].flatMap(number=>
    Array.from(get(number).getElementsByTagName('*')).filter(node=>node.tagName.endsWith('Vertex')),
  ):[];
  const tipRange=Math.max(1,...tailVertices.map(part=>field(part,'x')));
  const tip=tailVertices.map(part=>{
    if(!part.hasAttribute('id'))part.setAttribute('id',id());
    return {part,weight:Math.pow(Math.max(0,field(part,'x')/tipRange),2.4)};
  });
  // The shifts begin at the eyes, pass through the head and shoulders, and
  // resolve back to the same front drawing at the last key.
  const greetingPoses=[
    {head:cat?[0,0,-.025,-.06,-.063,-.063,-.045,-.018,0,0]:[0,0,.025,.06,.052,.048,.04,.015,0,0],
      blink:cat?[1,1,1,.75,.29,.24,.64,.94,1,1]:[1,1,1,1,1,1,.49,1,1,1],
      tail:cat?[0,.018,.06,.13,.18,.20,.15,.06,.02,0]:[0,0,-.10,.18,-.15,.13,-.10,.045,-.012,0]},
    {head:cat?[0,0,-.045,-.075,-.085,-.10,-.08,-.035,0,0]:[0,0,.035,.085,.095,.08,.056,.018,0,0],
      blink:cat?[1,1,1,.77,.22,.14,.56,.90,1,1]:[1,1,1,1,1,1,.31,1,1,1],
      tail:cat?[0,.024,.11,.24,.31,.34,.28,.14,.04,0]:[0,-.035,.23,-.32,.30,-.26,.22,-.15,.055,0]},
    {head:cat?[0,0,-.038,-.075,-.118,-.135,-.115,-.045,-.01,0]:[0,0,.035,.09,.118,.097,.06,.035,.01,0],
      blink:cat?[1,1,1,.85,.33,.10,.15,.56,.91,1]:[1,1,1,1,1,.83,.30,.99,1,1],
      tail:cat?[0,.03,.15,.29,.42,.47,.40,.23,.075,0]:[0,-.07,.22,-.39,.42,-.39,.32,-.21,.11,0]},
  ];
  function welcomeMotions(index:number):Motion[] {
    const {head,blink,tail}=greetingPoses[index];
    const strong=index===2;
    const chest=[0,0,0,-.35,.8,1,.83,.38,0,0].map((value,frame)=>
      value*(index+1)*(cat?-.75:1)+(cat||frame===9?0:(tail[frame-1]??0)*2.1));
    const reachX=strong?[0,0,0,0,-1,-5,-6,-6,-2.5,0]:Array(10).fill(0) as number[];
    const reachY=strong?[0,0,0,0,-3,-6,-.4,0,-2,0]:Array(10).fill(0) as number[];
    return [
      {part:welcomeHead,key:15,values:head.map(value=>value+field(welcomeHead,'rotation'))},
      {part:welcomeHead,key:13,values:(cat&&strong?[0,0,-.5,-2,-5,-9,-8,-3,0,0]:[0,0,0,.3,.8,.65,.48,.25,0,0])
        .map(value=>field(welcomeHead,'x')+value)},
      {part:welcomeHead,key:14,values:[0,0,-.9,-2.4,-2.5,-1.7,-.7,-.3,0,0]
        .map(value=>field(welcomeHead,'y')+value*(1+index*.32))},
      {part:welcomeChest,key:13,values:chest.map(value=>field(welcomeChest,'x')+value)},
      {part:welcomeNearEar,key:15,values:[0,-.055,-.12,-.12,-.085,-.06,-.08,-.034,.01,0].map(value=>value*(1+index*.24))},
      {part:welcomeFarEar,key:15,values:[0,0,.055,.11,.10,.07,.05,.03,.013,0].map(value=>value*(1+index*.19))},
      {part:welcomeTail,key:15,values:cat?tail.map(value=>-value):tail},
      ...welcomeEyes.map(part=>({part,key:13,values:[0,-.55,-1.25,-1.1,-.50,.18,.27,.13,0,0]
        .map(value=>field(part,'x')+value*(cat?1:.7))})),
      ...welcomeLids.map(part=>({part,key:17,values:blink})),
      {part:steppingPaw,key:13,values:reachX.map(value=>field(steppingPaw,'x')+value)},
      {part:steppingPaw,key:14,values:reachY.map(value=>field(steppingPaw,'y')+value)},
      {part:stepShadow,key:13,values:reachX.map(value=>field(stepShadow,'x')+value)},
      {part:stepShadow,key:18,values:reachY.map(value=>1+value/10)},
      ...frontLegs.flatMap(({part,step,weight})=>[
        {part,key:24,values:reachX.map((value,index)=>field(part,'x')+weight*((step?value:0)-chest[index]))},
        ...(step?[{part,key:25,values:reachY.map(value=>field(part,'y')+weight*value)}]:[]),
      ]),
      ...tip.flatMap(({part,weight})=>[
        {part,key:24,values:tail.map(value=>field(part,'x')-value*8*weight)},
        {part,key:25,values:tail.map(value=>field(part,'y')-value*14*weight)},
      ]),
    ];
  }
  const welcome=add(machine,'StateMachineLayer',{id:id(),name:'Welcome Home · room entry'});
  add(welcome,'AnyState',{x:-200,y:-120});
  add(welcome,'ExitState',{x:650,y:-120});
  const welcomeIdle=id();
  add(add(welcome,'EntryState',{x:-200,y:0}),'StateTransition',{stateToId:welcomeIdle});
  const neutral=clip('Welcome Home · neutral offsets',1,[0,1],welcomeMotions(0).map(({part,key,values})=>
    ({part,key,values:[values[0],values[0]]})),true);
  const idle=add(welcome,'AnimationState',{id:welcomeIdle,animationId:neutral,x:0,y:0});
  function welcomeTransition(from:Element,target:string,stage:number,duration:number) {
    const transition=add(from,'StateTransition',{stateToId:target,duration,enableEarlyExit:'true'});
    const condition=add(transition,'TransitionViewModelCondition',{opValue:'equal'});
    const comparator=add(condition,'TransitionPropertyViewModelComparator');
    bindWelcome(add(comparator,'BindablePropertyNumber'),636);
    add(condition,'TransitionValueNumberComparator',{value:stage});
  }
  const names=cat?['Notice and blink','Tail-up hello','Approach and cheek rub']
    :['Notice and wag','Happy wag','Excited welcome'];
  for(const [index,seconds] of welcomeSeconds.entries()){
    const frames=index===2?[0,14,30,45,61,82,101,124,148,171]
      :index===1?[0,10,25,39,51,65,81,100,119,129]:[0,8,18,31,41,50,61,75,91,99];
    const animationId=clip('Welcome Home · '+names[index],Math.round(seconds*60),frames,welcomeMotions(index));
    const greeting=add(welcome,'AnimationState',{id:id(),animationId,reset:'true',x:255,y:(index-1)*110});
    welcomeTransition(idle,greeting.getAttribute('id')!,index+1,50);
    welcomeTransition(greeting,welcomeIdle,0,140);
  }

  const greetFrames=[0,19,39,58,76,103,125,138];
  const greet=clip(cat?'Bond greeting · chirp and slow blink':'Bond greeting · happy head tilt',138,greetFrames,[
    {part:get(442),key:15,values:cat?[0,-.02,-.08,-.10,-.072,-.025,0,0]:[0,.035,.11,.13,.09,.045,0,0]},
    {part:get(409),key:15,values:cat?[0,.03,.12,.21,.19,.095,.02,0]:[0,-.08,.16,-.16,.16,-.11,.05,0]},
    ...[456,462].map(number=>({part:get(number),key:17,values:cat?[1,.97,.82,.31,.27,.89,1,1]:[1,1,.95,.93,.66,.98,1,1]})),
  ]);
  const greetId=id();
  const transition=add(get(827),'StateTransition',{stateToId:greetId});
  const condition=add(transition,'TransitionViewModelCondition');
  const comparator=add(condition,'TransitionPropertyViewModelComparator');
  add(add(comparator,'BindablePropertyString'),'DataBindContext',{sourcePathIds:`${modelId}-0:70004`,propertyKey:635});
  add(condition,'TransitionValueStringComparator',{value:'bond-greet'});
  const greeting=add(layer,'AnimationState',{id:greetId,animationId:greet,reset:'true',x:680,y:240});
  add(greeting,'StateTransition',{stateToId:'0:827',enableExitTime:'true',exitTimeIsPercetange:'true',exitTime:100});

  const drawer=get(70039);
  const content=add(drawer,'Node',{name:'Bond milestone card'});
  drawer.insertBefore(content,get(70081));
  function label(parent:Element,name:string,copy:string,x:number,y:number,size:number) {
    const node=add(parent,'Text',{name,x,y});
    const paintId=id();
    const style=add(node,'TextStylePaint',{id:paintId,fontAssetId:'0:1',fontSize:size});
    add(add(style,'Fill'),'SolidColor',{colorValue:'FF49326B'});
    return add(node,'TextValueRun',{styleId:paintId,text:copy});
  }
  function rect(parent:Element,name:string,x:number,y:number,width:number,height:number,fill:string,origin=.5,corner=5) {
    const node=add(parent,'Shape',{name,x,y});
    const geometry=add(node,'Rectangle',{width,height,cornerRadiusTL:corner,originX:origin});
    add(add(node,'Fill'),'SolidColor',{colorValue:fill});
    return {node,geometry};
  }
  bindLevel(label(content,'Bond level','Bond · Getting to know you',41,782,14),268);
  bindDetail(label(content,'Bond progress and unlock','0 / 20 Bond · More relaxed petting',41,803,12),268);
  const replay=add(content,'Node',{name:'Unlocked Bond greeting',y:1000});
  bindGreeting(replay,14);
  label(replay,'Replay greeting label','Replay',294,794,13);
  const button=rect(replay,'Replay Bond greeting',316,802,88,44,'FFE8E0F3').node;
  const replayId=id();
  button.setAttribute('id',replayId);
  add(button,'SemanticData',{role:'button',label:'Replay Bond greeting'});
  bindProgress(rect(content,'Completed Bond progress',41,831,0,6,'FF0194AE',0).geometry,20);
  rect(content,'Bond progress track',41,831,308,6,'FFD8D0E6',0);
  rect(content,'Bond card surface',195,804,342,78,'FFF1ECF8',.5,14);
  const listen=add(machine,'StateMachineListener',{name:'Replay Bond greeting',targetId:replayId});
  add(listen,'ListenerInputType',{listenerTypeValue:'click'});
  add(add(listen,'ListenerInputTypeSemantic',{listenerTypeValue:'semanticAction'}),'SemanticInput',{actionType:'tap'});
  const bindable=add(add(listen,'ListenerViewModelChange'),'BindablePropertyString',{propertyValue:'bond-greet'});
  add(bindable,'DataBindContext',{sourcePathIds:`${modelId}-0:70003`,propertyKey:635,direction:'true'});

  const listeners=children(machine).filter(node=>node.tagName==='StateMachineListener');
  const tap=listeners.find(node=>node.getAttribute('targetId')==='0:70187');
  if(tap){
    tap.setAttribute('name','Activate the pet avatar');
    const pointer=children(tap).find(node=>node.tagName==='ListenerInputType');
    if(pointer)tap.removeChild(pointer);
    tap.getElementsByTagName('BindablePropertyString')[0]?.setAttribute('propertyValue','pet-center');
    get(70187).getElementsByTagName('SemanticData')[0]?.setAttribute('label','Pet avatar');
  }
  const hint=listeners.find(node=>node.getAttribute('targetId')==='0:70182');
  if(hint)machine.removeChild(hint);
  const hintZone=get(70182), hintArt=get(70181);
  hintZone.parentNode?.removeChild(hintZone);
  hintArt.parentNode?.removeChild(hintArt);
  authorIdleRoom({add,get,property,pivot,bounds},cat);
  return {zones:geometry,scaleX,scaleY,screenPivotY:project(cameraParent,0,welcomePivot.y)[1]};
}
