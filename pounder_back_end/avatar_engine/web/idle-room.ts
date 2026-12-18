import type { Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';

type Rig = {
  add: (parent:Element,tag:string,values?:Record<string,string|number>)=>Element;
  get: (index:number)=>Element;
  property: (name:string,kind:'Number',value:number)=>(part:Element,key:number)=>Element;
  pivot: (part:Element,name:string)=>Element;
  bounds: (part:Element,axis:'x'|'y')=>number[];
};

// These offsets sit inside the touch and welcome pivots. Neutral values
// give all transforms back to the original room and its keyed poses.
export function authorIdleRoom({add,get,property,pivot,bounds}:Rig, cat:boolean) {
  const bind=(name:string,rest=0)=>property(name,'Number',rest);
  const face=get(443);
  const shift=(part:Element,name:string)=>{
    const parent=part.parentNode as Element;
    const group=add(parent,'Node',{name});
    parent.insertBefore(group,part);
    group.appendChild(part);
    return group;
  };
  bind('idleCue');
  bind('idleTime');
  const look=shift(get(442),'Idle · neck travel');
  bind('idleHeadX')(look,13);
  bind('idleHeadY')(look,14);
  bind('idleTurn')(pivot(get(442),'Idle · head aim'),15);
  bind('idleTail')(pivot(get(409),'Idle · tail response'),15);
  const eyesX=bind('idleEyesX'),eyesY=bind('idleEyesY'),lid=bind('idleLids',1);
  const closedEyes=cat?bind('washClosed'):undefined;
  const openEyes=cat?bind('washOpen',1):undefined;
  for(const eye of [get(456),get(462)]){
    const iris=Array.from(eye.getElementsByTagName('Node')).find(n=>n.getAttribute('name')==='Petting · iris tracking');
    if(!iris)throw new Error('Idle requires the personalized iris groups.');
    const gaze=shift(iris,'Idle · gaze');
    eyesX(gaze,13);
    eyesY(gaze,14);
    const lids=pivot(eye,'Idle · eyelids');
    lid(lids,17);
    if(closedEyes&&openEyes){
      openEyes(lids,18);
      const parent=lids.parentNode as Element;
      const crease=add(parent,'Node',{name:'Grooming · relaxed eyelid',opacity:0,
        x:Number(lids.getAttribute('x')),y:Number(lids.getAttribute('y'))});
      parent.insertBefore(crease,lids);
      const outline=eye.getElementsByTagName('Stroke')[0];
      const line=outline?.getElementsByTagName('SolidColor')[0]?.getAttribute('colorValue')??'FF492F29';
      path(crease,'Closed lid',[[-10,-1],[-6,1.3],[0,2.1],[6,1.3],[10,-1]],null,line,2.1);
      closedEyes(crease,18);
    }
  }

  if(!cat){
    // Pointed ears already stand upright. Limit their rotation to a flick.
    for(const [index,name] of [[478,'Near'],[444,'Far']] as const){
      const ear=get(index);
      const [top,bottom]=bounds(ear,'y');
      const upright=Math.abs(top)>Math.abs(bottom);
      const lift=pivot(ear,'Idle · '+name+' ear lift');
      bind('idle'+name+(upright?'Tip':'Ear'))(lift,15);
      if(!upright){
        bind('idle'+name+'Fold',1)(lift,17);
        bind('idle'+name+'Length',Math.min(.82,38/Math.max(bottom,1)));
      }
    }
    return;
  }

  // Cat ear patches and their clipping shapes must follow the visible outline.
  for(const [side,name] of [['right','Near'],['left','Far']] as const){
    const parts=children(face).filter(p=>p.getAttribute('name')?.startsWith(side+' cat ear '));
    const outline=parts.find(p=>p.getAttribute('name')?.endsWith('outline'));
    if(!outline)continue;
    const [left,right]=bounds(outline,'x'),[,base]=bounds(outline,'y');
    const x=(left+right)/2;
    const group=add(face,'Node',{name:'Idle · '+side+' ear',x,y:base});
    face.insertBefore(group,parts[0]);
    const origin=add(group,'Node',{name:'Ear drawing origin',x:-x,y:-base});
    for(const part of parts)origin.appendChild(part);
    bind('idle'+name+'Ear')(group,15);
  }

  // Anchor the grooming pose at the personalized mouth. All offsets are in
  // face coordinates, so resizing the portrait also resizes the lick arc.
  const mouth=children(face).find(p=>p.getAttribute('name')==='Cat philtrum');
  const [left,right]=bounds(mouth??get(470),'x');
  const [top,bottom]=bounds(mouth??get(470),'y');
  const grooming=add(face,'Node',{name:'Cat · wash face',x:(left+right)/2,y:mouth?bottom:(top+bottom)/2,opacity:0});
  face.insertBefore(grooming,face.firstChild);
  bind('washVisible')(grooming,18);
  const tongue=add(grooming,'Node',{name:'Tongue · lick from lower lip',rotation:.42});
  bind('lickReach',.01)(tongue,17);
  bind('lickVisible')(tongue,18);
  const paw=add(grooming,'Node',{name:'Washing paw · wrist',x:-24,y:96});
  bind('washX',-24)(paw,13);
  bind('washY',96)(paw,14);
  bind('washRoll')(paw,15);
  const paint=(shape:Element,tag:string,fallback:string)=>
    shape.getElementsByTagName(tag)[0]?.getElementsByTagName('SolidColor')[0]?.getAttribute('colorValue')??fallback;
  const ink=paint(get(434),'Stroke','FF493934');
  const pawColor=paint(get(434),'Fill','FFEED8C1');
  const legColor=paint(get(432),'Fill',pawColor);

  type Point=readonly [number,number];
  function path(parent:Element,name:string,points:Point[],fill:string|null,color:string,width:number){
    const shape=add(parent,'Shape',{name});
    const drawing=add(shape,'PointsPath',{isClosed:String(!!fill)});
    for(const [index,[x,y]] of points.entries()){
      const prev=points[index-1]??(fill?points.at(-1)!:points[index]);
      const next=points[index+1]??(fill?points[0]:points[index]);
      const angle=Math.atan2(next[1]-prev[1],next[0]-prev[0]);
      add(drawing,'CubicDetachedVertex',{x,y,inRotation:angle+Math.PI,outRotation:angle,
        inDistance:.31*Math.hypot(x-prev[0],y-prev[1]),outDistance:.31*Math.hypot(x-next[0],y-next[1])});
    }
    if(fill)add(add(shape,'Fill'),'SolidColor',{colorValue:fill});
    add(add(shape,'Stroke',{thickness:width,cap:'round',join:'round'}),'SolidColor',{colorValue:color});
  }
  path(tongue,'Tongue crease',[[0,1],[.3,5],[-.3,8]],null,'FFB75F6E',.85);
  path(tongue,'Curved pink tongue',[[-4,0],[4,0],[4,7],[2,12],[-2,12],[-4,8]],'FFEA949F',ink,1);
  path(paw,'Inner toe',[[-5,-10],[-4,-7],[-4,-4]],null,ink,1.1);
  path(paw,'Outer toe',[[2,-11],[3,-8],[3,-5]],null,ink,1.1);
  path(paw,'Rounded paw and toes',[[-11,1],[-10,-7],[-6,-11],[-3,-10],[0,-12],[4,-11],[8,-9],
    [10,-3],[9,5],[5,9],[-4,9],[-9,6]],pawColor,ink,1.65);
  path(paw,'Bent forearm',[[-10,3],[8,4],[7,21],[4,38],[7,58],[1,76],[-13,75],
    [-18,58],[-16,33],[-12,16]],legColor,ink,1.7);
  bind('restingLeg',1)(shift(get(432),'Idle · lower resting foreleg'),18);
  bind('restingFoot',1)(shift(get(433),'Idle · lower resting paw'),18);
}
