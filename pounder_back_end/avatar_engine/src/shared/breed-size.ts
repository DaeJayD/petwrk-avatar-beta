import {RIG_PROFILES,type RigProfile} from './rig-settings';

export type PhotoObservations={version:1;breedStatus:'possible'|'mixed'|'unknown';candidates:{name:string;reason:string}[];bodyBuild:{profile:RigProfile;visibility:'full-body'|'partial-body'|'head-only'|'unclear';supported:boolean;reason:string};uncertainties:string[]};
export const EMPTY_OBSERVATIONS:PhotoObservations={version:1,breedStatus:'unknown',candidates:[],bodyBuild:{profile:'otty',visibility:'unclear',supported:true,reason:'Body proportions are not established in this view; neutral is used.'},uncertainties:[]};
export const observationsSchema={type:'object',additionalProperties:false,required:['version','breedStatus','candidates','bodyBuild','uncertainties'],properties:{
  version:{const:1},breedStatus:{enum:['possible','mixed','unknown']},
  candidates:{type:'array',maxItems:3,items:{type:'object',additionalProperties:false,required:['name','reason'],properties:{name:{type:'string',minLength:1,maxLength:80},reason:{type:'string',minLength:1,maxLength:240}}}},
  bodyBuild:{type:'object',additionalProperties:false,required:['profile','visibility','supported','reason'],properties:{profile:{enum:Object.keys(RIG_PROFILES)},visibility:{enum:['full-body','partial-body','head-only','unclear']},supported:{type:'boolean'},reason:{type:'string',minLength:1,maxLength:240}}},
  uncertainties:{type:'array',maxItems:8,items:{type:'string',minLength:1,maxLength:180}},
}};

function object(value:unknown,keys:string[]):Record<string,any>{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!keys.includes(k))||keys.some(k=>!Object.hasOwn(value,k)))throw new Error('Incomplete or unknown details field.');
  return value as Record<string,any>;
}
function text(value:unknown,max:number,empty=false):string{
  if(typeof value!=='string'||value.length>max||(!empty&&!value.trim()))throw new Error('Invalid details text.');return value.trim();
}
function choice<T extends string>(value:unknown,options:readonly T[]):T{
  if(typeof value!=='string'||!options.includes(value as T))throw new Error('Unknown details option.');return value as T;
}
export function validateObservations(input:unknown):PhotoObservations{
  const v=object(input,['version','breedStatus','candidates','bodyBuild','uncertainties']);
  if(v.version!==1||!Array.isArray(v.candidates)||v.candidates.length>3||!Array.isArray(v.uncertainties)||v.uncertainties.length>8)throw new Error('Invalid photo observations.');
  const candidates=v.candidates.map((candidate:unknown)=>{const c=object(candidate,['name','reason']),name=text(c.name,80),reason=text(c.reason,240);if(/\d\s*(%|percent\b)/i.test(name+' '+reason))throw new Error('Photo breed suggestions cannot include percentages.');return {name,reason}});
  const b=object(v.bodyBuild,['profile','visibility','supported','reason']);
  text(b.reason,240);
  if(typeof b.supported!=='boolean')throw new Error('Invalid body shape observation.');
  const visibility=choice(b.visibility,['full-body','partial-body','head-only','unclear'] as const);
  let profile=choice(b.profile,Object.keys(RIG_PROFILES) as RigProfile[]);
  if(visibility==='head-only'||visibility==='unclear')profile='otty';
  const breedStatus=choice(v.breedStatus,['possible','mixed','unknown'] as const);
  if(breedStatus==='unknown'&&candidates.length)throw new Error('Unknown breed must not contain forced matches.');
  return {version:1,breedStatus,candidates,bodyBuild:{profile,visibility,supported:b.supported,reason:(visibility==='head-only'||visibility==='unclear')?'Body proportions are not established in this view; neutral is used.':text(b.reason,240)},uncertainties:v.uncertainties.map((s:unknown)=>text(s,180))};
}

export const SIZE_CATEGORIES=['small','medium','large','giant','unknown'] as const;
export type SizeCategory=typeof SIZE_CATEGORIES[number];
export const SIZE_CONVENTION={version:'current-weight-v1',smallBelowKg:10,mediumBelowKg:25,largeBelowKg:45} as const;
export type OwnerDetailsInput={version:1;breed:{kind:'unknown'|'mixed'|'named';name:string};weight:{value:number;unit:'kg'|'lb'}|null;shoulderHeight:{value:number;unit:'cm'|'in'}|null;measurementDate:string|null;growing:'yes'|'no'|'unknown';sizeCategory:SizeCategory|'auto';bodyBuild:RigProfile|'unknown'};
export const EMPTY_DETAILS:OwnerDetailsInput={version:1,breed:{kind:'unknown',name:''},weight:null,shoulderHeight:null,measurementDate:null,growing:'unknown',sizeCategory:'auto',bodyBuild:'unknown'};
function measurement<T extends string>(input:unknown,units:readonly T[]):{value:number;unit:T}|null{
  if(input===null)return null;
  const m=object(input,['value','unit']);
  if(typeof m.value!=='number'||!Number.isFinite(m.value)||m.value<=0)throw new Error('Measurements must be positive finite numbers.');
  return {value:m.value,unit:choice(m.unit,units)};
}
export function validateOwnerDetails(input:unknown):OwnerDetailsInput{
  const v=object(input,Object.keys(EMPTY_DETAILS)),breed=object(v.breed,['kind','name']);
  if(v.version!==1)throw new Error('Unsupported details version.');
  const kind=choice(breed.kind,['unknown','mixed','named'] as const),name=text(breed.name,80,kind!=='named');
  if(kind==='unknown'&&name)throw new Error('Choose a breed label or leave unknown blank.');
  if(v.measurementDate!==null&&(typeof v.measurementDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v.measurementDate)||!Number.isFinite(Date.parse(v.measurementDate))||new Date(v.measurementDate).toISOString().slice(0,10)!==v.measurementDate))throw new Error('Use a valid measurement date.');
  const result:OwnerDetailsInput={version:1,breed:{kind,name},weight:measurement(v.weight,['kg','lb'] as const),shoulderHeight:measurement(v.shoulderHeight,['cm','in'] as const),measurementDate:v.measurementDate,growing:choice(v.growing,['yes','no','unknown'] as const),sizeCategory:choice(v.sizeCategory,['auto',...SIZE_CATEGORIES]),bodyBuild:choice(v.bodyBuild,['unknown',...Object.keys(RIG_PROFILES)] as (RigProfile|'unknown')[])};
  if(!Number.isFinite(weightKg(result)??0)||!Number.isFinite(heightCm(result)??0))throw new Error('Converted measurement is outside the supported numeric range.');
  return result;
}
export const weightKg=(d:OwnerDetailsInput)=>d.weight?d.weight.value*(d.weight.unit==='lb'?.45359237:1):undefined;
export const heightCm=(d:OwnerDetailsInput)=>d.shoulderHeight?d.shoulderHeight.value*(d.shoulderHeight.unit==='in'?2.54:1):undefined;
export function weightCategory(kg:number|undefined):SizeCategory{
  if(kg===undefined||!Number.isFinite(kg)||kg<=0)return 'unknown';
  // Tolerance handles floating-point round trips at exact converted boundaries.
  const below=(boundary:number)=>kg<boundary&&boundary-kg>Number.EPSILON*Math.max(kg,boundary)*2;
  return below(SIZE_CONVENTION.smallBelowKg)?'small':below(SIZE_CONVENTION.mediumBelowKg)?'medium':below(SIZE_CONVENTION.largeBelowKg)?'large':'giant';
}
export function deriveDetails(d:OwnerDetailsInput){
  const kg=weightKg(d),cm=heightCm(d),fromWeight=weightCategory(kg),category=d.sizeCategory==='auto'?fromWeight:d.sizeCategory;
  return {convention:SIZE_CONVENTION.version,weightKg:kg??null,shoulderHeightCm:cm??null,category,source:d.sizeCategory==='auto'?(kg===undefined?'unknown':'owner-weight'):'owner-selected',weightCategory:fromWeight,conflict:d.sizeCategory!=='auto'&&d.sizeCategory!=='unknown'&&fromWeight!=='unknown'&&category!==fromWeight,rigRecommendation:{profile:(d.bodyBuild==='unknown'?'otty':d.bodyBuild) as RigProfile,source:d.bodyBuild==='unknown'?'neutral':'owner-body-build'}} as const;
}
export type OwnerDetails={input:OwnerDetailsInput;derived:ReturnType<typeof deriveDetails>;confirmedAt:string;source:'owner-reported';referenceRevision:string};
export type ObservationRecord={data:PhotoObservations;referenceRevision:string;createdAt:string;provider:string;model:string;promptVersion:string};
