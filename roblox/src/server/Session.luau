--!strict
-- A batalha de cada jogador, rodando no servidor: é aqui que se ganha, se perde e se recebe.
-- O cliente só recebe os dados da onda e repete a mesma luta na tela (Core/Replay).
-- Durante uma fase da História o Modo Infinito fica parado no meio da onda e continua dali quando ela termina.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local BossFight = require(Shared.Core.BossFight)
local Heroes = require(Shared.Core.Heroes)
local Net = require(Shared.Net)
local Infinite = require(Shared.Core.Infinite)
local Replay = require(Shared.Core.Replay)
local Roster = require(Shared.Core.Roster)
local Save = require(Shared.Core.Save)
local Skins = require(Shared.Core.Skins)
local Starter = require(Shared.Core.Starter)
local Store = require(Shared.Core.Store)
local Story = require(Shared.Core.Story)
local Weapons = require(Shared.Core.Weapons)
local PlayerData = require("./PlayerData")

local STEP = Game.balance.timing.step
local MAX_FRAME = 0.5 -- travada maior que isso não vira simulação acumulada
local CLOCK_EVERY = 2 -- segundos entre acertos de relógio com o cliente

local Session = {}

type Lane = {
	run: any, -- corrida do Infinito ou da História
	tick: number, -- passos desde o começo da onda
	boss: boolean,
	commands: { any }, -- ordens do jogador nesta onda, para o cliente poder refazê-la
}
type Session = {
	player: Player,
	save: any,
	main: Lane,
	story: Lane?,
	event: Lane?, -- chefe da hora
	acc: number,
	speed: number,
	paused: boolean,
	clockAt: number,
}

local sessions: { [Player]: Session } = {}
local feed: RemoteEvent
local rng = Random.new()

local function rnd(): number
	return rng:NextNumber()
end

local function send(s: Session, kind: string, data: any)
	feed:FireClient(s.player, kind, data)
end

function Session.sendState(player: Player)
	local save = PlayerData.get(player)
	if save then
		feed:FireClient(player, "state", PlayerData.public(player))
		-- Top do servidor: todo mundo vê estes números (o atributo só dispara quando muda)
		player:SetAttribute("rankBest", save.infinite.best)
		player:SetAttribute("rankLevel", save.player.level)
		player:SetAttribute("rankPower", Heroes.teamPowerOf(save, Game.roster, save.activeTeam, Game.balance))
	end
end

function Session.notify(player: Player, kind: Net.FeedName, data: any)
	feed:FireClient(player, kind, data)
end

-- Fichas do time ativo. Se ele ficou vazio (heróis desligados), lutam os mais fortes que o jogador tem.
local function rawSpecs(save: any): { any }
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

-- O time com a arma e a skin de cada herói
function Session.teamSpecs(save: any): { any }
	local out = {}
	for i, spec in ipairs(rawSpecs(save)) do
		local full = Weapons.applyToSpec(spec, Weapons.of(save, spec.hero.id))
		full.skin = Skins.worn(save.heroes[spec.hero.id])
		out[i] = full
	end
	return out
end

-- A luta que está andando agora
local function active(s: Session): Lane
	return s.event or s.story or s.main
end

-- No chefe da hora todos lutam na mesma velocidade, com ou sem passe
local function speedOf(s: Session): number
	return if s.event then BossFight.DATA.speed else s.speed
end

local function newLane(run: any): Lane
	return { run = run, tick = 0, boss = false, commands = {} }
end

local function sendClock(s: Session)
	s.clockAt = os.clock()
	send(s, "clock", { tick = active(s).tick, speed = speedOf(s), paused = s.paused })
end

local function sendWave(s: Session)
	local lane = active(s)
	local run = lane.run
	local nextHeroes = {}
	for _, spec in ipairs(if run.upcoming then run.upcoming.enemies else {}) do
		table.insert(nextHeroes, spec.hero.id)
	end
	local fallen = {} -- quem caiu nas ondas anteriores da fase
	if run.fallen then
		for _, spec in ipairs(run.team) do
			if run.fallen[spec.slot] then
				table.insert(fallen, spec)
			end
		end
	end
	s.clockAt = os.clock()
	send(s, "wave", {
		mode = run.kind,
		chapter = run.chapterId,
		stage = run.stage,
		wave = run.wave,
		of = run.waves,
		fallen = Replay.pack(fallen),
		tick = lane.tick,
		commands = lane.commands,
		boss = lane.boss,
		best = run.best,
		seed = run.battleSeed,
		autoUlt = run.battle.autoUlt,
		players = Replay.pack(run.players),
		enemies = Replay.pack(run.enemies),
		nextHeroes = nextHeroes,
		speed = speedOf(s),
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
		save.freeSummons += reward.freeSummons or 0 -- chefe e jackpot dão invocação grátis
		out.reward = reward
		out.weapon = Weapons.tryDrop(save, rnd, if ev.boss then "bossWave" else "wave")
	end
	Save.recordWave(save, {
		wave = ev.wave,
		nextWave = if won then ev.wave + 1 else math.max(1, ev.wave - Game.balance.waves.loseStepBack),
		best = s.main.run.best,
		won = won,
	})
	send(s, "waveEnd", out)
	Session.sendState(s.player)
end

local function infinitePool(save: any): { any }
	return Story.infinitePool(save, Game.story, Game.roster, Game.manifestIds, Game.balance)
end

-- Fase terminada: entrega a recompensa e manda o resultado
local function onStageEnd(s: Session, run: any, ev: any)
	local out: any = { type = ev.type, chapter = ev.chapter, stage = ev.stage }
	if ev.type == "stageWin" then
		out.reward = Story.completeStage(s.save, run.chapter, run.stage, ev.stars, {
			roster = Game.roster,
			manifestIds = Game.manifestIds,
			balance = Game.balance,
			now = PlayerData.now(),
			boss = run.boss,
		})
		out.weapon = Weapons.tryDrop(s.save, rnd, if run.stage == Story.STAGES_PER_CHAPTER then "stageBoss" else "stage")
		s.main.run.pool = infinitePool(s.save) -- inimigos do capítulo novo já aparecem no Infinito
		Infinite.setRunTeam(s.main.run, Session.teamSpecs(s.save))
		task.spawn(PlayerData.save, s.player)
	end
	send(s, "waveEnd", out)
	Session.sendState(s.player)
end

local function handleEvents(s: Session)
	local lane = active(s)
	for _, ev in ipairs(Infinite.drainRunEvents(lane.run)) do
		if ev.type == "waveStart" then
			lane.tick = 0
			lane.boss = ev.boss
			lane.commands = {}
			sendWave(s)
		elseif ev.type == "waveWin" or ev.type == "waveLose" then
			onWaveEnd(s, ev)
		elseif ev.type == "storyWaveWin" or ev.type == "roundEnd" then
			send(s, "waveEnd", { type = ev.type })
		elseif ev.type == "stageWin" or ev.type == "stageLose" then
			onStageEnd(s, lane.run, ev)
		end
	end
end

-- O cliente avisou que está pronto para desenhar
function Session.begin(player: Player)
	local save = PlayerData.get(player)
	if not save or sessions[player] then
		return
	end
	if Starter.needed(save) then -- conta nova: a luta só começa quando os giros grátis formarem o time
		Session.sendState(player)
		return
	end
	local settings = save.settings
	local s: Session = {
		player = player,
		save = save,
		main = newLane(Infinite.createInfiniteRun({
			team = Session.teamSpecs(save),
			pool = infinitePool(save),
			seed = Random.new():NextInteger(1, 4294967295),
			balance = Game.balance,
			autoUlt = settings.autoUlt ~= false,
			wave = save.infinite.wave,
			best = save.infinite.best,
		})),
		story = nil,
		event = nil,
		acc = 0,
		speed = math.clamp(math.floor(settings.speed or 1), 1, Store.maxSpeed(save)),
		paused = false,
		clockAt = 0,
	}
	sessions[player] = s
	Session.sendState(player)
	handleEvents(s)
end

-- Progresso apagado: a luta recomeça da onda 1
function Session.restart(player: Player)
	if sessions[player] then
		sessions[player] = nil
		Session.begin(player)
	end
end

function Session.stop(player: Player)
	sessions[player] = nil
end

------------------------------------------------------------ ordens do jogador (já validadas em Actions)

function Session.setPaused(player: Player, on: boolean): boolean
	local s = sessions[player]
	if not s or s.event then -- o chefe não espera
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
	local lanes = { s.main }
	for _, lane in pairs({ story = s.story, event = s.event }) do
		table.insert(lanes, lane)
	end
	for _, lane in ipairs(lanes) do
		Infinite.setRunAutoUlt(lane.run, on)
		table.insert(lane.commands, { tick = lane.tick, kind = "auto", value = on })
	end
	send(s, "command", { tick = active(s).tick, kind = "auto", value = on })
	return true
end

-- O time, um nível ou uma variante mudou: vale a partir da próxima onda
function Session.refreshTeam(player: Player)
	local s = sessions[player]
	if s then
		Infinite.setRunTeam(s.main.run, Session.teamSpecs(s.save))
	end
end

-- Especial manual do herói da vaga (0 a 3)
function Session.ult(player: Player, slot: number): boolean
	local s = sessions[player]
	if not s then
		return false
	end
	local lane = active(s)
	for _, u in ipairs(lane.run.battle.units) do
		if u.side == "player" and u.slot == slot then
			if Replay.apply(lane.run.battle, "ult", u.uid) then
				local command = { tick = lane.tick, kind = "ult", value = u.uid }
				table.insert(lane.commands, command)
				send(s, "command", command)
				return true
			end
			return false
		end
	end
	return false
end

-- Começa uma fase da História (a permissão já foi conferida em Actions)
function Session.startStage(player: Player, chapter: any, stage: number): boolean
	local s = sessions[player]
	if not s or s.event then
		return false
	end
	s.story = newLane(Story.createStoryRun({
		team = Session.teamSpecs(s.save),
		chapter = chapter,
		stage = stage,
		roster = Game.roster,
		manifestIds = Game.manifestIds,
		seed = Random.new():NextInteger(1, 4294967295),
		balance = Game.balance,
		autoUlt = s.save.settings.autoUlt ~= false,
	}))
	s.acc = 0
	s.paused = false
	handleEvents(s)
	return true
end

-- Volta ao Infinito, no ponto em que ele tinha parado
function Session.leaveStory(player: Player): boolean
	local s = sessions[player]
	if not s or not s.story then
		return false
	end
	s.story = nil
	s.acc = 0
	s.paused = false
	sendWave(s)
	return true
end

------------------------------------------------------------ chefe da hora (server/BossEvent)

-- Põe o time do jogador contra o chefe. Devolve a vida que ele soma ao chefe por segundo, ou nil.
function Session.startEvent(player: Player, hero: any): number?
	local s = sessions[player]
	if not s or s.story or s.event then
		return nil
	end
	local team = Session.teamSpecs(s.save) -- o time fica o mesmo até sair
	s.event = newLane(BossFight.create({
		team = team,
		hero = hero,
		seed = Random.new():NextInteger(1, 4294967295),
		balance = Game.balance,
		autoUlt = s.save.settings.autoUlt ~= false,
	}))
	s.acc = 0
	s.paused = false
	handleEvents(s)
	return BossFight.hpRate(team, Game.balance) * BossFight.DATA.speed
end

-- Dano no chefe desde a última vez que perguntaram
function Session.takeEventDamage(player: Player): number
	local s = sessions[player]
	if not s or not s.event then
		return 0
	end
	local dealt = s.event.run.dealt
	s.event.run.dealt = 0
	return dealt
end

function Session.leaveEvent(player: Player): boolean
	local s = sessions[player]
	if not s or not s.event then
		return false
	end
	s.event = nil
	s.acc = 0
	sendWave(s)
	return true
end

------------------------------------------------------------ relógio

local function update(s: Session, dt: number)
	if not s.paused then
		s.acc += math.min(dt, MAX_FRAME) * speedOf(s)
		while s.acc >= STEP do
			s.acc -= STEP
			local lane = active(s)
			local run = lane.run
			if run.kind == "infinite" then
				Infinite.stepRun(run, STEP)
			elseif run.kind == "event" then
				BossFight.step(run, STEP)
			elseif run.phase ~= "done" then -- fase acabada: só o relógio anda, até o jogador escolher
				Story.stepStoryRun(run, STEP)
			end
			lane.tick += 1
			if #run.events > 0 then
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
