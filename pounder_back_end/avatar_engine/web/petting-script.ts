const bondAward = 5;
import { idleDefaults, idleFields, idleHelpers } from './idle-script';
import { welcomeMilestones, welcomePivot, welcomeScales, welcomeSeconds } from './welcome-timing';

type Zone = {x:number;y:number;rx:number;ry:number;head:boolean};
type PettingRig = {zones:Zone[];scaleX:number;scaleY:number;screenPivotY:number};

export function pettingProgression(source:string,{zones,scaleX,scaleY,screenPivotY}:PettingRig,cat:boolean,native:boolean):string {
  function replace(anchor:string,replacement:string) {
    if(!source.includes(anchor))throw new Error(`Could not wire petting at ${anchor}.`);
    source=source.replace(anchor,()=>replacement);
  }
  replace('    restored: boolean,',`    restored: boolean,
    ${idleFields}
    petClock: number,
    petPointerId: number?,
    petX: number,
    petY: number,
    petLast: number,
    petDistance: number,
    petMotionTime: number,
    petTarget: number,
    petPose: number,
    petPoseVelocity: number,
    petLeanX: number,
    petLeanY: number,
    petLeanVelocityX: number,
    petLeanVelocityY: number,
    petGaze: number,
    petSlop: number,
    petTap: number,
    bondSeen: number,
    welcomeConsumed: boolean,
    welcomeStage: number,
    welcomeElapsed: number,
    welcomeZoom: number,
    welcomePan: number,
    welcomeStartZoom: number,
    petSequence: number,`);
  replace('restored = false,',`restored = false,
        ${idleDefaults}
        petClock = 0, petPointerId = nil, petX = 0, petY = 0, petLast = 0,
        petDistance = 0, petMotionTime = 0, petTarget = 0, petPose = 0,
        petPoseVelocity = 0, petLeanX = 0, petLeanY = 0, petLeanVelocityX = 0, petLeanVelocityY = 0,
        petGaze = 0, petSlop = 8, petTap = 0, bondSeen = -1, petSequence = 0,
        welcomeConsumed = false, welcomeStage = 0, welcomeElapsed = 0, welcomeZoom = 1,
        welcomePan = 0, welcomeStartZoom = 1,`);
  const laserPointer=cat&&native?`
    local x, y = event.position.x, event.position.y
    local frame = room.laserTime * 60
    if frame >= 28 and frame < 204 and x >= 24 and x <= 366 and y >= 388 and y <= 444 then
        local command = room.model and room.model:getString('command')
        if command and command.value == '' then
            command.value = string.format('laser %d %d', math.round(x), math.round(y))
            event:hit()
            return
        end
    end`:'';
  const helpers=`
local petZones = {${zones.map(zone=>`{x=${zone.x.toFixed(4)}, y=${zone.y.toFixed(4)}, rx=${zone.rx.toFixed(4)}, ry=${zone.ry.toFixed(4)}, head=${zone.head}}`).join(', ')}}
local isCat = ${cat}
local petAnchor = petZones[2]
local welcomeSeconds = {${welcomeSeconds.join(', ')}}
local welcomeScale = {${welcomeScales.join(', ')}}
local welcomeX, welcomeY = ${welcomePivot.x}, ${screenPivotY}
local function bondPoints(model: ViewModel): number
    local field = model:getNumber('bondPoints')
    return if field then math.max(0, math.floor(field.value)) else 0
end

local function bondStage(points: number): number
    return if points >= ${welcomeMilestones.companions} then 3 elseif points >= ${welcomeMilestones.comfortable} then 2 else 1
end

local function stopWelcome(room: Room, model: ViewModel)
    if not room.welcomeConsumed or room.welcomeStage ~= 0 then
        room.welcomeStartZoom, room.welcomeElapsed = room.welcomeZoom, 0
    end
    room.welcomeConsumed = true
    if room.welcomeStage ~= 0 then
        room.welcomeStage = 0
        number(model, 'welcomeStage', 0)
    end
end

local function smoothStep(input: number): number
    local t = math.clamp(input, 0, 1)
    return t * t * (3 - 2 * t)
end

local function setWelcomeLens(room: Room, model: ViewModel, zoom: number, pan: number)
    if zoom ~= room.welcomeZoom then
        room.welcomeZoom = zoom
        number(model, 'welcomeZoom', zoom)
    end
    if pan ~= room.welcomePan then
        room.welcomePan = pan
        number(model, 'welcomeCameraY', ${welcomePivot.y} + pan)
    end
end

local function advanceWelcome(room: Room, model: ViewModel, delta: number)
    if not room.welcomeConsumed then
        local visit = model:getNumber('welcomeVisit')
        if visit and visit.value == 1 then
            room.welcomeConsumed = true
            if room.screen == 'room' and room.busy == 0 and room.petPointerId == nil and room.petTap == 0 then
                room.welcomeStage = bondStage(bondPoints(model))
                room.welcomeStartZoom = room.welcomeZoom
                number(model, 'welcomeStage', room.welcomeStage)
            end
        end
    end
    local zoom, pan = room.welcomeZoom, room.welcomePan
    if room.welcomeStage > 0 then
        local stage = room.welcomeStage
        local duration = welcomeSeconds[stage]
        room.welcomeElapsed += delta
        local time = room.welcomeElapsed
        local open = smoothStep((time - 0.11) / 0.52)
        local close = smoothStep((duration - time) / 0.49)
        local start = room.welcomeStartZoom
        if start < 0.99 then
            -- The wake pose already established the wide camera. Hold that
            -- frame through the greeting and close in only on the settle.
            zoom = 1 - (1 - start) * close
        else
            zoom = 1 - (1 - welcomeScale[stage]) * open * close
        end
        if time >= duration then stopWelcome(room, model) end
    elseif zoom < 1 or pan ~= 0 then
        -- Interrupted greetings and queued care both start from the last
        -- visible lens instead of jumping a third of the distance at once.
        room.welcomeElapsed += delta
        zoom = 1 - (1 - room.welcomeStartZoom) * (1 - smoothStep(room.welcomeElapsed / 0.32))
        pan *= math.exp(-delta * 23)
        if math.abs(pan) < 0.01 then pan = 0 end
    end
    setWelcomeLens(room, model, zoom, pan)
end

local function portraitPoint(room: Room, x: number, y: number): (number, number)
    return welcomeX + (x - welcomeX) / room.welcomeZoom, welcomeY + (y - welcomeY - room.welcomePan) / room.welcomeZoom
end

local function syncBond(room: Room, model: ViewModel)
    local points = bondPoints(model)
    if room.bondSeen == points then return end
    room.bondSeen = points
    local stage = bondStage(points)
    local title = if stage == 3 then 'Close companions' elseif stage == 2 then 'Comfortable'
        else 'Getting to know you'
    local detail = if points >= 50 then string.format('%d Bond', points)
        elseif points >= 20 then string.format('%d / 50 Bond · New greeting', points)
        else string.format('%d / 20 Bond · Relaxed pose', points)
    text(model, 'bondLabel', 'Bond · ' .. title)
    text(model, 'bondDetail', detail)
    local progress = if points >= 20 then (points - 20) / 30 else points / 20
    number(model, 'bondBar', 308 * math.clamp(progress, 0, 1))
    number(model, 'bondGreetingY', if points >= 50 then 0 else 1000)
end

local function awardBond(room: Room, model: ViewModel)
    room.petSequence += 1
    local session = model:getString('bondSession')
    if session and session.value ~= '' then
        local award = session.value .. ':' .. tostring(room.petSequence)
        text(model, 'bondAward', award)
        print('PETWRK_BOND ' .. award)
    end
    number(model, 'bondPoints', bondPoints(model) + ${bondAward})
    room.feedback = 'Bond +${bondAward}'
    text(model, 'feedback', room.feedback)
    syncBond(room, model)
end

local function onPet(room: Room, x: number, y: number): boolean
    if x < 25 or x > 363 or y < 110 or y >= 412 then return false end
    x, y = portraitPoint(room, x, y)
    for _, zone in ipairs(petZones) do
        local dx = (x - zone.x - (if zone.head then room.petLeanX * ${scaleX.toFixed(4)} else 0)) / zone.rx
        local dy = (y - zone.y - (if zone.head then room.petLeanY * ${scaleY.toFixed(4)} else 0)) / zone.ry
        if dx * dx + dy * dy <= 1 then return true end
    end
    return false
end

local function canPet(room: Room): boolean
    return room.screen == 'room' and room.busy == 0 and room.petPointerId == nil
end

local function petAt(room: Room, x: number, y: number)
    if room.model then stopWelcome(room, room.model) end
    room.petX, room.petY, room.petTap, room.petTarget = x, y, 0.64, 0.72
end

local function petDown(room: Room, pointer: number, x: number, y: number, slop: number): boolean
    if not canPet(room) or not onPet(room, x, y) then return false end
    if room.model then stopWelcome(room, room.model) end
    room.petPointerId, room.petX, room.petY = pointer, x, y
    room.petLast, room.petDistance, room.petMotionTime = room.petClock, 0, 0
    room.petTap, room.petTarget = 0, 0.36
    room.petSlop = slop
    return true
end

local function petEnd(room: Room, pointer: number, x: number, y: number, cancelled: boolean): boolean
    if room.petPointerId ~= pointer then return false end
    room.petPointerId, room.petTarget = nil, 0
    local model = room.model
    if model and not cancelled and onPet(room, x, y) then
        if room.petDistance >= room.petSlop and room.petMotionTime >= 0.6 then
            awardBond(room, model)
        elseif room.petDistance < room.petSlop and room.petClock - room.petLast < 0.35 then
            petAt(room, x, y)
        end
    end
    return true
end

local function petMove(room: Room, pointer: number, x: number, y: number): boolean
    if room.petPointerId ~= pointer then return false end
    if not onPet(room, x, y) then return petEnd(room, pointer, x, y, true) end
    local dx, dy = x - room.petX, y - room.petY
    local distance = math.sqrt(dx * dx + dy * dy)
    if distance < 1 then return true end
    local elapsed = room.petClock - room.petLast
    room.petLast, room.petX, room.petY = room.petClock, x, y
    room.petDistance += math.min(distance, 20)
    if room.petDistance >= room.petSlop then
        if elapsed <= 0.18 then room.petMotionTime += math.min(elapsed, 0.065) end
        local speed = distance / math.max(elapsed, 1 / 60)
        room.petTarget = 0.48 + math.min(speed, 380) * 0.00064
    end
    return true
end

local function petPointerDown(room: Room, event: PointerEvent)
    if petDown(room, event.id, event.position.x, event.position.y, 8) then event:hit() end
end

local function petPointerMove(room: Room, event: PointerEvent)
    if room.petPointerId == nil then
        local x, y = event.position.x, event.position.y
        if x >= 20 and x <= 370 and y >= 105 and y <= 467 then
            room.idleAim = math.clamp((x - petAnchor.x) / (petAnchor.rx * 1.4), -1, 1)
            room.idleFocus = 0.85
        else
            room.idleFocus = 0
        end
    end
    if petMove(room, event.id, event.position.x, event.position.y) then event:hit() end
end

local function petPointerUp(room: Room, event: PointerEvent)${laserPointer}
    if petEnd(room, event.id, event.position.x, event.position.y, false) then event:hit() end
end

local function petPointerExit(room: Room, event: PointerEvent)
    room.idleFocus = 0
    if petEnd(room, event.id, event.position.x, event.position.y, true) then event:hit() end
end

-- A critically damped response eases in and settles without a wobble.
-- Keeping the previous velocity also softens a sudden change of touch position.
local function settle(current: number, velocity: number, desired: number,
    rate: number, delta: number, decay: number): (number, number)
    local offset = current - desired
    if math.abs(offset) < 0.002 and math.abs(velocity) < 0.02 then return desired, 0 end
    local blend = velocity + rate * offset
    return desired + (offset + blend * delta) * decay, (velocity - rate * blend * delta) * decay
end

local function advancePetting(room: Room, model: ViewModel, delta: number)
    room.petClock += delta
    local input = model:getString('petPointer')
    if input and input.value ~= '' then
        local message = input.value
        input.value = ''
        local verb, px, py, threshold = string.match(message, '^(%a+) ([%d.%-]+) ([%d.%-]+) ([%d.%-]+)$')
        local x, y = tonumber(px), tonumber(py)
        if message == 'cancel' then
            local pointer = room.petPointerId
            if pointer ~= nil then petEnd(room, pointer, 0, 0, true) end
        elseif x and y then
            if verb == 'down' then petDown(room, -1, x, y, math.clamp(tonumber(threshold) or 8, 4, 30))
            elseif verb == 'move' then petMove(room, -1, x, y)
            elseif verb == 'up' then petEnd(room, -1, x, y, false)
            elseif verb == 'tap' then
                if room.petPointerId == -1 then petEnd(room, -1, x, y, false)
                elseif canPet(room) and onPet(room, x, y) then petAt(room, x, y) end
            end
        end
    end
    if room.petTap > 0 then
        room.petTap = math.max(0, room.petTap - delta)
        if room.petTap == 0 then room.petTarget = 0 end
    elseif room.petPointerId ~= nil and room.petClock - room.petLast > 0.20 then
        room.petTarget = 0.20 + (room.petTarget - 0.20) * math.exp(-delta * 3)
    end
    local target = math.min(1, room.petTarget * (if bondStage(bondPoints(model)) >= 2 then 1.12 else 1))
    local petX, petY = portraitPoint(room, room.petX, room.petY)
    local side = math.clamp((petX - petAnchor.x) / petAnchor.rx, -1, 1)
    local x = side * target * (if isCat then 7.1 else 6.4)
    local y = math.clamp((petY - petAnchor.y) / petAnchor.ry, -1, 1) * target * 5.4
    local rate = if target == 0 then 6.5 elseif isCat then 8.4 else 9.2
    local decay = math.exp(-delta * rate)
    local pose, poseVelocity = settle(room.petPose, room.petPoseVelocity, target, rate, delta, decay)
    local leanX, velocityX = settle(room.petLeanX, room.petLeanVelocityX, x, rate, delta, decay)
    local leanY, velocityY = settle(room.petLeanY, room.petLeanVelocityY, y, rate, delta, decay)
    if pose ~= room.petPose then number(model, 'petPose', pose) end
    if leanX ~= room.petLeanX then
        number(model, 'petLeanX', leanX)
        number(model, 'petTilt', leanX * (if isCat then 0.023 else 0.019))
    end
    if leanY ~= room.petLeanY then number(model, 'petLeanY', leanY) end
    -- The eyes find the hand before the head follows.
    local gazeTarget = side * target * 1.45
    local gazeDifference = gazeTarget - room.petGaze
    if gazeDifference ~= 0 then
        room.petGaze = if math.abs(gazeDifference) < 0.002 then gazeTarget
            else room.petGaze + gazeDifference * (1 - math.exp(-delta * 12))
        number(model, 'petGazeX', room.petGaze)
    end
    room.petPose, room.petLeanX, room.petLeanY = pose, leanX, leanY
    room.petPoseVelocity, room.petLeanVelocityX, room.petLeanVelocityY = poseVelocity, velocityX, velocityY
    local active = if room.petPointerId ~= nil or room.petTap > 0 or room.petPose >= 0.035 then 1 else 0
    local state = model:getNumber('pettingActive')
    if state and state.value ~= active then state.value = active end
    syncBond(room, model)
end

`;
  const choose='local function choose(room: Room, model: ViewModel, command: string)';
  replace(choose,helpers+idleHelpers+`\n${choose}
    stopWelcome(room, model)
    if command == 'pet-center' then
        if canPet(room) then
            local zone = petZones[1]
            petAt(room, welcomeX + (zone.x - welcomeX) * room.welcomeZoom,
                welcomeY + room.welcomePan + (zone.y - welcomeY) * room.welcomeZoom)
        end
        return
    end
    if room.petPointerId ~= nil then return end
    room.petTap, room.petTarget = 0, 0
    if command == 'bond-greet' then
        if room.screen == 'progress' and room.busy == 0 and bondPoints(model) >= 50 then
            room.screen, room.busy = 'room', 2.55
            room.feedback = if isCat then 'Pet is glad to see you.' else 'Pet saved a special greeting for you.'
            animate(model, command)
        end
        return
    end`);
  replace("    local pending = model:getString('command')",`    advancePetting(room, model, delta)
    local pending = model:getString('command')`);
  replace('    end\n    return true\nend\n\nlocal function draw',`    end
    advanceWelcome(room, model, delta)
    advanceIdle(room, model, delta)
    return true
end

local function draw`);
  replace('        init = init, advance = advance, draw = draw,',`        init = init, advance = advance, draw = draw,
        pointerDown = petPointerDown, pointerMove = petPointerMove,
        pointerUp = petPointerUp, pointerExit = petPointerExit,`);
  return source;
}
