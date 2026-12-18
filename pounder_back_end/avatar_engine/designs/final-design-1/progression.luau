type Room = {
    model: ViewModel?,
    full: number,
    energy: number,
    xp: number,
    level: number,
    points: number,
    streak: number,
    complete: boolean,
    missed: boolean,
    bandanaOwned: boolean,
    bandanaEquipped: boolean,
    screen: string,
    busy: number,
    feedback: string,
    rewardFeedback: string,
}

local motionSeconds: {[string]: number} = {
    feed = 2.34, play = 5.17, walk = 5.84, care = 2.57, greet = 1.94,
}
local actionFeedback: {[string]: string} = {
    feed = 'Snack time! Fullness +12.',
    play = 'Nice catch! Energy -5.',
    walk = 'Back from a walk. Energy -8.',
    care = 'Freshly brushed.',
    greet = 'Pet is happy to see you.',
}

local function text(model: ViewModel, name: string, value: string)
    local field = model:getString(name)
    if field then field.value = value end
end

local function number(model: ViewModel, name: string, value: number)
    local field = model:getNumber(name)
    if field then field.value = value end
end

local function animate(model: ViewModel, name: string)
    text(model, 'motion', name)
end

local function sync(room: Room, model: ViewModel)
    local streakLabel = if room.streak == 0 then 'Fresh start' else string.format('%d-day streak', room.streak)
    text(model, 'streak', streakLabel)
    text(model, 'today', if room.complete then 'Care complete' elseif room.missed then 'Welcome back' else 'Care due today')
    text(model, 'dayDetail', if room.complete then 'Today’s care is complete.' elseif room.missed then 'Start a new streak whenever you’re ready.' else 'Complete one care action today.')
    text(model, 'balance', string.format('%d Paw Points', room.points))
    text(model, 'happyText', '92%')
    text(model, 'fullText', string.format('%d%%', room.full))
    text(model, 'energyText', string.format('%d%%', room.energy))
    text(model, 'level', string.format('Level %d', room.level))
    text(model, 'nextLevel', string.format('Next level: %d', room.level + 1))
    text(model, 'xpText', string.format('%d / 100 XP', room.xp))
    text(model, 'feedback', room.feedback)
    text(model, 'unlock', if room.level >= 4 then 'Unlocked at Level 4' else 'Next unlock at Level 4')
    text(model, 'bedStatus', if room.level >= 4 then 'Unlocked at Level 4' else 'Unlocks at Level 4')
    text(model, 'claimed', if room.bandanaEquipped then 'Unequip' elseif room.bandanaOwned then 'Equip' else 'Unlock')
    text(model, 'bandanaStatus', if room.bandanaEquipped then 'Equipped' elseif room.bandanaOwned then 'Unlocked' else '120 Paw Points')
    text(model, 'rewardFeedback', room.rewardFeedback)

    number(model, 'fullBar', 85 * room.full / 100)
    number(model, 'energyBar', 85 * room.energy / 100)
    number(model, 'xpBar', 246 * room.xp / 100)
    number(model, 'drawerXpBar', 288 * room.xp / 100)
    number(model, 'progressY', if room.screen == 'progress' then 0 else 1000)
    number(model, 'rewardsY', if room.screen == 'rewards' then 0 else 1000)
    number(model, 'happyY', if room.screen == 'happy' then 0 else 1000)
    number(model, 'scrimY', if room.screen == 'room' then 1000 else 0)
    number(model, 'roomHitY', if room.screen == 'room' then 0 else 1000)
    number(model, 'propY', if room.busy > 0 then 1000 else 0)
    number(model, 'bandanaOpacity', if room.bandanaEquipped then 1 else 0)
end

local function reset(room: Room, model: ViewModel)
    if room.busy > 0 then animate(model, 'cancel') end
    room.full, room.energy = 64, 78
    room.xp, room.level, room.points = 40, 2, 160
    room.streak, room.complete, room.missed = 4, false, false
    room.bandanaOwned, room.bandanaEquipped = false, false
    room.screen, room.busy = 'room', 0
    room.feedback = 'Pet is ready for some care.'
    room.rewardFeedback = 'Use Paw Points for cosmetics.'
end

local function care(room: Room, model: ViewModel, action: string)
    if room.busy > 0 then return end

    local cost = if action == 'play' then 5 elseif action == 'walk' then 8 else 0
    if cost > room.energy then
        room.feedback = 'Pet needs a little rest first.'
        return
    end

    local fullnessGain = if action == 'feed' then math.min(100 - room.full, 12) else 0
    if action == 'feed' and fullnessGain == 0 then
        room.feedback = 'Pet is already full.'
        return
    end

    animate(model, action)
    room.busy = motionSeconds[action]
    room.feedback = actionFeedback[action]
    room.full += fullnessGain
    room.energy -= cost

    if action ~= 'greet' then
        room.xp += 20
        if room.xp >= 100 then
            room.xp -= 100
            room.level += 1
            room.feedback = string.format('Level %d reached!', room.level)
        elseif action == 'feed' then
            room.feedback = string.format('Snack time! Fullness +%d.', fullnessGain)
        end
        if not room.complete then
            room.streak += 1
            room.complete, room.missed = true, false
        end
    end
end

local function bandana(room: Room)
    if room.bandanaOwned then
        room.bandanaEquipped = not room.bandanaEquipped
        room.rewardFeedback = if room.bandanaEquipped then 'Violet Bandana equipped.' else 'Violet Bandana removed.'
    elseif room.points >= 120 then
        room.points -= 120
        room.bandanaOwned = true
        room.rewardFeedback = 'Bandana unlocked. Tap Equip to wear it.'
    else
        room.rewardFeedback = 'This bandana costs 120 Paw Points.'
    end
end

local function choose(room: Room, model: ViewModel, command: string)
    if command == 'close' then
        room.screen = 'room'
    elseif room.screen == 'progress' then
        if command == 'rewards' then room.screen = 'rewards'
        elseif command == 'miss' then
            room.streak, room.complete, room.missed = 0, false, true
            room.screen = 'room'
            room.feedback = 'Welcome back. Pet is glad you’re here.'
        end
    elseif room.screen == 'rewards' then
        if command == 'progress' then room.screen = 'progress'
        elseif command == 'bandana' then bandana(room) end
    elseif room.screen == 'room' then
        if command == 'reset' then reset(room, model)
        elseif command == 'progress' or command == 'rewards' or command == 'happy' then
            room.screen = command
        elseif motionSeconds[command] then care(room, model, command) end
    end
end

local function init(room: Room, context: Context): boolean
    room.model = context:viewModel()
    local model = room.model
    if model then
        reset(room, model)
        sync(room, model)
    end
    return true
end

local function advance(room: Room, delta: number): boolean
    local model = room.model
    if not model then return true end
    if room.busy > 0 then
        room.busy = math.max(0, room.busy - delta)
        if room.busy <= 0.25 then text(model, 'motion', '') end
        if room.busy == 0 then number(model, 'propY', 0) end
    end
    local pending = model:getString('command')
    if pending and pending.value ~= '' then
        local command = pending.value
        pending.value = ''
        choose(room, model, command)
        sync(room, model)
    end
    return true
end

local function draw(_room: Room, _renderer: Renderer)
end

return function(): Node<Room>
    return {
        model = nil,
        full = 64, energy = 78, xp = 40, level = 2, points = 160,
        streak = 4, complete = false, missed = false,
        bandanaOwned = false, bandanaEquipped = false,
        screen = 'room', busy = 0, feedback = '', rewardFeedback = '',
        init = init, advance = advance, draw = draw,
    }
end
