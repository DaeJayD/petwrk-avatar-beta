/** The existing Play state owns the timeline and the care transaction. */
export function catLaserProgression(source:string):string {
  const replace=(input:string,anchor:string,replacement:string)=>{
    if(!input.includes(anchor))throw new Error(`Could not wire laser play at ${anchor}.`);
    return input.replace(anchor,()=>replacement);
  };
  let script=replace(source,'    restored: boolean,',`    restored: boolean,
    laserTime: number,
    laserX: number,
    laserY: number,
    laserStart: number,
    laserTravel: number,
    laserTakeoff: number,
    laserAimX: number,
    queuedX: number?,
    queuedY: number?,`);
  script=replace(script,'restored = false, feedback',`restored = false,
        laserTime = -1, laserX = 0, laserY = 0, laserStart = 0, laserTravel = 0, laserAimX = 252,
        laserTakeoff = 0, queuedX = nil, queuedY = nil, feedback`);
  script=replace(script,'local function reset(room: Room, model: ViewModel)',`local function stopLaser(room: Room, model: ViewModel)
    room.laserTime, room.laserTravel = -1, 0
    room.queuedX, room.queuedY = nil, nil
    number(model, 'laserActive', 0)
    number(model, 'laserVisible', 0)
    number(model, 'laserTravelX', 0)
    number(model, 'laserGazeX', 0)
    number(model, 'laserGazeY', 0)
end

local function reset(room: Room, model: ViewModel)
    stopLaser(room, model)`);
  script=replace(script,"play = 'Nice catch! Energy -5.'","play = 'Pet spotted the laser. Tap the floor.'");
  script=replace(script,'    room.energy -= cost',`    room.energy -= cost

    if action == 'play' then
        room.laserTime, room.laserX, room.laserY = 0, 252, 423
        room.laserStart, room.laserTravel, room.laserTakeoff = -36, 0, -36
        room.laserAimX = room.laserX
        room.queuedX, room.queuedY = nil, nil
        number(model, 'laserX', room.laserX)
        number(model, 'laserY', room.laserY)
    end`);
  const helpers=`local function ease(from: number, to: number, ratio: number): number
    local t = math.clamp(ratio, 0, 1)
    return from + (to - from) * t * t * (3 - 2 * t)
end

local function moveDot(room: Room, model: ViewModel, x: number, y: number)
    room.laserX, room.laserY = math.clamp(x, 238, 314), math.clamp(y, 421, 430)
    number(model, 'laserX', room.laserX)
    number(model, 'laserY', room.laserY)
end

local function advanceLaser(room: Room, model: ViewModel, delta: number)
    if room.laserTime < 0 then return end
    local previous = room.laserTime * 60
    room.laserTime += delta
    local frame = room.laserTime * 60
    if previous < 28 and frame >= 28 then number(model, 'laserActive', 1) end
    if previous < 204 and frame >= 204 then number(model, 'laserActive', 0) end
    local second = frame >= 158
    local stalk, launch, contact = if second then 176 else 74, if second then 214 else 118, if second then 232 else 136
    local load = if second then 204 else 108
    local settle = if second then 253 else 158
    local pawX = model:getNumber('laserLandingOffset')
    local catchX = (room.laserX - 195) / 1.2 - (if pawX then pawX.value else 44)

    if previous < 158 and frame >= 158 then
        room.laserStart = room.laserTravel
        if room.queuedX and room.queuedY then
            moveDot(room, model, room.queuedX, room.queuedY)
        else
            moveDot(room, model, if room.laserX < 275 then 306 else 246, 425)
        end
        room.queuedX, room.queuedY = nil, nil
        room.laserAimX = room.laserX
        catchX = (room.laserX - 195) / 1.2 - (if pawX then pawX.value else 44)
    end

    local travel = room.laserTravel
    if frame < 48 then
        travel = ease(0, room.laserStart, (frame - 28) / 20)
    elseif frame < load then
        room.laserAimX += (room.laserX - room.laserAimX) * (1 - math.exp(-delta * 17))
        local aim = catchX + (room.laserAimX - room.laserX) / 1.2
        travel = ease(room.laserStart, aim - 17, (frame - stalk) / (load - stalk))
    elseif frame < launch then
        travel = room.laserTakeoff
    elseif frame < contact then
        travel = ease(room.laserTakeoff, catchX, (frame - launch) / (contact - launch))
    elseif frame < settle then
        travel = catchX
    elseif frame >= 253 then
        travel = ease(catchX, 0, (frame - 253) / 21)
    end
    if frame < launch then room.laserTakeoff = travel end
    room.laserTravel = travel
    number(model, 'laserTravelX', travel)
    local look = ease(0, 1, (frame - (if second then 158 else 48)) / 6)
        * ease(0, 1, (settle - frame) / 12)
    local offset = room.laserAimX - (195 + travel * 1.2)
    number(model, 'laserGazeX', math.clamp((offset - 64) / 23, -1.65, 1.65) * look)
    number(model, 'laserGazeY', (1.5 + (room.laserY - 425) * 0.05) * look)
    local opacity = if frame < 28 then 0 elseif frame < contact then ease(0, 1, (frame - (if second then 158 else 28)) / 8)
        else 1 - ease(0, 1, (frame - contact) / 8)
    number(model, 'laserVisible', opacity)
    if previous < 244 and frame >= 244 and room.feedback == 'Pet spotted the laser. Tap the floor.' then
        room.feedback = 'Caught the dot! Energy -5.'
        text(model, 'feedback', room.feedback)
    end
    if frame >= 274 then stopLaser(room, model) end
end

`;
  script=replace(script,'local function choose(room: Room, model: ViewModel, command: string)',helpers+
    `local function choose(room: Room, model: ViewModel, command: string)
    if string.sub(command, 1, 6) == 'laser ' then
        local x, y = string.match(command, '^laser (%d+) (%d+)$')
        local targetX, targetY = tonumber(x), tonumber(y)
        local frame = room.laserTime * 60
        if targetX and targetY and room.screen == 'room' and frame >= 28 and frame < 204 then
            if frame >= 108 and frame < 158 then
                room.queuedX, room.queuedY = targetX, targetY
            else
                moveDot(room, model, targetX, targetY)
            end
        end
        return
    end`);
  return replace(script,'    local pending = model:getString(\'command\')',`    advanceLaser(room, model, delta)
    local pending = model:getString('command')`);
}
