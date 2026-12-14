--!strict
-- Repetição de uma onda. O servidor manda quem luta, a semente e as ordens do jogador (com o passo em que
-- valeram); repetindo os mesmos passos, o cliente vê exatamente a mesma luta sem receber posição nem dano.
local Battle = require("./Battle")
local Roster = require("./Roster")
local Util = require("./Util")

local Replay = {}

export type Command = { tick: number, kind: string, value: any }

-- Ficha de batalha para enviar: o herói vai só pelo id
function Replay.pack(specs: { any }): { any }
	return Util.map(specs, function(spec)
		local out = Util.merge(spec, { heroId = spec.hero.id })
		out.hero = nil
		return out
	end)
end

local function unpackSpecs(specs: { any }, roster: { any }): { any }
	local out = {}
	for _, spec in ipairs(specs) do
		local hero = Roster.findHero(roster, spec.heroId)
		if hero then
			table.insert(out, Util.merge(spec, { hero = hero }))
		end
	end
	return out
end

local function reset(r: any)
	r.battle = Battle.createBattle({
		players = r.players,
		enemies = r.enemies,
		seed = r.wave.seed,
		balance = r.cfg,
		autoUlt = r.wave.autoUlt,
	})
	r.phase = "intro"
	r.phaseTime = 0
	r.tick = 0
	r.nextCommand = 1
	r.events = {}
end

function Replay.new(wave: any, roster: { any }, balance: any): any
	local r: any = {
		wave = wave,
		cfg = balance,
		players = unpackSpecs(wave.players, roster),
		enemies = unpackSpecs(wave.enemies, roster),
		commands = {},
	}
	reset(r)
	return r
end

-- Ordem aplicada na simulação. Também usada pelo servidor, para os dois lados fazerem o mesmo.
function Replay.apply(battle: any, kind: string, value: any): boolean
	if kind == "auto" then
		battle.autoUlt = value == true
		return true
	elseif kind == "ult" then
		return Battle.requestUltimate(battle, value)
	end
	return false
end

local function step(r: any)
	while r.nextCommand <= #r.commands and r.commands[r.nextCommand].tick <= r.tick do
		local c = r.commands[r.nextCommand]
		Replay.apply(r.battle, c.kind, c.value)
		r.nextCommand += 1
	end
	local tm = r.cfg.timing
	r.tick += 1
	r.phaseTime += tm.step
	if r.phase == "intro" then
		if r.phaseTime >= tm.waveIntroTime then
			r.phase = "fight"
			r.phaseTime = 0
		end
		return
	end
	Battle.step(r.battle, tm.step)
	for _, ev in ipairs(Battle.drainEvents(r.battle)) do
		table.insert(r.events, ev)
	end
	if r.phase == "fight" and r.battle.result then
		r.phase = "outro"
		r.phaseTime = 0
	end
end

-- Anda até o passo pedido. silent = descarta os eventos (para alcançar o servidor sem mil números na tela).
function Replay.advance(r: any, toTick: number, silent: boolean?)
	while r.tick < toTick and not Replay.isOver(r) do
		step(r)
	end
	if silent then
		r.events = {}
	end
end

-- Ordem vinda do servidor. Se ela vale para um passo que já foi desenhado, refaz a onda em silêncio até aqui.
function Replay.command(r: any, c: Command)
	table.insert(r.commands, c)
	if c.tick < r.tick then
		local tick = r.tick
		reset(r)
		Replay.advance(r, tick, true)
	end
end

function Replay.drain(r: any): { any }
	local ev = r.events
	r.events = {}
	return ev
end

-- A onda acabou e a pausa de comemoração também
function Replay.isOver(r: any): boolean
	return r.phase == "outro" and r.phaseTime >= r.cfg.timing.waveOutroTime
end

return Replay
