import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const event = 'PETWRK_SAVED_ROOM';
const numbers = { full:100, energy:100, xp:99, level:10000, points:100000, streak:10000 } as const;
const flags = ['complete', 'missed', 'bandanaOwned', 'bandanaEquipped'] as const;
export type CareProgress = Record<keyof typeof numbers, number> & Record<typeof flags[number], boolean>;
const careFields=[...Object.keys(numbers),...flags] as (keyof CareProgress)[];
const snapshotArguments=[...Object.keys(numbers).map(key=>`room.${key}`),...flags.map(key=>`if room.${key} then 1 else 0`)];
const snapshotFormat=careFields.map(()=>'%d').join(' ');
export const encodeCare=(progress:CareProgress)=>careFields.map(key=>Number(progress[key])).join(' ');

export function careFromLine(line:string):CareProgress | undefined {
  if(!line.startsWith(`${event} `))return;
  const parts=line.trim().split(' ').slice(1);
  const values=parts.map(value=>/^\d+$/.test(value)?Number(value):NaN);
  const numeric=Object.entries(numbers);
  if(values.length!==numeric.length+flags.length||numeric.some(([,max],i)=>!Number.isSafeInteger(values[i])||values[i]>max)||
    values.slice(numeric.length).some(value=>value!==0&&value!==1))return;
  return Object.fromEntries([...numeric.map(([key],i)=>[key,values[i]]),
    ...flags.map((key,i)=>[key,values[numeric.length+i]===1])]) as CareProgress;
}

export function savedProgression(source:string, progress?:CareProgress):string {
  const init='        reset(room, model)\n        sync(room, model)';
  const settled='if room.busy == 0 then number(model, \'propY\', 0) end';
  const dispatch='        choose(room, model, command)\n        sync(room, model)';
  if([init,settled,dispatch].some(anchor=>!source.includes(anchor)))throw new Error('The reference room progression script changed.');
  const publish=`print(string.format('${event} ${snapshotFormat}', ${snapshotArguments.join(', ')}))`;
  const restore=progress?careFields.map(key=>`        room.${key} = ${progress[key]}`).join('\n')+'\n':'';
  return source.replace(init,`        reset(room, model)\n${restore}        sync(room, model)`)
    .replace(settled,`if room.busy == 0 then\n            number(model, 'propY', 0)\n            ${publish}\n        end`)
    .replace(dispatch,`${dispatch}\n        if command == 'reset' or command == 'miss' or command == 'bandana' then\n            ${publish}\n        end`);
}

export function mobileProgression(source:string,reportNativeCare=false):string {
  const desktopEvent=`print(string.format('${event} ${snapshotFormat}', ${snapshotArguments.join(', ')}))`;
  const mobileEvent=`text(model, 'careSnapshot', string.format('${snapshotFormat}', ${snapshotArguments.join(', ')}))`
    +(reportNativeCare?`\n            ${desktopEvent}`:'');
  const beforeInit='local function init(room: Room, context: Context): boolean';
  const restoredCommand='        choose(room, model, command)';
  const numeric=Object.entries(numbers);
  const checks=numeric.map(([,max],i)=>`    if values[${i+1}] > ${max} then return end`);
  const flagChecks=flags.map((_,i)=>`    if values[${numeric.length+i+1}] > 1 then return end`);
  const restore=`local function restoreCare(room: Room, command: string)
    local values: {number} = {}
    for value in string.gmatch(string.sub(command, 9), "%d+") do
        table.insert(values, tonumber(value) or 0)
    end
    if #values ~= ${careFields.length} then return end
${checks.join('\n')}
${flagChecks.join('\n')}
${numeric.map(([key],i)=>`    room.${key} = values[${i+1}]`).join('\n')}
${flags.map((key,i)=>`    room.${key} = values[${numeric.length+i+1}] == 1`).join('\n')}
end

`;
  return savedProgression(source.replace(/\r\n/g,'\n')).replaceAll(desktopEvent,mobileEvent)
    .replace(beforeInit,restore+beforeInit)
    .replace(restoredCommand,`        if string.sub(command, 1, 8) == 'restore ' and not room.restored and room.busy == 0 then
            room.restored = true
            restoreCare(room, command)
        else
            choose(room, model, command)
        end`)
    .replace('    busy: number,','    busy: number,\n    restored: boolean,')
    .replace("screen = 'room', busy = 0, feedback", "screen = 'room', busy = 0, restored = false, feedback");
}

export async function prepareSavedRoom(original:string, project:string, progress?:CareProgress) {
  await mkdir(project,{recursive:true});
  await Promise.all([
    copyFile(path.join(original,'scene.rml'),path.join(project,'scene.rml')),
    copyFile(path.join(original,'rive.yaml'),path.join(project,'rive.yaml')),
    cp(path.join(original,'assets'),path.join(project,'assets'),{recursive:true}),
    readFile(path.join(original,'progression.luau'),'utf8').then(source=>
      writeFile(path.join(project,'progression.luau'),savedProgression(source.replace(/\r\n/g,'\n'),progress))),
  ]);
}
