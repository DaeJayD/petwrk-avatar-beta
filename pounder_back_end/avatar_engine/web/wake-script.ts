import { wakeCameraStart, wakeFrames } from './furnishing-room';
import { wakeHandoffScale } from './welcome-timing';

export function wakeProgression(source:string,{zoom,pan}:{zoom:number;pan:number}) {
  function replace(anchor:string,value:string) {
    if(!source.includes(anchor))throw new Error(`Could not wire Wake Up at ${anchor}.`);
    source=source.replace(anchor,()=>value);
  }
  replace('    welcomeConsumed: boolean,',`    wakePlayed: boolean,
    wakeTime: number,
    wakeQueued: string?,
    welcomeConsumed: boolean,`);
  replace('welcomeConsumed = false,',`wakePlayed = false, wakeTime = -1, wakeQueued = nil,
        welcomeConsumed = false,`);
  const helpers=`local function advanceWake(room: Room, model: ViewModel, delta: number): boolean
    if not room.wakePlayed then
        local visit = model:getNumber('welcomeVisit')
        if visit and visit.value == 2 then
            room.wakePlayed = true
            visit.value = 1
            if not room.welcomeConsumed and room.screen == 'room' and room.busy == 0 and room.furnishingPhase == 0 then
                room.wakeTime = 0
                setWelcomeLens(room, model, ${zoom}, ${pan})
                number(model, 'wakePhase', 1)
                animate(model, if furnishingReady(model) and furnishingState(model) == 2 then 'wake-item' else 'wake-rug')
                return true
            end
            number(model, 'wakeShown', 1)
        end
    end
    if room.wakeTime < 0 then return false end
    if room.wakeTime == 0 then number(model, 'wakeShown', 1) end
    room.wakeTime += delta
    local frame = room.wakeTime * 60
    local handoff = smoothStep((frame - ${wakeCameraStart}) / ${wakeFrames-wakeCameraStart})
    setWelcomeLens(room, model, ${zoom} + (${wakeHandoffScale} - ${zoom}) * handoff, ${pan} * (1 - handoff))
    if room.wakeTime >= ${wakeFrames/60+.06} then
        room.wakeTime = -1
        number(model, 'wakePhase', 0)
        animate(model, '')
        local requested = room.wakeQueued
        if requested then
            room.wakeQueued = nil
            stopWelcome(room, model)
            local command = model:getString('command')
            if command then command.value = requested end
        end
    elseif room.wakeTime >= 0.65 and room.wakeTime - delta < 0.65 then
        number(model, 'wakePhase', 2)
    end
    return true
end

local function queueWakeTouch(room: Room, x: number, y: number): boolean
    if room.wakeTime < 0 or x < 115 or x > 365 or y < 150 or y > 416 then return false end
    if room.wakeQueued == nil then room.wakeQueued = 'pet-center' end
    return true
end

`;
  replace('local function canPet(room: Room): boolean',helpers+'local function canPet(room: Room): boolean');
  replace("and room.furnishingPhase == 0 and room.petPointerId == nil","and room.furnishingPhase == 0 and room.wakeTime < 0 and room.petPointerId == nil");
  replace('    if queuePetDuringFurnishing(room, x, y) then return true end',
    '    if queueWakeTouch(room, x, y) or queuePetDuringFurnishing(room, x, y) then return true end');
  replace("            elseif verb == 'tap' then",`            elseif verb == 'tap' then
                queueWakeTouch(room, x, y)`);
  const choose='local function choose(room: Room, model: ViewModel, command: string)';
  replace(choose,`${choose}
    if room.wakeTime >= 0 then
        if room.wakeQueued == nil then room.wakeQueued = command end
        return
    end`);
  replace('    advanceWelcome(room, model, delta)','    if not advanceWake(room, model, delta) then advanceWelcome(room, model, delta) end');
  return source;
}
