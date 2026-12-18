import { furnishingFrames } from './furnishing-room';
const furnishingLevel = 4;
import type { RoomSpecies } from './species-room';

export function furnishingProgression(source:string,species:RoomSpecies,nativeSave:boolean) {
  function replace(anchor:string,value:string) {
    if(!source.includes(anchor))throw new Error(`Could not wire furnishings at ${anchor}.`);
    source=source.replace(anchor,()=>value);
  }
  replace('    welcomeConsumed: boolean,',`    welcomeConsumed: boolean,
    furnishingPhase: number,
    furnishingTime: number,
    furnishingSequence: number,
    furnishingQueued: string?,
    furnishingUi: string,`);
  replace('welcomeConsumed = false,',`furnishingPhase = 0, furnishingTime = 0, furnishingSequence = 0,
        furnishingQueued = nil, furnishingUi = '',
        welcomeConsumed = false,`);
  const helpers=`local furnishingTargetY = ${species==='cat'?334:404}
local localFurnishing = ${nativeSave}
local function furnishingState(model: ViewModel): number
    local state = model:getNumber('furnishingState')
    return if state then state.value else 0
end

local function furnishingReady(model: ViewModel): boolean
    local ready = model:getNumber('furnishingReady')
    return localFurnishing or (ready ~= nil and ready.value == 1)
end

local function syncFurnishing(room: Room, model: ViewModel)
    local request = model:getString('furnishingRequest')
    local pending = request ~= nil and request.value ~= ''
    local ready = furnishingReady(model)
    local state = furnishingState(model)
    local equipped = ready and state == 2
    local available = ready and not pending and (state ~= 0 or room.level >= ${furnishingLevel})
    local inRoom = room.screen == 'room'
    local canUse = inRoom and equipped and room.busy == 0 and room.furnishingPhase == 0
    local status = if not ready then 'Loading…' elseif pending then 'Saving…' elseif state == 2 then 'Equipped'
        elseif state == 1 then 'Unlocked' elseif available then 'Ready to unlock' else 'Unlocks at Level ${furnishingLevel}'
    local key = status .. tostring(canUse)
    if room.furnishingUi ~= key then
        room.furnishingUi = key
        text(model, 'bedStatus', status)
        text(model, 'furnishingActionLabel', if state == 2 then 'Unequip' elseif state == 1 then 'Equip' else 'Unlock')
        number(model, 'furnishingActionY', if available then 0 else 1000)
        number(model, 'furnishingOpacity', if equipped then 1 else 0)
        number(model, 'furnishingHitY', if canUse then 0 else 1000)
    end
end

local function toggleFurnishing(room: Room, model: ViewModel)
    if room.screen ~= 'rewards' or not furnishingReady(model) then return end
    local request = model:getString('furnishingRequest')
    if not request or request.value ~= '' then return end
    local state = furnishingState(model)
    if state == 0 and room.level < ${furnishingLevel} then return end
    local action = if state == 0 then 'unlock' elseif state == 1 then 'equip' else 'unequip'
    if localFurnishing then
        number(model, 'furnishingState', if state == 1 then 2 else 1)
        room.furnishingSequence += 1
        print(string.format('PETWRK_FURNISHING %s %d %d', action, room.level, room.furnishingSequence))
    else
        request.value = action .. ' ' .. tostring(room.level)
    end
end

local function queuePetDuringFurnishing(room: Room, x: number, y: number): boolean
    if room.furnishingPhase == 0 or x < 105 or x > 365 or y < 152 or y > 411 then return false end
    if x > 289 and math.abs(y - furnishingTargetY) < 25 then return false end
    if room.furnishingQueued == nil then room.furnishingQueued = 'pet-center' end
    return true
end

`;
  replace('local function canPet(room: Room): boolean',helpers+'local function canPet(room: Room): boolean');
  replace("return room.screen == 'room' and room.busy == 0 and room.petPointerId == nil",
    "return room.screen == 'room' and room.busy == 0 and room.furnishingPhase == 0 and room.petPointerId == nil");
  replace('local function petDown(room: Room, pointer: number, x: number, y: number, slop: number): boolean',`local function petDown(room: Room, pointer: number, x: number, y: number, slop: number): boolean
    if queuePetDuringFurnishing(room, x, y) then return true end`);
  replace("            elseif verb == 'tap' then",`            elseif verb == 'tap' then
                if room.furnishingPhase ~= 0 then queuePetDuringFurnishing(room, x, y) end`);
  const choose='local function choose(room: Room, model: ViewModel, command: string)';
  replace(choose,`${choose}
    if command == 'furnishing-use' then
        if room.screen == 'room' and furnishingReady(model) and furnishingState(model) == 2
            and room.busy == 0 and room.furnishingPhase == 0 and room.petPointerId == nil then
            stopWelcome(room, model)
            room.petTap, room.petTarget = 0, 0
            room.furnishingPhase, room.furnishingTime = 1, 0
            number(model, 'furnishingPhase', 1)
            animate(model, 'furnishing-arrive')
        end
        return
    elseif room.furnishingPhase ~= 0 then
        if room.furnishingQueued == nil then room.furnishingQueued = command end
        return
    elseif command == 'furnishing-toggle' then
        toggleFurnishing(room, model)
        return
    end`);
  replace('local function restoreCare(room: Room, command: string)',`local function advanceFurnishing(room: Room, model: ViewModel, delta: number)
    if room.furnishingPhase ~= 0 then
        room.furnishingTime += delta
        if room.furnishingPhase == 1 and room.furnishingTime >= ${furnishingFrames.arrive/60} then
            room.furnishingPhase, room.furnishingTime = 2, 0
            number(model, 'furnishingPhase', 2)
            room.feedback = '${species==='cat'?'Pet is watching the window.':'Pet settled into the bed.'}'
            text(model, 'feedback', room.feedback)
        elseif room.furnishingPhase == 2 and (room.furnishingTime >= 0.76 or room.furnishingQueued ~= nil) then
            room.furnishingPhase, room.furnishingTime = 3, 0
            number(model, 'furnishingPhase', 3)
            animate(model, 'furnishing-leave')
        elseif room.furnishingPhase == 3 and room.furnishingTime >= ${furnishingFrames.leave/60+.10} then
            room.furnishingPhase, room.furnishingTime = 0, 0
            number(model, 'furnishingPhase', 0)
            animate(model, '')
            local queued = room.furnishingQueued
            room.furnishingQueued = nil
            if queued then
                local pending = model:getString('command')
                if pending then pending.value = queued end
            end
        end
    end
    syncFurnishing(room, model)
end

local function restoreCare(room: Room, command: string)`);
  replace("    text(model, 'bedStatus', if room.level >= 4 then 'Unlocked at Level 4' else 'Unlocks at Level 4')",'');
  replace('    advanceWelcome(room, model, delta)','    advanceFurnishing(room, model, delta)\n    advanceWelcome(room, model, delta)');
  return source;
}
