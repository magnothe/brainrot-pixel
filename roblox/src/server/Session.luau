--!strict
-- A batalha de cada jogador, rodando no servidor: é aqui que se ganha, se perde e se recebe.
-- O cliente só recebe os dados da onda e repete a mesma luta na tela (Core/Replay).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Heroes = require(Shared.Core.Heroes)
local Infinite = require(Shared.Core.Infinite)
local Replay = require(Shared.Core.Replay)
local Roster = require(Shared.Core.Roster)
local Save = require(Shared.Core.Save)
local Store = require(Shared.Core.Store)
local Story = require(Shared.Core.Story)
local PlayerData = require("./PlayerData")

local STEP = Game.balance.timing.step
local MAX_FRAME = 0.5 -- travada maior que isso não vira simulação acumulada
local CLOCK_EVERY = 2 -- segundos entre acertos de relógio com o cliente

local Session = {}

type Session = {
	player: Player,
	save: any,
	run: any,
	tick: number, -- passos desde o começo da onda
	acc: number,
	speed: number,
	paused: boolean,
	clockAt: number,
}

local sessions: { [Player]: Session } = {}
local feed: RemoteEvent

local function send(s: Session, kind: string, data: any)
	feed:FireClient(s.player, kind, data)
end

function Session.sendState(player: Player)
	local save = PlayerData.get(player)
	if save then
		feed:FireClient(player, "state", PlayerData.public(save))
	end
end

-- Fichas do time ativo. Se ele ficou vazio (heróis desligados), lutam os mais fortes que o jogador tem.
function Session.teamSpecs(save: any): { any }
	local specs = Save.activeTeamSpecs(save, Game.roster)
	if #specs > 0 then
		return specs
	end
	local owned = Heroes.listOwned(save, Game.roster, Game.balance)
	for i = 1, math.min(Save.TEAM_SLOTS, #owned) do
		local h = owned[i]
		table.insert(specs, { hero = h.hero, level = h.level, seals = h.seals, variant = h.variant, slot = i - 1 })
	end
	if #specs == 0 then
		local any = Roster.summonablePool(Game.roster, Game.manifestIds)[1]
		table.insert(specs, { hero = any, level = 1, seals = 0, variant = "normal", slot = 0 })
	end
	return specs
end

local function sendClock(s: Session)
	s.clockAt = os.clock()
	send(s, "clock", { tick = s.tick, speed = s.speed, paused = s.paused })
end

local function sendWave(s: Session, boss: boolean)
	local run = s.run
	local nextHeroes = {}
	for _, spec in ipairs(run.upcoming.enemies) do
		table.insert(nextHeroes, spec.hero.id)
	end
	s.clockAt = os.clock()
	send(s, "wave", {
		mode = run.kind,
		wave = run.wave,
		boss = boss,
		best = run.best,
		seed = run.battleSeed,
		autoUlt = run.battle.autoUlt,
		players = Replay.pack(run.players),
		enemies = Replay.pack(run.enemies),
		nextHeroes = nextHeroes,
		speed = s.speed,
		paused = s.paused,
	})
end

local function onWaveEnd(s: Session, ev: any)
	local save = s.save
	local won = ev.type == "waveWin"
	local out: any = { type = ev.type, wave = ev.wave, boss = ev.boss, newRecord = ev.newRecord }
	if won then
		local reward = Store.boostReward(save, ev.reward, PlayerData.now())
		out.levelUps = Save.applyReward(save, reward, Game.balance)
		out.reward = reward
	end
	Save.recordWave(save, {
		wave = ev.wave,
		nextWave = if won then ev.wave + 1 else math.max(1, ev.wave - Game.balance.waves.loseStepBack),
		best = s.run.best,
		won = won,
	})
	send(s, "waveEnd", out)
	Session.sendState(s.player)
end

local function handleEvents(s: Session)
	for _, ev in ipairs(Infinite.drainRunEvents(s.run)) do
		if ev.type == "waveStart" then
			s.tick = 0
			sendWave(s, ev.boss)
		elseif ev.type == "waveWin" or ev.type == "waveLose" then
			onWaveEnd(s, ev)
		end
	end
end

-- O cliente avisou que está pronto para desenhar
function Session.begin(player: Player)
	local save = PlayerData.get(player)
	if not save or sessions[player] then
		return
	end
	local settings = save.settings
	local s: Session = {
		player = player,
		save = save,
		run = Infinite.createInfiniteRun({
			team = Session.teamSpecs(save),
			pool = Story.infinitePool(save, Game.story, Game.roster, Game.manifestIds, Game.balance),
			seed = Random.new():NextInteger(1, 4294967295),
			balance = Game.balance,
			autoUlt = settings.autoUlt ~= false,
			wave = save.infinite.wave,
			best = save.infinite.best,
		}),
		tick = 0,
		acc = 0,
		speed = math.clamp(math.floor(settings.speed or 1), 1, Store.maxSpeed(save)),
		paused = false,
		clockAt = 0,
	}
	sessions[player] = s
	Session.sendState(player)
	handleEvents(s)
end

function Session.stop(player: Player)
	sessions[player] = nil
end

------------------------------------------------------------ ordens do jogador (já validadas em Actions)

function Session.setPaused(player: Player, on: boolean): boolean
	local s = sessions[player]
	if not s then
		return false
	end
	s.paused = on
	sendClock(s)
	return true
end

function Session.setSpeed(player: Player, speed: number): boolean
	local s = sessions[player]
	if not s or speed > Store.maxSpeed(s.save) then
		return false
	end
	s.speed = speed
	s.save.settings.speed = speed
	sendClock(s)
	return true
end

function Session.setAuto(player: Player, on: boolean): boolean
	local s = sessions[player]
	if not s then
		return false
	end
	s.save.settings.autoUlt = on
	Infinite.setRunAutoUlt(s.run, on)
	send(s, "command", { tick = s.tick, kind = "auto", value = on })
	return true
end

-- O time, um nível ou uma variante mudou: vale a partir da próxima onda
function Session.refreshTeam(player: Player)
	local s = sessions[player]
	if s then
		Infinite.setRunTeam(s.run, Session.teamSpecs(s.save))
	end
end

-- Especial manual do herói da vaga (0 a 3)
function Session.ult(player: Player, slot: number): boolean
	local s = sessions[player]
	if not s then
		return false
	end
	for _, u in ipairs(s.run.battle.units) do
		if u.side == "player" and u.slot == slot then
			if Replay.apply(s.run.battle, "ult", u.uid) then
				send(s, "command", { tick = s.tick, kind = "ult", value = u.uid })
				return true
			end
			return false
		end
	end
	return false
end

------------------------------------------------------------ relógio

local function update(s: Session, dt: number)
	if not s.paused then
		s.acc += math.min(dt, MAX_FRAME) * s.speed
		while s.acc >= STEP do
			s.acc -= STEP
			Infinite.stepRun(s.run, STEP)
			s.tick += 1
			if #s.run.events > 0 then
				handleEvents(s)
			end
		end
	end
	if os.clock() - s.clockAt > CLOCK_EVERY then
		sendClock(s)
	end
end

function Session.init(feedEvent: RemoteEvent)
	feed = feedEvent
end

function Session.start()
	RunService.Heartbeat:Connect(function(dt)
		for player, s in pairs(sessions) do
			local ok, err = pcall(update, s, dt)
			if not ok then
				-- um erro na luta de um jogador não pode parar a dos outros
				warn(`[Session] luta de {player.UserId} parou: {tostring(err)}`)
				sessions[player] = nil
				player:Kick("A batalha encontrou um erro. Entre de novo: seu progresso foi salvo.")
			end
		end
	end)
end

return Session
