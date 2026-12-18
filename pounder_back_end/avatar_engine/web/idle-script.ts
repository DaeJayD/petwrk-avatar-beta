// The room clock drives these offsets independently of the breathing loop.
// idleCue = ±1 starts a repeatable take for native frame review.
export const idleFields = `
    idleTime: number,
    idleDelay: number,
    idleSide: number,
    idleFocus: number,
    idleLook: number,
    idleAim: number,
    idleStrength: number,`;

export const idleDefaults = `
        idleTime = 0, idleDelay = 2.1, idleSide = 1, idleFocus = 0,
        idleLook = 0, idleAim = 0, idleStrength = 0,`;

export const idleHelpers = `
local function ramp(t: number, start: number, finish: number): number
    return smoothStep((t - start) / (finish - start))
end

local function pulse(t: number, start: number, peak: number, release: number, finish: number): number
    return ramp(t, start, peak) * (1 - ramp(t, release, finish))
end

local function earLift(model: ViewModel, side: string, amount: number, sign: number)
    local upright = model:getNumber('idle' .. side .. 'Tip')
    if upright then
        upright.value = -sign * amount * 0.19
    else
        local length = model:getNumber('idle' .. side .. 'Length')
        local fold = if length then length.value else 0.72
        number(model, 'idle' .. side .. 'Ear', sign * amount * 1.29)
        number(model, 'idle' .. side .. 'Fold', 1 - amount * (1 - fold))
    end
end

local function dogIdle(model: ViewModel, t: number, side: number, release: number, focus: number)
    local strength = 1 - ramp(release, 0, 0.90)
    local first = pulse(t, 0, 0.18, 0.73, 1.01)
    local second = pulse(t, 0.82, 1.12, 1.58, 1.84)
    local glance = side * (first - second * 0.84) * (1 - ramp(release, 0, 0.54))
    local turn = side * strength * (pulse(t, 0.09, 0.44, 0.76, 1.18)
        - pulse(t, 0.99, 1.36, 1.63, 2.04) * 0.85)
    local alert = pulse(t, 1.93, 2.20, 2.79, 3.37) * strength
    local near = (pulse(t, 1.93, 2.20, 2.79, 3.37) + 0.018 * pulse(t, 2.10, 2.22, 2.24, 2.41)) * (1 - ramp(release, 0.07, 0.93))
    local far = pulse(t, 2.00, 2.27, 2.75, 3.43) * (1 - ramp(release, 0.13, 1))
    local tail = pulse(t, 2.10, 2.36, 2.91, 3.48)
    number(model, 'idleEyesX', glance * 3.1 + focus * 2.5)
    number(model, 'idleEyesY', -0.85 * first * strength - alert * 0.55)
    number(model, 'idleHeadX', turn * 5.3 + focus * 2.6)
    number(model, 'idleHeadY', 1.9 * math.abs(turn) + 3.4 * alert)
    number(model, 'idleTurn', turn * 0.114 + side * alert * 0.032 + focus * 0.055)
    number(model, 'idleLids', 1 - pulse(t, 1.62, 1.72, 1.74, 1.86) * strength * 0.84)
    earLift(model, 'Near', near + math.abs(focus) * 0.13, 1)
    earLift(model, 'Far', far + math.abs(focus) * 0.08, -1)
    number(model, 'idleTail', tail * strength * math.sin((t - 2.1) * 14) * 0.18)
end

local function catIdle(model: ViewModel, t: number, release: number, focus: number)
    local strength = 1 - ramp(release, 0.04, 0.85)
    local paw = 1 - ramp(release, 0.14, 1)
    local notice = pulse(t, 0, 0.21, 0.46, 0.82) * strength
    local flick = pulse(t, 0.12, 0.23, 0.25, 0.46) - 0.29 * pulse(t, 0.32, 0.47, 0.49, 0.67)
    local lift = pulse(t, 0.41, 1.04, 3.10, 3.89) * strength
    local lick = (pulse(t, 1.03, 1.22, 1.28, 1.43) + pulse(t, 1.58, 1.78, 1.84, 2.02)) * (1 - ramp(release, 0, 0.27))
    local wipe = pulse(t, 2.10, 2.54, 2.60, 3.09) * strength
    local reach = pulse(t, 2.02, 2.39, 2.69, 3.15) * strength
    local relax = pulse(t, 0.69, 1.07, 2.96, 3.62) * (1 - ramp(release, 0, 0.59))
    local blink = pulse(t, 2.18, 2.43, 2.73, 3.23) * strength
    number(model, 'idleEyesX', notice * 2 + focus * 2.2 - 1.8 * lift)
    number(model, 'idleEyesY', lift * 1.8)
    local closed = smoothStep((relax + 0.07 * blink - 0.71) / 0.27)
    number(model, 'washClosed', closed)
    number(model, 'washOpen', 1 - closed)
    number(model, 'idleLids', 1 - 0.82 * relax - 0.07 * blink)
    number(model, 'idleNearEar', -0.25 * flick * strength - 0.14 * wipe)
    number(model, 'idleFarEar', 0.09 * notice + 0.12 * math.abs(focus))
    number(model, 'idleTurn', -0.135 * lift - 0.10 * wipe + 0.055 * focus)
    number(model, 'idleHeadX', -3.5 * lift + 2.2 * focus)
    number(model, 'idleHeadY', 7.5 * lift + 2.3 * lick - 3.2 * wipe)
    number(model, 'idleTail', 0.14 * math.sin(t * 4) * relax)
    local raised = pulse(t, 0.41, 1.04, 3.10, 3.89) * paw
    local arc = raised * (1 - paw) * 4
    number(model, 'washVisible', smoothStep(raised * 3))
    number(model, 'restingLeg', 1 - smoothStep(raised * 2))
    number(model, 'restingFoot', 1 - smoothStep(raised * 2))
    number(model, 'washX', -24 + 14 * raised - 15 * reach - 2 * wipe - 7 * arc)
    number(model, 'washY', 96 - 74 * raised - 3.3 * lick - 35 * wipe)
    number(model, 'washRoll', 0.19 * raised - 0.41 * reach - 0.12 * arc)
    number(model, 'lickReach', 0.01 + 1.03 * lick)
    number(model, 'lickVisible', smoothStep(lick * 3))
end

local function advanceIdle(room: Room, model: ViewModel, delta: number)
    local cue = model:getNumber('idleCue')
    local request = if cue then cue.value else 0
    if cue and request ~= 0 then cue.value = 0 end
    local available = room.screen == 'room' and room.busy == 0 and room.wakeTime < 0
        and room.welcomeStage == 0 and room.furnishingPhase == 0
        and room.petPointerId == nil and room.petTap == 0 and room.petPose < 0.035
    if not available then
        room.idleFocus, room.idleDelay = 0, 2.1
    end
    room.idleFocus = math.max(0, room.idleFocus - delta)
    local hover = room.idleFocus > 0
    local goal = if hover then room.idleAim else 0
    local change = goal - room.idleLook
    local previous = room.idleLook
    room.idleLook = if math.abs(change) < 0.001 then goal else previous + change * (1 - math.exp(-delta * 9))
    local duration = if isCat then 4.05 else 3.55
    if available and request ~= 0 then
        room.idleTime, room.idleStrength, room.idleFocus = 0, 0, 0
        room.idleDelay, room.idleSide = 0, if request < 0 then -1 else 1
        hover = false
    end
    if available and not hover and room.idleTime == 0 then
        room.idleDelay -= delta
        if room.idleDelay <= 0 then
            if request == 0 then room.idleSide = if math.random() < 0.5 then 1 else -1 end
            room.idleStrength = 1
        end
    end
    if room.idleStrength > 0 then
        if not available or hover or room.idleStrength < 1 then
            -- Freeze the interrupted pose. Ease its layers out while the
            -- requested action starts on the same tick, even on slow devices.
            room.idleStrength = math.max(0, room.idleStrength - delta / (if isCat then 0.30 else 0.24))
        else
            room.idleTime += delta
        end
        if room.idleTime >= duration or room.idleStrength == 0 then
            room.idleTime, room.idleStrength = 0, 0
            room.idleDelay = (if isCat then 8 else 4.8) + math.random() * 4
        end
    elseif room.idleLook == 0 and previous == 0 then
        return
    end
    number(model, 'idleTime', room.idleTime)
    local release = 1 - room.idleStrength
    if isCat then catIdle(model, room.idleTime, release, room.idleLook)
    else dogIdle(model, room.idleTime, room.idleSide, release, room.idleLook) end
end
`;
