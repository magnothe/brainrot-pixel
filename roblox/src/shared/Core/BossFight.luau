--!strict
-- Luta contra o chefe da hora. Cada jogador luta com o próprio time contra uma cópia do chefe, e o dano de todos
-- sai da mesma barra de vida (server/BossEvent). Time caiu, ele volta e começa outra rodada.
local EventData = require("../Data/Event")
local Battle = require("./Battle")
local Rng = require("./Rng")
local Stats = require("./Stats")
local Util = require("./Util")

local BossFight = {}

BossFight.DATA = EventData
local HUGE_HP = 1e7 -- vida da cópia: ela nunca cai, quem cai é a barra de todos

-- Ataque e resistência somados de um time
local function teamTotals(team: { any }, balance: any): (number, number)
	local atk, toughness = 0, 0
	for _, spec in ipairs(team) do
		local s = Stats.heroStats(spec.hero, spec.level, spec.seals or 0, balance, spec.variant)
		atk += s.atk * (spec.atkMult or 1)
		local def = s.def * (spec.defMult or 1)
		toughness += s.hp * (spec.hpMult or 1) * (1 + def / balance.combat.defConstant)
	end
	return atk, toughness
end

-- Vida que este time soma ao chefe por segundo que ainda falta
function BossFight.hpRate(team: { any }, balance: any): number
	local atk = teamTotals(team, balance)
	return atk * EventData.hpPerAtk
end

-- O chefe bate conforme o time que está enfrentando: forte para quem começou agora e para quem já está longe
local function bossSpec(hero: any, team: { any }, balance: any): any
	local _, toughness = teamTotals(team, balance)
	local own = Stats.heroStats(hero, 1, 0, balance)
	return {
		hero = hero,
		level = 1,
		slot = 0,
		lane = 0.5,
		isBoss = true,
		corrupted = true,
		scale = EventData.bossScale,
		hpMult = HUGE_HP / own.hp,
		atkMult = toughness / EventData.bossSurvive / own.atk,
		defMult = 0.2,
	}
end

local function startRound(run: any)
	run.wave += 1
	run.battleSeed = Rng.deriveSeed(run.seed, `round-{run.wave}`)
	run.battle = Battle.createBattle({
		players = run.players,
		enemies = run.enemies,
		seed = run.battleSeed,
		balance = run.cfg,
		autoUlt = run.autoUlt,
	})
	run.phase = "intro"
	run.phaseTime = 0
	table.insert(run.events, { type = "waveStart", wave = run.wave, boss = true })
end

function BossFight.create(o: { team: { any }, hero: any, seed: number, balance: any, autoUlt: boolean }): any
	local run: any = {
		kind = "event",
		cfg = o.balance,
		seed = o.seed,
		players = o.team,
		enemies = { bossSpec(o.hero, o.team, o.balance) },
		autoUlt = o.autoUlt,
		wave = 0, -- rodada
		dealt = 0, -- dano ainda não somado à barra de todos
		events = {},
	}
	startRound(run)
	return run
end

function BossFight.step(run: any, dt: number)
	local tm = run.cfg.timing
	run.phaseTime += dt
	if run.phase == "intro" then
		if run.phaseTime >= tm.waveIntroTime then
			run.phase = "fight"
			run.phaseTime = 0
		end
		return
	end
	Battle.step(run.battle, dt)
	for _, ev in ipairs(Battle.drainEvents(run.battle)) do
		if ev.type == "damage" then
			local u = Battle.unitById(run.battle, ev.uid)
			if u and u.isBoss then
				run.dealt += ev.amount
			end
		end
		table.insert(run.events, ev)
	end
	if run.phase == "fight" and run.battle.result then
		run.phase = "outro"
		run.phaseTime = 0
		table.insert(run.events, { type = "roundEnd" })
	elseif run.phase == "outro" and run.phaseTime >= tm.waveOutroTime then
		startRound(run)
	end
end

------------------------------------------------------------ horário

-- Em que ponto da hora estamos: { hour = número da hora, open, left = segundos até fechar (aberto) ou abrir }
function BossFight.clock(now: number, studio: boolean): any
	local period = if studio then EventData.studioPeriod else EventData.period
	local duration = if studio then EventData.studioDuration else EventData.duration
	local into = now % period
	local open = into < duration
	return { hour = now // period, open = open, left = if open then duration - into else period - into }
end

-- O mesmo chefe em todos os servidores: um por hora, em rodízio entre os que estão ligados
function BossFight.bossOf(hour: number, roster: { any }, manifestIds: { [string]: boolean }): any
	local list = {}
	for _, id in ipairs(EventData.bosses) do
		local hero = Util.findId(roster, id)
		if hero and manifestIds[id] then
			table.insert(list, hero)
		end
	end
	if #list == 0 then
		list = roster
	end
	return list[hour % #list + 1]
end

-- Dano multiplicado por quem está lutando junto
function BossFight.groupMult(players: number): number
	return 1 + math.min(EventData.groupMax, EventData.groupBonus * math.max(0, players - 1))
end

------------------------------------------------------------ prêmio

-- rnd: função de 0 a 1. Devolve { gold, gems, weapon?, exclusive? }, ainda sem entregar.
function BossFight.prize(save: any, won: boolean, balance: any): any
	local p = if won then EventData.win else EventData.lose
	local best = math.max(1, save.infinite.best)
	local r = balance.rewards
	return {
		gold = (r.waveGoldBase + r.waveGoldPerWave * best) * p.goldWaves,
		gems = p.gems,
		xp = 0,
		freeSummons = p.freeSummons or 0,
		items = table.clone(p.items or {}),
	}
end

-- A arma exclusiva veio desta vez? Guarda quantas vitórias já passaram sem ela.
function BossFight.rollExclusive(save: any, rnd: () -> number): boolean
	save.event = save.event or {}
	local dry = (save.event.dry or 0) + 1
	local got = dry >= EventData.win.pity or rnd() < EventData.win.exclusive
	save.event.dry = if got then 0 else dry
	return got
end

return BossFight
