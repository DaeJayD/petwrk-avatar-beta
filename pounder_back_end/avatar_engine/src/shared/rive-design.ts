import type {Appearance} from './character';

export const HEAD_SHAPES=['round','wedge','broad','long','boxy','fluffy'] as const;
export const MUZZLE_SHAPES=['flat','short','medium','long'] as const;
export const EAR_SHAPES=['pointed','drop','long-drop','folded'] as const;
export const TAIL_SHAPES=['straight','curled','plume','short'] as const;
export const BODY_SILHOUETTES=['balanced','compact','long','sturdy','lean'] as const;
export const EYE_SIDES=['left','right'] as const;
export type EyeSide=typeof EYE_SIDES[number];
export type IrisColors=Record<EyeSide,string|null>;
export type IrisOverrides=Partial<Record<EyeSide,string>>;
export type IrisEvidence=Record<EyeSide,{color:string|null;photo:'primary'|'side'|null;visibility:'visible'|'uncertain'|'obscured'}>;
export const REGIONS=['body','chest','head','muzzle','nearEar','farEar','neck','tail',...['nearFront','nearRear','farFront','farRear'].flatMap(leg=>['Upper','Lower','Paw'].map(part=>leg+part))] as const;
export type RiveRegion=typeof REGIONS[number];
export type RivePatch={color:string;side?:'left'|'right'|'center';points:{x:number;y:number}[]};
export const FUR_TEXTURES=['smooth','plush','wavy','curly','shaggy'] as const;
export type PortraitEar={shape:typeof EAR_SHAPES[number];height:number;width:number;fold:number;set:number;color:string};
export type RivePortrait={snout:{width:number;projection:number};ears:{left:PortraitEar;right:PortraitEar};fur:{length:number;texture:typeof FUR_TEXTURES[number];fringe:number;cheeks:number;ruff:number;body?:number;tail?:number}};
export type RiveBuild={chestWidth:number;shoulderWidth:number;legThickness:number;shape?:typeof BODY_SILHOUETTES[number]};
export type CatDetails={hairless:boolean;tailLength:number;whiskers:number;leftTuft:number;rightTuft:number};
export const defaultCatDetails:CatDetails={hairless:false,tailLength:1,whiskers:.65,leftTuft:0,rightTuft:0};
export const neutralBuild:RiveBuild={chestWidth:1,shoulderWidth:1,legThickness:1};
export type RiveDesign={version:2;head:{shape:typeof HEAD_SHAPES[number];width:number;height:number};muzzle:typeof MUZZLE_SHAPES[number];ears:typeof EAR_SHAPES[number];tail:typeof TAIL_SHAPES[number];body:{torsoLength:number;legLength:number;chestDepth:number;visibility:'full-body'|'partial-body'|'head-only'|'unclear'};build?:RiveBuild;palette:{coat:string;face:string;muzzle:string;ears:string;eyes:string;nose:string};irises?:IrisColors;regions:{region:RiveRegion;visibility:'observed'|'uncertain'|'hidden';baseColor:string|null;patches:RivePatch[]}[];uncertainties:string[];portrait?:RivePortrait;cat?:CatDetails};
export type BreedAppearanceHint={breed:string;shape:typeof BODY_SILHOUETTES[number];fur:typeof FUR_TEXTURES[number]|null};
const color={type:'string',pattern:'^#[0-9a-fA-F]{6}$'};
const range=(minimum:number,maximum:number)=>({type:'number',minimum,maximum});
const object=<T extends Record<string,unknown>>(properties:T)=>({type:'object',additionalProperties:false,required:Object.keys(properties),properties});
const nullableColor={anyOf:[color,{type:'null'}]};
const irisReading=object({color:nullableColor,photo:{enum:['primary','side',null]},visibility:{enum:['visible','uncertain','obscured']}});
export const irisEvidenceSchema=object({left:irisReading,right:irisReading});
export const breedAppearanceSchema={anyOf:[{type:'null'},object({breed:{type:'string',minLength:1,maxLength:80},
  shape:{enum:BODY_SILHOUETTES},fur:{enum:[...FUR_TEXTURES,null]}})]};
const earSchema=object({shape:{enum:EAR_SHAPES},height:range(.75,1.25),width:range(.75,1.25),fold:range(0,1),set:range(-.2,.2),color});
export const portraitSchema=object({
  snout:object({width:range(.8,1.2),projection:range(.8,1.2)}),
  ears:object({left:earSchema,right:earSchema}),
  fur:{...object({length:range(0,1),texture:{enum:FUR_TEXTURES},fringe:range(0,1),cheeks:range(0,1),ruff:range(0,1)}),properties:{length:range(0,1),texture:{enum:FUR_TEXTURES},fringe:range(0,1),cheeks:range(0,1),ruff:range(0,1),body:range(0,1),tail:range(0,1)}},
});
export const PORTRAIT_FEATURES=['snoutWidth','snoutProjection','leftEar','rightEar','fur','markings'] as const;
export type PortraitEvidence=Record<typeof PORTRAIT_FEATURES[number],{photo:'primary'|'side'|null;visibility:'visible'|'uncertain'|'obscured'}>;
export const portraitEvidenceSchema=object(Object.fromEntries(PORTRAIT_FEATURES.map(key=>[key,object({photo:{enum:['primary','side',null]},visibility:{enum:['visible','uncertain','obscured']}})])));
export const BODY_FEATURES=['headWidth','chestWidth','shoulderWidth','legThickness','torsoLength','chestDepth','legLength'] as const;
export type BodyEvidence=Record<typeof BODY_FEATURES[number],'primary'|'standing-side'|'default'>;
export const bodyEvidenceSchema=object(Object.fromEntries(BODY_FEATURES.map(key=>[key,{enum:['primary','standing-side','default']}])));
export const riveDesignSchema={type:'object',additionalProperties:false,required:['version','head','muzzle','ears','tail','body','palette','regions','uncertainties'],properties:{
  version:{const:2},head:{type:'object',additionalProperties:false,required:['shape','width','height'],properties:{shape:{enum:HEAD_SHAPES},width:range(.8,1.25),height:range(.8,1.25)}},muzzle:{enum:MUZZLE_SHAPES},ears:{enum:EAR_SHAPES},tail:{enum:TAIL_SHAPES},portrait:portraitSchema,
  body:{type:'object',additionalProperties:false,required:['torsoLength','legLength','chestDepth','visibility'],properties:{torsoLength:range(.8,1.35),legLength:range(.65,1.35),chestDepth:range(.75,1.25),visibility:{enum:['full-body','partial-body','head-only','unclear']}}},
  build:{type:'object',additionalProperties:false,required:['chestWidth','shoulderWidth','legThickness'],
    properties:{chestWidth:range(.8,1.35),shoulderWidth:range(.8,1.35),legThickness:range(.75,1.45),shape:{enum:BODY_SILHOUETTES}}},
  palette:{type:'object',additionalProperties:false,required:['coat','face','muzzle','ears','eyes','nose'],properties:{coat:color,face:color,muzzle:color,ears:color,eyes:color,nose:color}},
  irises:object({left:nullableColor,right:nullableColor}),
  cat:object({hairless:{type:'boolean'},tailLength:range(.4,1.3),whiskers:range(0,1),leftTuft:range(0,1),rightTuft:range(0,1)}),
  regions:{type:'array',maxItems:20,items:{
    type:'object',additionalProperties:false,required:['region','visibility','baseColor','patches'],properties:{
      region:{enum:REGIONS},visibility:{enum:['observed','uncertain','hidden']},baseColor:{anyOf:[color,{type:'null'}]},
      patches:{type:'array',maxItems:8,items:{
        type:'object',additionalProperties:false,required:['color','points'],properties:{
          color,side:{enum:['left','right','center']},points:{type:'array',minItems:3,maxItems:12,items:{type:'object',additionalProperties:false,required:['x','y'],properties:{x:range(-.5,.5),y:range(-.5,.5)}}}
        }
      }}
    }
  }},
  uncertainties:{type:'array',maxItems:12,items:{type:'string',maxLength:180}},
}};
export function portraitDefaults(design:RiveDesign):RivePortrait{
  const ear=(region:string):PortraitEar=>({shape:design.ears,width:1,height:1,fold:0,set:0,color:design.regions.find(item=>item.region===region&&item.visibility==='observed')?.baseColor??design.palette.ears});
  return {snout:{width:1,projection:{flat:.87,short:.94,medium:1,long:1.09}[design.muzzle]},ears:{left:ear('farEar'),right:ear('nearEar')},fur:{length:0,texture:'smooth',fringe:0,cheeks:0,ruff:0}};
}
export function defaultRiveDesign(a?:Appearance):RiveDesign{
  return {version:2,head:{shape:(a?.fur??0)>.5?'fluffy':'round',width:a?.headSize??1,height:a?.headSize??1},muzzle:'medium',ears:a?.earStyle==='pointed'?'pointed':'drop',tail:a?.tailStyle==='curled'?'curled':'straight',body:{torsoLength:1,legLength:1,chestDepth:1,visibility:'unclear'},palette:{coat:a?.coat??'#bca17b',face:a?.face??'#bca17b',muzzle:a?.muzzle??'#e8ddc5',ears:a?.ears??'#775a45',eyes:a?.eyes??'#282b28',nose:'#282b28'},regions:[],uncertainties:['No v2 photo analysis yet. Unobserved markings are not reconstructed.']};
}
// Full JSON Schema validation runs at the provider/storage boundaries. These
// semantic checks prevent inferred markings being mirrored onto hidden anatomy.
export function normalizeRiveDesign(design:RiveDesign):RiveDesign{
  const d=structuredClone(design),seen=new Set<string>();let patches=0;
  for(const region of d.regions){
    if(seen.has(region.region))throw new Error('Duplicate Rive surface.');seen.add(region.region);
    if(d.body.visibility==='head-only'&&!['head','muzzle','nearEar','farEar'].includes(region.region)&&region.visibility==='observed')throw new Error('A head-only photo cannot establish body markings.');
    if(region.visibility==='hidden'&&(region.baseColor!==null||region.patches.length))throw new Error('Hidden surfaces cannot contain asserted markings.');
    for(const patch of region.patches){
      const area=Math.abs(patch.points.reduce((sum,p,i)=>{const next=patch.points[(i+1)%patch.points.length];return sum+p.x*next.y-next.x*p.y},0))/2;
      if(area<.0001)throw new Error('A marking needs a non-degenerate polygon.');
    }
    patches+=region.patches.length;
  }
  if(patches>32)throw new Error('Use at most 32 regional markings.');
  if(d.body.visibility==='head-only'||d.body.visibility==='unclear')d.body={torsoLength:1,legLength:1,chestDepth:1,visibility:d.body.visibility};
  return d;
}
export function riveDimensions(d:RiveDesign){
  const upper=110*d.body.legLength,lower=110*d.body.legLength;
  return {upper,lower,torsoWidth:330*d.body.torsoLength,torsoHeight:150*d.body.chestDepth,hipY:485-198*d.body.legLength,headX:135*d.body.torsoLength,scale:Math.min(1,1/Math.max(d.body.torsoLength,d.body.legLength))};
}
