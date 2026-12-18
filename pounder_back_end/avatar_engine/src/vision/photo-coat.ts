import sharp from 'sharp';
import type { RiveDesign, RivePatch } from '../shared/rive-design';
import type { View } from '../fit';

const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=(channels:number[])=>'#'+channels.map(n=>Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0')).join('');
const light=([r,g,b]:number[])=>.213*r+.715*g+.072*b;

// Use the analysis to select a colour family. Background, iris, shadow and
// specular pixels must not replace the owner's chosen palette.
export async function photoCoat(input:RiveDesign,photo:Buffer,species:'dog'|'cat',summary='',view:View='front',sideUsed=false){
  const design=structuredClone(input);
  const data=await sharp(photo).rotate().resize(96,96,{fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const cache=new Map<string,string>();
  function midtone(color:string,body:boolean){
    const key=color+body;
    if(cache.has(key))return cache.get(key)!;
    const base=rgb(color),y=light(base);
    if(y>143)return color;
    const candidates:number[][]=[];
    for(let row=body?49:18;row<(body?86:51);row++){
      for(let col=30;col<66;col++){
        const i=(row*96+col)*3, pixel=[data[i],data[i+1],data[i+2]],l=light(pixel);
        if(l<10||l>Math.min(205,y+(y<28?48:108)))continue;
        const gain=(l+34)/(y+34);
        if(pixel.some((n,j)=>Math.abs((n-l)-(base[j]-y)*gain)>17))continue;
        candidates.push(pixel);
      }
    }
    if(candidates.length<90)return color;
    candidates.sort((a,b)=>light(a)-light(b));
    const sample=candidates[Math.floor(candidates.length*.61)];
    const delta=light(sample)-y;
    if(delta<8)return color;
    const amount=Math.min(.84,(y<28?28:72)/delta);
    const result=hex(base.map((v,i)=>v+amount*(sample[i]-v)));
    cache.set(key,result);
    return result;
  }
  const p=design.palette;
  for(const key of ['coat','face','ears','muzzle'] as const)p[key]=midtone(p[key],key==='coat');
  for(const ear of Object.values(design.portrait?.ears??{}))ear.color=midtone(ear.color,false);
  for(const area of design.regions)if(area.visibility==='observed'&&area.baseColor){
    area.baseColor=midtone(area.baseColor,!['head','nearEar','farEar','muzzle'].includes(area.region));
  }
  return species==='cat'?tabbyDetails(design,summary,view,sideUsed):design;
}

// Supplement a reported stripe pattern, never a breed label. Preserve actual
// contours from analysis and keep unobserved regions out of the photo atlas.
export function tabbyDetails(input:RiveDesign,summary:string,view:View,sideUsed=false){
  const design=structuredClone(input);
  if(design.cat?.hairless||!/(?:\btabby\b|striped forehead|striped (?:body|flanks?))/i.test(summary)||
    /\b(?:no|without|non)[ -](?:visible )?(?:tabby|stripes?)\b|\b(?:ticked|spotted)\b/i.test(summary))return design;
  const head=design.regions.find(r=>r.region==='head'&&r.visibility==='observed');
  const body=design.regions.find(r=>r.region==='body'&&r.visibility==='observed');
  const profile=view==='profile-left'||view==='profile-right';
  const ink=hex(rgb(head?.baseColor??design.palette.face).map(v=>v*.46));
  let budget=32-design.regions.reduce((n,r)=>n+r.patches.length,0);
  function line(region:typeof head,points:number[][],sign:number,side:RivePatch['side'],color=ink){
    if(!region||budget<=0||region.patches.length>=8)return;
    region.patches.push({color,side,points:points.map(([x,y])=>({x:x*sign,y}))});
    budget--;
  }
  if(body&&!body.patches.length&&design.body.visibility==='full-body'&&(profile||sideUsed)&&
    !/\b(?:solid|plain|unstriped) (?:body|back|flanks?)\b|\b(?:face|head) only\b/i.test(summary)){
    const stripe=hex(rgb(body.baseColor??design.palette.coat).map(v=>v*.55));
    // A regular coat pattern is shared. Individual sided spots remain independent.
    for(const [x,end] of [[-.33,.13],[-.215,.28],[-.085,.17],[.045,.23]]){
      line(body,[[x-.065,-.33],[x+.046,-.34],[x+.018,-.1],[x+.075,end],[x-.025,.015]],1,'center',stripe);
    }
  }
  if(head){
    // A coarse dark triangle on the forehead should read as a taper, not a second nose.
    for(const patch of head.patches){
      if(patch.points.length===3&&patch.points.every(p=>Math.abs(p.x)<.13&&p.y<-.055)&&
        light(rgb(patch.color))<light(rgb(head.baseColor??design.palette.face))*.78){
        patch.points=[{x:-.045,y:-.45},{x:.04,y:-.45},{x:.022,y:-.29},{x:0,y:-.18},{x:-.025,y:-.29}];
        patch.side='center';
      }
    }
  }
  const sides=view==='profile-left'?[1]:view==='profile-right'?[-1]:view==='front'?[-1,1]:[];
  if(head&&head.patches.length<=4)for(const sign of sides){
    const side=sign===1?'left':'right';
    const marks=head.patches.filter(patch=>patch.side===side);
    if(!marks.some(p=>p.points.every(q=>q.y<0)))line(head,[[.18,-.46],[.10,-.39],[.057,-.16],[.14,-.31]],sign,side);
    if(!marks.some(p=>p.points.every(q=>q.y>=0&&q.y<.21)))line(head,[[.49,.04],[.38,.092],[.27,.132],[.42,.142]],sign,side);
  }
  const chest=design.regions.find(r=>r.region==='chest'&&r.visibility==='observed');
  if(view==='front'&&chest&&!chest.patches.length&&/chest (?:markings|stripes)|striped chest/i.test(summary)){
    for(const sign of [-1,1])for(const y of [-.24,-.07]){
      line(chest,[[.47,y],[.32,y+.11],[.09,y+.15],[.33,y+.17],[.48,y+.10]],sign,sign===1?'left':'right');
    }
  }
  return design;
}
