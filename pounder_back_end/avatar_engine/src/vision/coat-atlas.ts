import type {RiveDesign, RivePatch} from '../shared/rive-design';

const features = ['Brow','Cheek','Muzzle','Chest','LowerLeg'] as const;
export const coatZoneKeys = features.flatMap(feature => [`right${feature}`, `left${feature}`] as const);
type CoatZoneKey = typeof coatZoneKeys[number];
type Zone = {color: string; coverage: 'small' | 'medium' | 'broad'};
export type CoatZones = Record<CoatZoneKey, Zone | null>;
export const coatZonesSchema = {
  type:'object', additionalProperties:false, required:coatZoneKeys,
  properties:Object.fromEntries(coatZoneKeys.map(key => [key, {anyOf:[{type:'null'},{
    type:'object', additionalProperties:false, required:['color','coverage'],
    properties:{color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'}, coverage:{enum:['small','medium','broad']}},
  }]}])),
};

const catFaceZones = ['imageLeftCheek','imageRightCheek','chin'] as const;
export type CatFaceColors = Record<typeof catFaceZones[number],string|null>;
export const catFaceColorsSchema = {
  type:'object', additionalProperties:false, required:catFaceZones,
  properties:Object.fromEntries(catFaceZones.map(zone=>[zone,{anyOf:[{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},{type:'null'}]}])),
};

/** Keep small face zones the photo model read separately from the broader coat. */
export function completeCatFaceAtlas(design:RiveDesign, colors:CatFaceColors){
  const delta=(a:string,b:string)=>Math.hypot(...[1,3,5].map(i=>parseInt(a.slice(i,i+2),16)-parseInt(b.slice(i,i+2),16)));
  const cheek=[[.18,.16],[.39,.10],[.47,.18],[.43,.35],[.32,.45],[.17,.40],[.12,.29]];
  const chin=[[-.34,.29],[-.13,.33],[.08,.24],[.32,.30],[.27,.47],[-.25,.48]];
  const zones=[
    {color:colors.imageLeftCheek, region:'head', side:'right', points:cheek.map(([x,y])=>({x:-x,y}))},
    {color:colors.imageRightCheek, region:'head', side:'left', points:cheek.map(([x,y])=>({x,y}))},
    {color:colors.chin, region:'muzzle', side:'center', points:chin.map(([x,y])=>({x,y}))},
  ] as const;
  let count=design.regions.reduce((sum,region)=>sum+region.patches.length,0);
  for(const {color,region,side,points} of zones){
    if(!color||count>=32)continue;
    let target=design.regions.find(item=>item.region===region);
    const base=target?.baseColor??(region==='muzzle'?design.palette.muzzle:design.palette.face);
    if(target?.visibility==='hidden'||(target?.patches.length??0)>=8||delta(color,base)<35)continue;
    if(target?.patches.some(patch=>patch.side===side&&delta(color,patch.color)<35&&
      patch.points.reduce((sum,point)=>sum+point.y,0)/patch.points.length>.12))continue;
    if(!target){
      target={region,visibility:'observed',baseColor:null,patches:[]};
      design.regions.push(target);
    }
    target.visibility='observed';
    target.patches.push({color,side,points});
    count++;
  }
}

const contours = {
  Brow:[[.11,-.26],[.19,-.34],[.33,-.31],[.38,-.25],[.32,-.21],[.18,-.21]],
  Cheek:[[.28,.02],[.4,-.02],[.46,.07],[.46,.22],[.36,.34],[.24,.32],[.23,.23],[.32,.14]],
  Muzzle:[[.22,-.45],[.42,-.37],[.49,-.04],[.46,.2],[.32,.4],[.16,.35],[.24,.12],[.3,-.11]],
  Chest:[[.09,-.22],[.25,-.39],[.43,-.34],[.48,-.18],[.43,.03],[.3,.18],[.14,.12],[.11,-.03]],
};

/** Fill in anatomical accents when the photo pass located them but returned a coarse polygon. */
export function completeCoatAtlas(design:RiveDesign, zones:CoatZones){
  const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  const [r,g,b]=rgb(design.palette.coat);
  if(r*.2126+g*.7152+b*.0722>78)return;
  const usable = (zone:Zone|null) => {
    if (!zone) return false;
    const [red,green,blue]=rgb(zone.color);
    return red>r+44 && red>green+14 && green>blue+6;
  };
  if(coatZoneKeys.filter(key=>usable(zones[key])).length<3)return;
  const region=(key:string)=>{
    let found=design.regions.find(item=>item.region===key);
    if(found?.visibility==='hidden')return null;
    if(!found){found={region:key,visibility:'observed',baseColor:null,patches:[]};design.regions.push(found);}
    found.visibility='observed';
    return found;
  };
  for(const feature of features){
    if(['Chest','LowerLeg'].includes(feature)&&['head-only','unclear'].includes(design.body.visibility))continue;
    const target=feature==='Chest'?'chest':feature==='Muzzle'?'muzzle':'head';
    const generated:RivePatch[]=[];
    for(const side of ['right','left'] as const){
      const zone=zones[`${side}${feature}`];
      if(!zone||!usable(zone))continue;
      if(feature==='LowerLeg'){
        const leg=region(side==='right'?'nearFrontLower':'farFrontLower');
        if(leg)leg.baseColor=zone.color;
        continue;
      }
      const contour=contours[feature];
      const center=contour.reduce(([x,y],[px,py])=>[x+px/contour.length,y+py/contour.length],[0,0]);
      const scale={small:.75,medium:1,broad:1.16}[zone.coverage];
      const points=contour.map(([x,y])=>({
        x:Math.min(.5,center[0]+(x-center[0])*scale)*(side==='right'?-1:1),
        y:Math.max(-.5,Math.min(.5,center[1]+(y-center[1])*scale)),
      }));
      generated.push({color:zone.color,side,points});
    }
    if(!generated.length)continue;
    const layer=region(target);
    if(!layer)continue;
    // Preserve unrelated markings. Replace warm blocks with the zones observed for this surface.
    if(feature!=='Cheek'||!coatZoneKeys.some(key=>key.endsWith('Brow')&&usable(zones[key]))){
      layer.patches=layer.patches.filter(patch=>!usable({color:patch.color,coverage:'medium'}));
    }
    layer.patches=[...layer.patches,...generated].slice(0,8);
  }
}
