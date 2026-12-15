--!strict
-- Save do jogador: criação, migração e operações puras. Quem grava no DataStore é o servidor.
-- Diferenças da web: vaga vazia do time é false (o DataStore não guarda buracos em listas) e o horário é em
-- milissegundos, como na web, para as fórmulas serem as mesmas.
local Rng = require("./Rng")
local Roster = require("./Roster")
local Util = require("./Util")

local Save = {}

Save.SAVE_VERSION = 2 -- versão do save do Roblox (conta própria, separada da web)
Save.TEAM_SLOTS = 4
Save.TEAM_COUNT = 3

function Save.createNewSave(balance: any, now: number, seed: number): any
	local st = balance.start
	local s = seed % 4294967296
	if s == 0 then
		s = 1
	end
	local heroes: any = {}
	for _, id in ipairs(st.heroes) do
		heroes[id] = { level = 1, seals = 0, copies = 1, obtainedAt = now }
	end
	local teams = {}
	for t = 1, Save.TEAM_COUNT do
		local slots = {}
		for i = 1, Save.TEAM_SLOTS do
			local id = if t == 1 then st.team[i] or false else false
			slots[i] = if id and heroes[id] then id else false
		end
		teams[t] = { slots = slots }
	end
	return {
		saveVersion = Save.SAVE_VERSION,
		createdAt = now,
		updatedAt = now,
		seed = s,
		player = { level = 1, xp = 0 },
		wallet = { gold = st.gold, gems = st.gems, brainCoins = 0 },
		freeSummons = st.freeSummons,
		starter = { done = #st.heroes > 0, results = {} }, -- giros grátis da conta nova (Core/Starter)
		heroes = heroes,
		sold = {}, -- heróis já vendidos (cada um só vende uma vez: Core/Sell)
		teams = teams,
		activeTeam = 0,
		inventory = {},
		infinite = { wave = 1, best = 0, wins = 0 },
		idle = { lastSeen = now },
		settings = { volume = 0.8, music = 0.6, lang = "pt", quality = "high", autoUlt = true, speed = 1 },
		stats = { wavesWon = 0, summons = 0, levelUps = 0, storyWins = 0, idleCollects = 0 },
		-- História: progresso por fase ("1-3": {stars, clears}), diálogos vistos e passo do tutorial
		story = { stages = {}, seen = {}, tutorial = "summon" },
		-- shop e missions nascem vazios: reiniciam quando muda o dia
		gacha = { pityMythic = 0, pityLegendary = 0, total = 0, rng = Rng.createRng(Rng.deriveSeed(s, "gacha")) },
	}
end

-- Migrações: cada função leva da versão N para N+1
local MIGRATIONS: { [number]: (any) -> any } = {
	-- giros iniciais: conta que já existia fica com os heróis que tem
	[1] = function(s)
		s.starter = { done = true, results = {} }
		return s
	end,
}

-- Preenche campos que faltarem com os valores padrão, sem mexer no que existe
local function fillDefaults(target: any, defaults: any)
	for k, v in pairs(defaults) do
		if target[k] == nil then
			target[k] = Util.deepCopy(v)
		elseif type(v) == "table" and type(target[k]) == "table" and v[1] == nil and k ~= "heroes" and k ~= "inventory" then
			fillDefaults(target[k], v)
		end
	end
end

-- Converte um save lido para a versão atual. nil = não é um save válido.
function Save.migrateSave(raw: any, balance: any, now: number): any
	if type(raw) ~= "table" or type(raw.saveVersion) ~= "number" then
		return nil
	end
	local s = Util.deepCopy(raw)
	if s.saveVersion > Save.SAVE_VERSION then
		return s -- de uma versão mais nova: não mexe
	end
	while s.saveVersion < Save.SAVE_VERSION do
		local m = MIGRATIONS[s.saveVersion]
		if not m then
			error(`Sem migração para a versão {s.saveVersion}`)
		end
		s = m(s)
		s.saveVersion += 1
	end
	fillDefaults(s, Save.createNewSave(balance, now, s.seed or 1))
	return s
end

------------------------------------------------------------ conta

function Save.xpToNext(level: number, balance: any): number
	return Util.round(balance.account.xpBase * level ^ balance.account.xpExp)
end

-- Soma XP da conta e sobe de nível. Devolve quantos níveis subiu.
function Save.addAccountXp(save: any, xp: number, balance: any): number
	local p = save.player
	p.xp += xp
	local ups = 0
	while p.level < balance.account.maxLevel and p.xp >= Save.xpToNext(p.level, balance) do
		p.xp -= Save.xpToNext(p.level, balance)
		p.level += 1
		ups += 1
	end
	if p.level >= balance.account.maxLevel then
		p.xp = 0
	end
	return ups
end

------------------------------------------------------------ carteira e itens

function Save.addItems(save: any, items: any?)
	for id, n in pairs(items or {}) do
		save.inventory[id] = (save.inventory[id] or 0) + n
	end
end

-- Aplica { gold, xp, gems, items } ao save. Devolve os níveis de conta ganhos.
function Save.applyReward(save: any, reward: any, balance: any): number
	save.wallet.gold += reward.gold or 0
	save.wallet.gems += reward.gems or 0
	save.wallet.brainCoins += reward.brainCoins or 0
	Save.addItems(save, reward.items)
	return Save.addAccountXp(save, reward.xp or 0, balance)
end

-- Registra o resultado de uma onda do Infinito
function Save.recordWave(save: any, o: { wave: number, nextWave: number, best: number, won: boolean })
	save.infinite.wave = o.nextWave
	save.infinite.best = math.max(save.infinite.best, o.best, if o.won then o.wave else 0)
	if o.won then
		save.infinite.wins += 1
		save.stats.wavesWon += 1
	end
end

------------------------------------------------------------ time

-- Monta as fichas de batalha do time ativo (vagas vazias são ignoradas)
function Save.activeTeamSpecs(save: any, roster: { any }): { any }
	local team = save.teams[save.activeTeam + 1]
	local out = {}
	for i, id in ipairs(if team then team.slots else {}) do
		local owned = if id then save.heroes[id] else nil
		local hero = if id then Roster.findHero(roster, id) else nil
		if owned and hero then
			table.insert(out, {
				hero = hero,
				level = owned.level,
				seals = owned.seals,
				variant = owned.variant or "normal",
				slot = i - 1,
			})
		end
	end
	return out
end

------------------------------------------------------------ idle

-- Recompensa acumulada fora do jogo: ouro/min = 3 × melhor onda (limite de 8 h)
function Save.computeIdleReward(lastSeen: number?, now: number, best: number, balance: any): any
	local cfg = balance.idle
	if not lastSeen or lastSeen == 0 or now <= lastSeen or best < 1 then
		return nil
	end
	local rawMin = (now - lastSeen) / 60000
	if rawMin < cfg.minMinutes then
		return nil
	end
	local capMin = cfg.capHours * 60
	local minutes = math.floor(math.min(rawMin, capMin))
	return {
		minutes = minutes,
		gold = math.floor(minutes * cfg.goldPerMinPerWave * best),
		xp = math.floor(minutes * cfg.xpPerMinPerWave * best),
		capped = rawMin >= capMin,
	}
end

-- Ao entrar no jogo: calcula o idle desde a última visita e soma ao baú que ainda não foi aberto
function Save.accrueIdle(save: any, now: number, balance: any): any
	local r = Save.computeIdleReward(save.idle.lastSeen, now, save.infinite.best, balance)
	save.idle.lastSeen = now
	local prev = save.idle.pending
	if not r then
		return prev
	end
	if not prev then
		save.idle.pending = r
		return r
	end
	local cfg = balance.idle
	local best = save.infinite.best
	local minutes = math.min(cfg.capHours * 60, prev.minutes + r.minutes)
	local extra = minutes - prev.minutes
	save.idle.pending = {
		minutes = minutes,
		gold = prev.gold + math.floor(extra * cfg.goldPerMinPerWave * best),
		xp = prev.xp + math.floor(extra * cfg.xpPerMinPerWave * best),
		capped = minutes >= cfg.capHours * 60,
	}
	return save.idle.pending
end

-- Coleta o baú. Devolve a recompensa coletada (ou nil).
function Save.collectIdle(save: any, balance: any): any
	local p = save.idle.pending
	if not p then
		return nil
	end
	save.idle.pending = nil
	Save.applyReward(save, { gold = p.gold, xp = p.xp }, balance)
	save.stats.idleCollects = (save.stats.idleCollects or 0) + 1
	return p
end

return Save
