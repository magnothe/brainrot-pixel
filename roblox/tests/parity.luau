-- Confere se o jogo em Luau dá os mesmos resultados da web e se todo o código compila.
-- Uso (dentro de roblox/):  .tools/lune run tests/parity
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")

local failed = 0
local function report(name: string, problem: string?)
	if problem then
		failed += 1
	end
	print(if problem then `ERRO {name}: {problem}` else `ok   {name}`)
end

-- primeira diferença entre dois valores, ou nil
local function diff(got: any, want: any, path: string): string?
	if type(want) == "number" and type(got) == "number" then
		local near = math.abs(got - want) <= 1e-9 * math.max(1, math.abs(want))
		return if near then nil else `{path}: {got} em vez de {want}`
	elseif type(want) ~= "table" or type(got) ~= "table" then
		return if got == want then nil else `{path}: {tostring(got)} em vez de {tostring(want)}`
	end
	for k, v in pairs(want) do
		local d = diff(got[k], v, `{path}.{k}`)
		if d then
			return d
		end
	end
	for k in pairs(got) do
		if want[k] == nil then
			return `{path}.{k}: sobrando`
		end
	end
	return nil
end

-- 1. tudo compila
local function compileAll(dir: string)
	for _, name in ipairs(fs.readDir(dir)) do
		local path = `{dir}/{name}`
		if fs.isDir(path) then
			compileAll(path)
		else
			local ok, err = pcall(luau.compile, fs.readFile(path))
			if not ok then
				report(path, tostring(err))
			end
		end
	end
end
compileAll("src")
report("compilação", if failed > 0 then "há arquivos com erro" else nil)

-- 2. mesmas contas da web
local C = require("./cases") :: any
local Balance = require("../src/shared/Data/Balance")
-- os casos partem de um jogador que já tem time (a conta nova começa sem nenhum)
Balance.start.heroes = { "tungtung", "tralalero", "bombardiro" }
Balance.start.team = { "tralalero", "tungtung", "bombardiro", false }
Balance.start.freeSummons = 3
local RosterData = require("../src/shared/Data/Roster")
local StoryData = require("../src/shared/Data/Story")
local Atlas = require("../src/shared/Data/Atlas")
local Anim = require("../src/shared/Core/Anim")
local Daily = require("../src/shared/Core/Daily")
local Gacha = require("../src/shared/Core/Gacha")
local Heroes = require("../src/shared/Core/Heroes")
local Infinite = require("../src/shared/Core/Infinite")
local Replay = require("../src/shared/Core/Replay")
local Rng = require("../src/shared/Core/Rng")
local Roster = require("../src/shared/Core/Roster")
local Save = require("../src/shared/Core/Save")
local Stats = require("../src/shared/Core/Stats")
local Store = require("../src/shared/Core/Store")
local Story = require("../src/shared/Core/Story")
local Util = require("../src/shared/Core/Util")

local balance = Util.merge(Balance, { infiniteWallet = {} })
local STEP = balance.timing.step
local NOW = 1.8e12
local ids = {}
for id in pairs(Atlas.heroes) do
	ids[id] = true
end
local function hero(id: string): any
	return Roster.findHero(RosterData, id)
end
local function check(name: string, fn: () -> any)
	local ok, got = pcall(fn)
	report(name, if ok then diff(got, C[name], name) else tostring(got))
end

check("rng", function()
	local r = Rng.createRng(12345)
	local values = {}
	for i = 1, 50 do
		values[i] = Rng.next(r)
	end
	return { values = values, seeds = Util.map({ "gacha", "wave-7", "shop-20000" }, function(s)
		return Rng.deriveSeed(987654321, s)
	end) }
end)

check("stats", function()
	return Util.map(C.stats, function(c)
		return Util.merge(c, { s = Stats.heroStats(hero(c.id), c.lv, c.seals, balance, c.variant) })
	end)
end)

local pool = Roster.summonablePool(RosterData, ids)
local team = Util.map({ "tralalero", "tungtung", "bombardiro", "lirili05" }, function(id, i)
	return { hero = hero(id), level = 12, seals = 1, slot = i - 1 }
end)
local function newRun(): any
	return Infinite.createInfiniteRun({ team = team, pool = pool, seed = 777, balance = balance })
end

check("infinite", function()
	local run = newRun()
	local log = {}
	for _ = 1, 60 * 1500 do
		Infinite.stepRun(run, STEP)
		for _, e in ipairs(Infinite.drainRunEvents(run)) do
			if e.type == "waveWin" or e.type == "waveLose" then
				local hp, enemies = {}, {}
				for _, u in ipairs(run.battle.units) do
					table.insert(hp, u.hp)
					if u.side == "enemy" then
						table.insert(enemies, u.heroId)
					end
				end
				table.insert(log, { type = e.type, wave = e.wave, time = run.battle.time, hp = hp, reward = e.reward or false, enemies = enemies })
			end
		end
		if #log >= 40 then
			break
		end
	end
	return log
end)

local save = Save.createNewSave(balance, NOW, 4242)
save.wallet.gold, save.wallet.gems, save.wallet.brainCoins = 1e7, 1e6, 1e5
check("pulls", function()
	local ctx = { roster = RosterData, manifestIds = ids, balance = balance, now = NOW }
	local out = {}
	for _, p in ipairs({ { "standard", 50, 1 }, { "featured", 50, 1 }, { "featured", 10, 5 }, { "standard", 1, 1 }, { "standard", 50, 10 } } :: { any }) do
		for _, x in ipairs(Gacha.summon(save, { banner = p[1], count = p[2], luck = p[3] }, ctx).results) do
			table.insert(out, { rarity = x.rarity, hero = x.heroId or false, variant = x.variant or false, pity = x.pity or false, coins = x.coins or 0 })
		end
	end
	return out
end)
check("featured", function()
	return Util.map(Gacha.featuredBanner(pool, NOW, balance).heroes, function(h)
		return h.id
	end)
end)
check("seal", function()
	local h = Daily.featuredSealHero(save, RosterData, Daily.dayKey(NOW, 180), balance)
	return if h then h.id else false
end)
check("account", function()
	save.inventory.scroll_s, save.inventory.scroll_m, save.inventory.scroll_l = 60, 40, 30
	local up = Heroes.levelUp(save, "tungtung", balance, 25)
	local pass, heroPack
	for _, p in ipairs(Store.STORE.robux) do
		pass = pass or (p.pass == "speed3" and p.id)
		heroPack = heroPack or (p.hero and p.id)
	end
	Store.grantRobux(save, pass, "r1", NOW)
	Store.grantRobux(save, heroPack, "r2", NOW)
	Save.applyReward(save, Store.boostReward(save, { gold = 100, xp = 5000, gems = 3, items = { scroll_s = 2 } }, NOW), balance)
	save.infinite.best = 33
	Save.accrueIdle(save, NOW + 5 * 3600e3, balance)
	return {
		up = { levels = up.levels, gold = up.gold, used = up.used },
		wallet = save.wallet,
		player = save.player,
		inventory = save.inventory,
		idle = save.idle.pending,
		power = Heroes.teamPowerOf(save, RosterData, 0, balance),
		order = Util.map(Heroes.listOwned(save, RosterData, balance), function(h)
			return h.hero.id
		end),
	}
end)
check("story", function()
	return Util.map(C.story, function(c)
		local chapter = Story.chapterById(StoryData, c.chapter)
		local strong = Util.map(team, function(s)
			return Util.merge(s, { level = 30 })
		end)
		local run = Story.createStoryRun({ team = strong, chapter = chapter, stage = c.stage, roster = RosterData, manifestIds = ids, seed = 99 + c.chapter, balance = balance })
		for _ = 1, 60 * 600 do
			if run.phase == "done" then
				break
			end
			Story.stepStoryRun(run, STEP)
			run.events = {}
		end
		return {
			chapter = c.chapter,
			stage = c.stage,
			win = run.result.win,
			stars = run.result.stars,
			wave = run.wave,
			time = run.battle.time,
			power = Story.stageInfo(chapter, c.stage, balance).recommendedPower,
			boss = run.boss.id,
		}
	end)
end)

-- 3. a repetição do cliente vê a mesma luta do servidor, mesmo com ordens chegando atrasadas
local function replayProblem(): string?
	local run = newRun()
	for wave = 1, 12 do
		local battle = run.battle
		local info = { seed = run.battleSeed, autoUlt = battle.autoUlt, players = Replay.pack(run.players), enemies = Replay.pack(run.enemies) }
		local r = Replay.new(info, RosterData, balance)
		local tick, late = 0, {}
		while run.battle == battle do
			if tick % 150 == 100 then -- liga e desliga a automática no meio da luta
				Infinite.setRunAutoUlt(run, not run.autoUlt)
				table.insert(late, { tick = tick, kind = "auto", value = run.autoUlt })
			end
			if tick % 90 == 60 and Replay.apply(battle, "ult", battle.units[1].uid) then
				table.insert(late, { tick = tick, kind = "ult", value = battle.units[1].uid })
			end
			Infinite.stepRun(run, STEP)
			tick += 1
			Replay.advance(r, tick)
			if #late > 0 and tick - late[1].tick > 10 then -- a ordem chega 10 passos depois
				Replay.command(r, table.remove(late, 1))
			end
		end
		for _, c in ipairs(late) do
			Replay.command(r, c)
		end
		if not Replay.isOver(r) then
			return `onda {wave}: a repetição não terminou junto`
		end
		for i, u in ipairs(battle.units) do
			local x = r.battle.units[i]
			if x.hp ~= u.hp or x.energy ~= u.energy or x.heroId ~= u.heroId then
				return `onda {wave}: unidade {i} ficou diferente`
			end
		end
	end
	return nil
end
local ok, problem = pcall(replayProblem)
report("repetição do cliente", if ok then problem else tostring(problem))

-- 4. save de ida e volta e animações de todos os heróis
report("save", diff(Save.migrateSave(save, balance, NOW), save, "save"))
local badAnim: string? = nil
for id, def in pairs(Atlas.heroes) do
	for _, name in ipairs({ "idle", "walk", "attack", "ultimate", "hurt", "death", "victory", "summon", "stun" }) do
		local a = Anim.resolve(def, name)
		for i = 0, 40 do
			if def.anims[a.source].frames[Anim.frameAt(a, i / 10) + 1] == nil then
				badAnim = `{id} {name}`
			end
		end
	end
end
report("animações", badAnim)

print(if failed == 0 then "Tudo certo." else `{failed} problema(s).`)
process.exit(if failed == 0 then 0 else 1)
