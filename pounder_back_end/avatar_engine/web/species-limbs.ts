import type { Element } from '@xmldom/xmldom';
import { elementChildren as children } from '../src/rig-surface';

type Matrix = readonly [number, number, number, number, number, number];

export const numberAttr=(node:Element,name:string,fallback=0)=>Number(node.getAttribute(name)??fallback);
export function limbParts(direction:Element) {
  const parts=children(direction);
  return ['Near foreleg','Near hind leg','Far foreleg','Far hind leg'].map(name=>{
    const index=parts.findIndex(node=>node.getAttribute('name')===name);
    if(index<1)throw new Error(`Missing profile rig part: ${name}.`);
    return {name,limb:parts[index],paw:parts[index-1],fore:name.includes('fore'),far:name.startsWith('Far')};
  });
}

function multiply(a:Matrix,b:Matrix):Matrix {
  return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],
    a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
}

function localTransform(node:Element):Matrix {
  const rotation=numberAttr(node,'rotation');
  const cosine=Math.cos(rotation), sine=Math.sin(rotation);
  const x=numberAttr(node,'scaleX',1), y=numberAttr(node,'scaleY',1);
  return [cosine*x,sine*x,-sine*y,cosine*y,numberAttr(node,'x'),numberAttr(node,'y')];
}

function artboardTransform(node:Element):Matrix {
  const parent=node.parentNode;
  if(node.tagName==='Artboard'||parent?.nodeType!==1)return [1,0,0,1,0,0];
  return multiply(artboardTransform(parent as Element),localTransform(node));
}

function bindMatrix([xx,xy,yx,yy,tx,ty]:Matrix) {
  return {xx,xy,yx,yy,tx,ty};
}

type MakeElement = (parent:Element,tag:string,attrs?:Record<string,string|number>)=>Element;

// Skin the coat, ink and marking paths in the same local coordinates. The
// owning joint carries the gross pitch. The chain bends the silhouette inside it.
export function skinAxis(owner:Element,paths:Element[],bones:Element[],centers:number[],tail:boolean,make:MakeElement){
  const basis=artboardTransform(owner);
  let bind=basis;
  const tendons=bones.map((bone,i)=>{
    const parent=i===0?localTransform(bone):[Math.cos(numberAttr(bone,'rotation')),Math.sin(numberAttr(bone,'rotation')),
      -Math.sin(numberAttr(bone,'rotation')),Math.cos(numberAttr(bone,'rotation')),numberAttr(bones[i-1],'length'),0] as const;
    bind=multiply(bind,parent);
    return {boneId:bone.getAttribute('id')!,...bindMatrix(bind)};
  });
  function weight(x:number,y:number){
    const s=tail?Math.hypot(x,y):x;
    const i=s<centers[1]?0:1;
    const t=Math.min(1,Math.max(0,(s-centers[i])/(centers[i+1]-centers[i])));
    const n=Math.round(255*t*t*(3-2*t));
    if(n===0||n===255)return {values:255,indices:i+(n===0?1:2)};
    return {values:255-n+(n<<8),indices:i+1+((i+2)<<8)};
  }
  for(const path of paths){
    const vertices=children(path).filter(n=>n.tagName.endsWith('Vertex'));
    if(!vertices.length||children(path).some(n=>n.tagName==='Skin'))continue;
    const skin=make(path,'Skin',{name:tail?'Tail taper':'Spine flex',...bindMatrix(artboardTransform(path))});
    for(const tendon of tendons)make(skin,'Tendon',tendon);
    for(const v of vertices){
      const x=numberAttr(v,'x'),y=numberAttr(v,'y'),w=weight(x,y);
      if(!v.tagName.startsWith('Cubic')){make(v,'Weight',w);continue;}
      const handle=(key:string)=>{
        const a=numberAttr(v,key+'Rotation'),d=numberAttr(v,key+'Distance');
        return weight(x+Math.cos(a)*d,y+Math.sin(a)*d);
      };
      const a=handle('in'),b=handle('out');
      make(v,'CubicWeight',{...w,inValues:a.values,inIndices:a.indices,outValues:b.values,outIndices:b.indices});
    }
  }
}

export function skinLeg(limb:Element,direction:Element,upperId:string,lowerId:string,upperLength:number,
  make:MakeElement) {
  const hip=numberAttr(limb,'x'), shoulder=numberAttr(limb,'y');
  const world=artboardTransform(direction);
  const upper=multiply(world,[0,1,-1,0,hip,shoulder]);
  const lower=multiply(world,[0,1,-1,0,hip,shoulder+upperLength]);
  for(const points of Array.from(limb.getElementsByTagName('PointsPath'))){
    const geometry=children(points).filter(node=>node.tagName.endsWith('Vertex'));
    if(!geometry.length)continue;
    const skin=make(points,'Skin',{name:'Elbow or knee deformation',...bindMatrix(artboardTransform(points))});
    make(skin,'Tendon',{name:'Upper segment',boneId:upperId,...bindMatrix(upper)});
    make(skin,'Tendon',{name:'Lower segment',boneId:lowerId,...bindMatrix(lower)});
    function weightAt(y:number) {
      const mix=Math.min(1,Math.max(0,(y-upperLength+11)/22));
      const lowerWeight=Math.round(mix*mix*(3-2*mix)*255);
      const values=(255-lowerWeight)+(lowerWeight<<8);
      const indices=lowerWeight===0?1:lowerWeight===255?2:513;
      return {values:lowerWeight===255?255:values,indices};
    }
    for(const vertex of geometry){
      const y=numberAttr(vertex,'y');
      const center=weightAt(y);
      if(vertex.tagName==='CubicDetachedVertex'){
        // Each Bézier handle blends at its own height so the contour follows the hinge smoothly.
        const handle=(direction:'in'|'out')=>weightAt(y+
          Math.sin(numberAttr(vertex,direction+'Rotation'))*numberAttr(vertex,direction+'Distance'));
        const incoming=handle('in'),outgoing=handle('out');
        make(vertex,'CubicWeight',{...center,inValues:incoming.values,inIndices:incoming.indices,
          outValues:outgoing.values,outIndices:outgoing.indices});
      }else if(vertex.tagName.startsWith('Cubic')){
        make(vertex,'CubicWeight',{...center,inValues:center.values,inIndices:center.indices,
          outValues:center.values,outIndices:center.indices});
      }else make(vertex,'Weight',center);
    }
  }
}
