import {RIG_PROFILES,type RigProfile} from './rig-settings';
/** Deterministic vector artwork shared by the web editor and native Rive builder.
 * Appearance may come from validated photo analysis or optional manual edits.
 * This rendering module makes no model calls.
 */
export type Patch={region:'torso'|'head';color:string;x:number;y:number;size:number};
export type Appearance={version:1;rigSize?:number;rigProfile?:RigProfile;pace?:number;bounce?:number;posture?:number;greeting?:boolean;touchResponse?:'rollover'|'affection';coat:string;face:string;ears:string;muzzle:string;eyes:string;marking:string;fur:number;headSize:number;bodyLength:number;muzzleLength:number;earStyle:'drop'|'pointed';tailStyle:'curled'|'straight';chest:boolean;socks:boolean;blaze:boolean;patches:Patch[]};
export const DEFAULT_APPEARANCE:Appearance={version:1,coat:'#d0a56b',face:'#d0a56b',ears:'#91643e',muzzle:'#f3e6cb',eyes:'#293d33',marking:'#f3e6cb',fur:.15,headSize:1,bodyLength:1,muzzleLength:1,earStyle:'drop',tailStyle:'straight',chest:true,socks:true,blaze:false,patches:[]};
export const OTTY_APPEARANCE:Appearance={...DEFAULT_APPEARANCE,coat:'#f1ecdf',face:'#c6aa83',ears:'#655348',muzzle:'#cdb18d',eyes:'#302c28',marking:'#faf7ee',fur:.8,headSize:1.08,bodyLength:.94,muzzleLength:.82,tailStyle:'curled',chest:false,socks:false};
export const RIG_SIZE_RANGE=[.75,1.25] as const;
export const appearanceRanges={fur:[0,1],headSize:[.85,1.15],bodyLength:[.85,1.15],muzzleLength:[.75,1.2]} as const;
export function validateAppearance(input:unknown):Appearance{
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Appearance settings are required.');
  const v=input as Record<string,unknown>;
  const allowed=[...Object.keys(DEFAULT_APPEARANCE),'rigSize','rigProfile','pace','bounce','posture','greeting','touchResponse'];
  if(v.rigProfile!==undefined&&!Object.hasOwn(RIG_PROFILES,String(v.rigProfile)))throw new Error('Unknown rig profile.');
  for(const [key,min,max] of [['pace',.8,1.2],['bounce',.8,1.2],['posture',-.1,.1]] as const)if(v[key]!==undefined&&(typeof v[key]!=='number'||!Number.isFinite(v[key])||v[key]<min||v[key]>max))throw new Error('Movement setting outside supported range.');
  if(v.greeting!==undefined&&typeof v.greeting!=='boolean')throw new Error('Invalid greeting setting.');
  if(v.touchResponse!==undefined&&!['rollover','affection'].includes(String(v.touchResponse)))throw new Error('Invalid touch response.');
  if(v.rigSize!==undefined&&(typeof v.rigSize!=='number'||!Number.isFinite(v.rigSize)||v.rigSize<RIG_SIZE_RANGE[0]||v.rigSize>RIG_SIZE_RANGE[1]))throw new Error('Pet size is outside the supported rig range.');
  if(Object.keys(v).some(k=>!allowed.includes(k)))throw new Error('Unknown appearance setting.');
  for(const k of ['coat','face','ears','muzzle','eyes','marking'])if(typeof v[k]!=='string'||!/^#[0-9a-f]{6}$/i.test(v[k] as string))throw new Error('Colors must use six-digit hex values.');
  for(const [k,[min,max]] of Object.entries(appearanceRanges))if(typeof v[k]!=='number'||!Number.isFinite(v[k])||v[k]<min||v[k]>max)throw new Error(`${k} is outside the supported rig range.`);
  if(v.version!==1||!['drop','pointed'].includes(v.earStyle as string)||!['curled','straight'].includes(v.tailStyle as string))throw new Error('Unknown character version or shape.');
  for(const k of ['chest','socks','blaze'])if(typeof v[k]!=='boolean')throw new Error('Invalid marking setting.');
  if(!Array.isArray(v.patches)||v.patches.length>8)throw new Error('Use at most eight coat patches.');
  for(const p of v.patches){
    if(!p||typeof p!=='object'||Array.isArray(p)||Object.keys(p).some(k=>!['region','color','x','y','size'].includes(k))||!['torso','head'].includes(p.region)||typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color))throw new Error('Invalid coat patch.');
    for(const [k,min,max] of [['x',-.4,.4],['y',-.25,.25],['size',.08,.35]] as const)if(typeof p[k]!=='number'||!Number.isFinite(p[k])||p[k]<min||p[k]>max)throw new Error('Keep coat patches within the supported character region.');
  }
  return JSON.parse(JSON.stringify(v)) as Appearance;
}
export type VectorShape={name:string;color:string;cx:number;cy:number;width:number;height:number;points?:[number,number][];stroke?:number;closed?:boolean};
export type CharacterParts={torso:VectorShape[];head:VectorShape[];neck:VectorShape[];tail:VectorShape[];upper:VectorShape[];lower:VectorShape[];paw:VectorShape[]};
const oval=(name:string,cx:number,cy:number,width:number,height:number,color:string,fur=0):VectorShape=>{
  const result:VectorShape={name,cx,cy,width,height,color};
  if(fur>0){result.points=Array.from({length:120},(_,i)=>{const t=i/120*Math.PI*2;const r=1+fur*(.035*Math.sin(t*20)+.018*Math.sin(t*37+1));return [Math.cos(t)*width*.5*r,Math.sin(t)*height*.5*r] as [number,number]})}
  return result;
};
export function shade(hex:string,ratio:number):string{return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*ratio).toString(16).padStart(2,'0')).join('')}
export function characterParts(a:Appearance,far=false):CharacterParts{
  const coat=far?shade(a.coat,.75):a.coat;
  const parts:CharacterParts={
    torso:[oval('Torso',0,0,375*a.bodyLength,177,coat,a.fur)],
    neck:[oval('Neck',-31,66,112,135,coat,a.fur*.6)],
    head:[oval('Head',0,-12,154,153,a.face,a.fur*.65)],
    tail:[oval('Tail',50,0,128,34,coat,a.fur)],
    upper:[oval('Thigh',55,0,150,49,coat,a.fur*.7),oval('Shoulder overlap',0,0,54,54,coat)],
    lower:[oval('Shin',60,0,145,33,coat,a.fur*.7),oval('Elbow overlap',0,0,38,38,coat)],
    paw:[oval('Paw',8,5,60,22,far?shade(a.socks?a.marking:a.coat,.75):a.socks?a.marking:a.coat,a.fur*.5)]
  };
  if(a.chest)parts.torso.push(oval('Chest marking',110,-6,80,136,a.marking,a.fur*.5));
  if(a.earStyle==='drop')parts.head.push(oval('Floppy ear',-47,-5,67,120,a.ears,a.fur),oval('Ear highlight',-48,-22,38,66,shade(a.face,.88),a.fur*.5));
  else parts.head.push({name:'Pointed ear',cx:-42,cy:-55,width:65,height:100,color:a.ears,points:[[-30,30],[-27,-64],[32,23],[15,40]]});
  parts.head.push(oval('Muzzle',55+11*a.muzzleLength,9,95*a.muzzleLength,64,a.muzzle,a.fur*.8));
  parts.head.push({name:'Smile',cx:72,cy:22,width:0,height:0,color:shade(a.face,.5),stroke:3,closed:false,points:[[-12,0],[-5,4],[4,4],[11,0]]});
  parts.head.push(oval('Nose',55+47*a.muzzleLength,-6,25,22,'#292e2b'));
  if(a.fur>.3)parts.head.push(oval('Forelock',-4,-65,148,56,a.coat,a.fur));
  if(a.blaze)parts.head.push(oval('Face blaze',8,-17,28,76,a.marking,a.fur*.5));
  for(const [i,p] of a.patches.entries()){
    const w=p.region==='torso'?375*a.bodyLength:140,h=p.region==='torso'?177:140;
    parts[p.region].push(oval('Coat patch '+(i+1),p.x*w*.5,p.y*h*.5-(p.region==='head'?12:0),h*p.size*1.3,h*p.size,p.color,a.fur*.4));
  }
  if(a.tailStyle==='curled'){
    const points:[number,number][]=[];
    for(let i=0;i<=40;i++){const t=-Math.PI*.6+i/40*Math.PI*1.6;points.push([45+42*Math.cos(t),-24+42*Math.sin(t)])}
    parts.tail=[{name:'Curled tail',cx:0,cy:0,width:0,height:0,color:coat,points,stroke:32,closed:false}];
  }
  return parts;
}
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
export function svgShapes(shapes:VectorShape[]):string{
  return shapes.map(s=>s.points?`<path transform="translate(${s.cx} ${s.cy})" d="M ${s.points.map(p=>p.join(' ')).join(' L ')}${s.closed===false?'':' Z'}" ${s.stroke?`fill="none" stroke="${s.color}" stroke-width="${s.stroke}" stroke-linecap="round" stroke-linejoin="round"`:`fill="${s.color}"`}/>`:`<ellipse cx="${s.cx}" cy="${s.cy}" rx="${s.width*.5}" ry="${s.height*.5}" fill="${s.color}"/>`).join('');
}
export function renderCharacterSvg(a:Appearance,title='Coded dog portrait'):string{
  const p=characterParts(a),far=characterParts(a,true),deg=180/Math.PI;
  const size=a.rigSize??1,poseTransform=size===1?'translate(505 510)':`translate(505 760) scale(${size}) translate(0 -250)`;
  function leg(y:number,x:number,rear:boolean,distant:boolean){
    const dy=744-510-y,L=125,b=Math.acos((dy*dy-2*L*L)/(2*L*L))*(rear?-1:1),u=Math.PI/2-Math.atan2(L*Math.sin(b),L+L*Math.cos(b));
    const art=distant?far:p;
    return `<g transform="translate(${x} ${y}) rotate(${u*deg})">${svgShapes(art.upper)}<g transform="translate(125 0) rotate(${b*deg})">${svgShapes(art.lower)}<g transform="translate(125 0) rotate(${-(u+b)*deg})">${svgShapes(art.paw)}</g></g></g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><g transform="${poseTransform}">${leg(20,-130,true,true)}${leg(15,125,false,true)}<g transform="translate(-165 -25) rotate(${-2.55*deg})">${svgShapes(p.tail)}</g>${svgShapes(p.torso)}${leg(35,-130,true,false)}${leg(30,125,false,false)}<g transform="translate(165 -95)">${svgShapes(p.neck)}<g transform="scale(${a.headSize})">${svgShapes(p.head)}<ellipse cx="26" cy="-38" rx="8" ry="10" fill="${a.eyes}"/><ellipse cx="29" cy="-42" rx="2.5" ry="2.5" fill="#fff"/></g></g></g></svg>`;
}
