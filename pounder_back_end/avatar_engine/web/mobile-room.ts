import { execFile } from 'node:child_process';
import { copyFile, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { mobileProgression, prepareSavedRoom } from './saved-room';
import { optimizeMobileWalk } from './mobile-walk';
import { authorSpeciesMotion, type RoomSpecies } from './species-room';
import { catLaserProgression } from './cat-laser-script';
import { authorPettingRoom } from './petting-room';
import { pettingProgression } from './petting-script';
import { authorFurnishingRoom } from './furnishing-room';
import { furnishingProgression } from './furnishing-script';
import { wakeProgression } from './wake-script';
import { alternateWalkProgression, authorOppositeWalk } from './walk-direction';
import { simplifyTurns, pruneHiddenTurns } from './turn-mesh';

const execute = promisify(execFile);
let mobileSigning: Promise<unknown>=Promise.resolve();
export class RoomSigningLimit extends Error {
  constructor(public readonly resetsAt:string){
    super('The Rive workspace has used its monthly signing allowance.');
    this.name='RoomSigningLimit';
  }
}

export async function buildMobileRoom(executable:string, original:string, project:string,
  replacement?:()=>Promise<string>, species?:RoomSpecies, sign=true, nativePreview=!sign) {
  const roomFile=path.join(project,'pets-room.riv');
  if(sign&&await stat(roomFile).then(file=>file.size>0).catch(()=>false))return roomFile;

  await prepareSavedRoom(original,project);
  const scene=path.join(project,'scene.rml');
  const script=path.join(project,'progression.luau');
  const contents=replacement?await replacement():await readFile(scene,'utf8');
  const document=new DOMParser().parseFromString(contents,'application/xml');
  optimizeMobileWalk(document,!replacement);
  const model=Array.from(document.getElementsByTagName('ViewModel')).find(node=>node.getAttribute('name')==='Pets Room demo');
  const instance=Array.from(model?.getElementsByTagName('ViewModelInstance')??[]).find(node=>node.getAttribute('id')===model?.getAttribute('defaultInstanceId'));
  if(!model||!instance)throw new Error('Pets Room view model is missing.');
  const highestId=Array.from(document.getElementsByTagName('*')).reduce((highest,node)=>
    Math.max(highest,Number(node.getAttribute('id')?.match(/^0:(\d+)$/)?.[1]??0)),0);
  const id=`0:${highestId+1}`;
  const snapshot=document.createElement('ViewModelPropertyString');
  snapshot.setAttribute('id',id);
  snapshot.setAttribute('name','careSnapshot');
  model.appendChild(snapshot);
  const initial=document.createElement('ViewModelInstanceString');
  initial.setAttribute('viewModelPropertyId',id);
  initial.setAttribute('propertyValue','');
  instance.appendChild(initial);
  if(species){
    authorSpeciesMotion(document,species);
    simplifyTurns(document,species);
  }
  const pettingRig=species?authorPettingRoom(document,species):undefined;
  const wakeCamera=species?authorFurnishingRoom(document,species):undefined;
  if(species){
    authorOppositeWalk(document);
    pruneHiddenTurns(document);
  }
  await writeFile(scene,new XMLSerializer().serializeToString(document));
  const baseScript=mobileProgression(await readFile(path.join(original,'progression.luau'),'utf8'),nativePreview);
  const mobileScript=species?alternateWalkProgression(baseScript):baseScript;
  const actions=species==='cat'?catLaserProgression(mobileScript):mobileScript;
  const motion=pettingRig?pettingProgression(actions,pettingRig,species==='cat',nativePreview):actions;
  await writeFile(script,species&&wakeCamera?wakeProgression(furnishingProgression(motion,species,nativePreview),wakeCamera):motion);

  const options={cwd:project,windowsHide:true,timeout:180_000,maxBuffer:4e6};
  const verified=await execute(executable,['.','--verify'],options);
  const inspected=await execute(executable,['inspect','.','--summary'],options);
  await writeFile(path.join(project,'inspect.json'),inspected.stdout);
  const summary=JSON.parse(inspected.stdout);
  if(summary.problems?.length||!summary.artboards?.some((artboard:{name:string})=>artboard.name==='Pets Room')){
    throw new Error('The mobile Pets Room failed native inspection.');
  }
  await writeFile(path.join(project,'verify.log'),verified.stdout+verified.stderr);
  if(!sign)return scene;
  return signMobileRoom(executable, project);
}

export async function signMobileRoom(executable:string, project:string) {
  const roomFile=path.join(project,'pets-room.riv');
  const options={cwd:project,windowsHide:true,timeout:180_000,maxBuffer:4e6};
  const publish=()=>execute(executable,['.','--publish=local','--format=json'],options).catch(error=>{
    if(error?.code!==9)throw error;
    const denied=JSON.parse(String(error.stdout).trim().split(/\r?\n/).at(-1)??'{}');
    throw new RoomSigningLimit(denied.allowance?.resetsAt??'');
  });
  const signing=mobileSigning.then(publish);
  mobileSigning=signing.catch(()=>{});
  const published=await signing;
  const report=JSON.parse(published.stdout.trim().split(/\r?\n/).at(-1)??'{}');
  if(report.success!==true||typeof report.data?.riv!=='string')throw new Error('Rive could not sign the mobile room.');
  const temporary=roomFile+'.tmp';
  await copyFile(path.resolve(project,report.data.riv),temporary);
  await rename(temporary,roomFile);
  return roomFile;
}
