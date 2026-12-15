--!strict
-- Chefe da hora: abre no começo de cada hora, igual em todos os servidores. Quem está no servidor luta junto:
-- cada um com o próprio time, e o dano de todos desce a mesma barra de vida.
-- Cada jogador que entra soma vida ao chefe e, por estarem juntos, todos batem mais forte (BossFight.groupMult).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local BossFight = require(Shared.Core.BossFight)
local Save = require(Shared.Core.Save)
local Store = require(Shared.Core.Store)
local Weapons = require(Shared.Core.Weapons)
local PlayerData = require("./PlayerData")
local Session = require("./Session")

local DATA = BossFight.DATA
local MIN_TIME = 30 -- segundos lutando para ter direito ao prêmio
local TOP = 5 -- nomes no placar
local QUIET_EVERY = 5 -- segundos entre avisos para quem não está lutando

local BossEvent = {}

type Fighter = {
	player: Player,
	name: string,
	vip: boolean,
	inside: boolean,
	rate: number, -- vida que soma ao chefe por segundo
	joinedAt: number,
	time: number, -- segundos das vezes em que já entrou e saiu
	share: number, -- vida somada nessas vezes
	damage: number,
}

local hour = -1
local open = false
local endsAt = 0 -- no relógio os.clock
local total = 0 -- dano de todos
local fighters: { [Player]: Fighter } = {}
local rng = Random.new()

local function rnd(): number
	return rng:NextNumber()
end

local function boss(): any
	return BossFight.bossOf(hour, Game.roster, Game.manifestIds)
end

local function insideCount(): number
	local n = 0
	for _, f in pairs(fighters) do
		if f.inside then
			n += 1
		end
	end
	return n
end

-- Tempo lutado e vida somada por este jogador, com a vez atual contada até `untilAt`
local function tally(f: Fighter, untilAt: number): (number, number)
	local now = if f.inside then math.max(0, untilAt - f.joinedAt) else 0
	return f.time + now, f.share + now * f.rate
end

local function hpMax(): number
	local sum = 0
	for _, f in pairs(fighters) do
		local _, share = tally(f, endsAt)
		sum += share
	end
	return math.max(1, math.ceil(sum))
end

local function ranking(): { Fighter }
	local list = {}
	for _, f in pairs(fighters) do
		table.insert(list, f)
	end
	table.sort(list, function(a, b)
		return a.damage > b.damage
	end)
	return list
end

local function alreadyDone(player: Player): boolean
	local save = PlayerData.get(player)
	return save ~= nil and save.event ~= nil and save.event.last == hour
end

local function status(): any
	local clock = BossFight.clock(os.time(), Game.studio)
	local out: any = { open = open, left = if open then math.max(0, endsAt - os.clock()) else clock.left }
	if not open then
		if clock.open then -- este servidor já terminou a luta desta hora
			out.left = clock.left + (if Game.studio then DATA.studioPeriod - DATA.studioDuration else DATA.period - DATA.duration)
		end
		out.boss = BossFight.bossOf(clock.hour + 1, Game.roster, Game.manifestIds).id
		return out
	end
	local max = hpMax()
	out.boss = boss().id
	out.hpMax = max
	out.hp = math.clamp(math.ceil(max - total), 0, max)
	out.players = insideCount()
	out.top = {}
	for i, f in ipairs(ranking()) do
		if i <= TOP then
			table.insert(out.top, { name = f.name, damage = math.floor(f.damage), vip = f.vip })
		end
	end
	return out
end

local function sendTo(player: Player, st: any)
	local f = fighters[player]
	local mine = table.clone(st)
	mine.joined = f ~= nil and f.inside
	mine.mine = if f then math.floor(f.damage) else 0
	mine.done = open and alreadyDone(player)
	Session.notify(player, "event", mine)
end

local function broadcast(everyone: boolean)
	local st = status()
	for _, player in ipairs(Players:GetPlayers()) do
		local f = fighters[player]
		if PlayerData.get(player) and (everyone or (f and f.inside)) then
			sendTo(player, st)
		end
	end
end

-- Situação de agora, para quem acabou de entrar no jogo
function BossEvent.send(player: Player)
	sendTo(player, status())
end

function BossEvent.join(player: Player): any
	if not open or endsAt - os.clock() < DATA.minLeft then
		return { ok = false, reason = "closed" }
	elseif alreadyDone(player) then
		return { ok = false, reason = "done" }
	end
	local rate = Session.startEvent(player, boss())
	if not rate then
		return { ok = false }
	end
	local save = PlayerData.get(player)
	local f = fighters[player]
	if not f then
		f = { player = player, name = player.DisplayName, vip = false, inside = false, rate = 0, joinedAt = 0, time = 0, share = 0, damage = 0 }
		fighters[player] = f
	end
	f.inside = true
	f.rate = rate
	f.joinedAt = os.clock()
	f.vip = Store.ensureStore(save).passes.vip == true
	broadcast(true)
	return { ok = true }
end

-- Parou de lutar. O dano feito continua valendo, e o chefe perde a vida que este jogador ainda ia somar.
function BossEvent.leave(player: Player): boolean
	local f = fighters[player]
	if not f or not f.inside then
		return false
	end
	local hit = Session.takeEventDamage(player) * BossFight.groupMult(insideCount())
	f.damage += hit
	total += hit
	f.time, f.share = tally(f, math.min(os.clock(), endsAt))
	f.inside = false
	Session.leaveEvent(player)
	return true
end

-- Entrega o prêmio de um jogador e devolve o que a tela vai mostrar
local function reward(f: Fighter, won: boolean, time: number, share: number): any
	local save = PlayerData.get(f.player)
	local out: any = { won = won, boss = boss().id, damage = math.floor(f.damage) }
	if not save or save.event and save.event.last == hour then
		return nil
	end
	if time < MIN_TIME or f.damage < share * DATA.minShare then
		out.tooLittle = true
		return out
	end
	save.event = save.event or {}
	save.event.last = hour
	local prize = Store.boostReward(save, BossFight.prize(save, won, Game.balance), PlayerData.now())
	out.levelUps = Save.applyReward(save, prize, Game.balance)
	save.freeSummons += prize.freeSummons or 0
	out.gold, out.gems, out.freeSummons, out.items = prize.gold, prize.gems, prize.freeSummons, prize.items
	if won then
		save.event.wins = (save.event.wins or 0) + 1
		local rolled = Weapons.roll(rnd, "event")
		if BossFight.rollExclusive(save, rnd) then
			for _, def in ipairs(Weapons.DATA.list) do
				if def.boss then
					rolled.kind = def.id
					out.exclusive = true
				end
			end
		end
		out.weapon = Weapons.add(save, rolled)
	end
	return out
end

local function finish(won: boolean)
	local now = math.min(os.clock(), endsAt)
	open = false
	local list = ranking()
	for place, f in ipairs(list) do
		local player = f.player
		if player.Parent and PlayerData.get(player) then
			local time, share = tally(f, now)
			local out = reward(f, won, time, share)
			if f.inside then
				Session.leaveEvent(player)
			end
			if out then
				out.place, out.of = place, #list
				Session.notify(player, "eventEnd", out)
				task.spawn(PlayerData.save, player)
			end
			Session.sendState(player)
		end
	end
	fighters = {}
	broadcast(true)
end

local quiet = 0

local function tick()
	local clock = BossFight.clock(os.time(), Game.studio)
	if open then
		local mult = BossFight.groupMult(insideCount())
		for player, f in pairs(fighters) do
			if f.inside then
				local hit = Session.takeEventDamage(player) * mult
				f.damage += hit
				total += hit
			end
		end
		-- só cai com alguém lutando: quem sai leva junto a vida que ainda ia somar, e não pode vencer por ter saído
		if insideCount() > 0 and total >= hpMax() then
			finish(true)
		elseif os.clock() >= endsAt then
			finish(false)
		else
			quiet += 1
			broadcast(quiet % QUIET_EVERY == 0)
		end
	elseif clock.open and clock.hour ~= hour and clock.left > DATA.minLeft then
		hour = clock.hour
		open = true
		endsAt = os.clock() + clock.left
		total = 0
		fighters = {}
		broadcast(true)
	end
end

function BossEvent.start()
	while true do
		task.wait(1)
		local ok, err = pcall(tick)
		if not ok then
			warn(`[BossEvent] {tostring(err)}`)
		end
	end
end

return BossEvent
