--!strict
-- Modo História: capítulos, fases, progresso, estrelas, recompensas e tutorial.
local Battle = require("./Battle")
local Gacha = require("./Gacha")
local Infinite = require("./Infinite")
local Rng = require("./Rng")
local Roster = require("./Roster")
local Save = require("./Save")
local Store = require("./Store")
local Util = require("./Util")

local Story = {}

Story.STAGES_PER_CHAPTER = 10
Story.TUTORIAL_STEPS = { "summon", "team", "play", "done" }

local LAST = Story.STAGES_PER_CHAPTER

function Story.stageKey(chapter: number, stage: number): string
	return `{chapter}-{stage}`
end

------------------------------------------------------------ capítulos sem fim

function Story.chaptersPerCycle(story: any): number
	return #story.chapters
end

-- Ciclo do capítulo: 1 para os capítulos 1–5, 2 para 6–10…
function Story.chapterCycle(story: any, id: number): number
	return math.floor((id - 1) / #story.chapters) + 1
end

local generated: { [any]: { [number]: any } } = setmetatable({}, { __mode = "k" }) :: any

-- Capítulo pelo número. A História não tem fim: depois dos capítulos escritos, os seguintes repetem os mesmos
-- biomas em ciclos, com as ondas continuando de onde o ciclo anterior parou. Gerados não têm diálogos.
function Story.chapterById(story: any, id: number): any
	if id ~= math.floor(id) or id < 1 then
		return nil
	end
	local n = #story.chapters
	if id <= n then
		return story.chapters[id]
	end
	local cache = generated[story]
	if not cache then
		cache = {}
		generated[story] = cache
	end
	if cache[id] then
		return cache[id]
	end
	local base = story.chapters[(id - 1) % n + 1]
	local cycle = Story.chapterCycle(story, id)
	local offset = story.chapters[n].waveEnd * (cycle - 1) -- quantas "ondas" os ciclos anteriores cobrem
	local ch = Util.merge(base, {
		id = id,
		cycle = cycle,
		waveStart = base.waveStart + offset,
		waveEnd = base.waveEnd + offset,
		unlocks = if id % n == 0 then { "nextCycle" } else {},
		dialogs = {},
	})
	cache[id] = ch
	return ch
end

-- Capítulos de um ciclo (1 = os escritos à mão)
function Story.cycleChapters(story: any, cycle: number): { any }
	local n = #story.chapters
	local out = {}
	for i = 1, n do
		out[i] = Story.chapterById(story, (cycle - 1) * n + i)
	end
	return out
end

------------------------------------------------------------ inimigos

-- Inimigos do bioma que podem aparecer; sem nenhum, usa todos os que podem
function Story.chapterPool(chapter: any, roster: { any }, manifestIds: any): { any }
	local pool = {}
	for _, id in ipairs(chapter.enemies) do
		local h = Roster.findHero(roster, id)
		if h and Roster.isSummonable(h, manifestIds) then
			table.insert(pool, h)
		end
	end
	return if #pool > 0 then pool else Roster.summonablePool(roster, manifestIds)
end

-- Chefe do capítulo; se não puder aparecer, o primeiro substituto que possa
function Story.chapterBoss(chapter: any, roster: { any }, manifestIds: any): any
	for _, id in ipairs({ chapter.boss, table.unpack(chapter.bossFallbacks) }) do
		local h = Roster.findHero(roster, id)
		if h and Roster.isSummonable(h, manifestIds) then
			return h
		end
	end
	return Roster.summonablePool(roster, manifestIds)[1]
end

-- "Onda equivalente" do Infinito para a força da fase (fase 1 = waveStart, fase 10 = waveEnd)
function Story.stageWaveEq(chapter: any, stage: number): number
	local k = (stage - 1) / (LAST - 1)
	return chapter.waveStart + (chapter.waveEnd - chapter.waveStart) * k
end

-- Poder sugerido: o de 3 heróis Míticos (Brigão) no nível da "onda equivalente". Só referência.
function Story.recommendedPower(eq: number, balance: any): number
	local level = math.max(1, math.ceil(eq))
	local c = balance.classes.Bruiser
	local m = balance.rarityMult.Mitico * (1 + balance.level.growthPerLevel * (level - 1))
	local p = balance.power
	local one = (c.hp * m) / p.hpDiv + c.atk * m * p.atkMult + c.def * m * p.defMult + c.spd * p.spdMult
	return Util.round((one * 3 * 0.9) / 10) * 10
end

function Story.stageInfo(chapter: any, stage: number, balance: any): any
	local waves = chapter.stageWaves[stage]
	local eq = Story.stageWaveEq(chapter, stage)
	local lastEq = eq + balance.story.waveStep * (waves - 1)
	local level = Infinite.enemyBase(eq, balance)
	local maxLevel = Infinite.enemyBase(lastEq, balance)
	return {
		chapter = chapter.id,
		stage = stage,
		waves = waves,
		eq = eq,
		enemyLevel = level,
		maxEnemyLevel = maxLevel,
		isBoss = stage == LAST,
		recommendedPower = Story.recommendedPower(lastEq, balance),
	}
end

-- Inimigos da onda waveIdx (0..) de uma fase. A última onda da fase 10 traz o chefe. Todos chegam corrompidos.
function Story.makeStoryWave(chapter: any, stage: number, waveIdx: number, pool: { any }, boss: any, rng: Rng.Rng, balance: any): { any }
	local st = balance.story
	local waves = chapter.stageWaves[stage]
	local eq = Story.stageWaveEq(chapter, stage) + st.waveStep * waveIdx
	local level, mult = Infinite.enemyBase(eq, balance)
	local base = { level = level, hpMult = mult, atkMult = mult, defMult = mult, corrupted = true }
	local last = waveIdx == waves - 1

	if last and stage == LAST and boss then
		local list = {
			Util.merge(base, {
				hero = boss,
				slot = 0,
				lane = 0.5,
				isBoss = true,
				scale = st.bossScale,
				hpMult = mult * st.bossHpMult,
				atkMult = mult * st.bossAtkMult,
			}),
		}
		for i, hero in ipairs(Infinite.pickMany(rng, pool, st.bossMinions)) do
			table.insert(list, Util.merge(base, { hero = hero, slot = 1 + i }))
		end
		return list
	end

	local w = balance.waves
	local count = math.min(w.maxCount, w.baseCount + math.floor((eq - 1) / w.countEveryWaves))
	if last then
		count = math.min(w.maxCount, count + st.lastWaveExtra)
	end
	return Infinite.formation(Infinite.pickMany(rng, pool, count), base)
end

------------------------------------------------------------ fase (corrida)

local function startStoryWave(run: any)
	local function make(i: number): { any }
		return Story.makeStoryWave(run.chapter, run.stage, i, run.pool, run.boss, run.rng, run.cfg)
	end
	run.enemies = if run.upcoming then run.upcoming.enemies else make(run.waveIdx)
	-- a próxima onda já fica sorteada, para o cliente carregar as imagens antes
	run.upcoming = if run.waveIdx + 1 < run.waves then { enemies = make(run.waveIdx + 1) } else nil
	run.players = {}
	for _, spec in ipairs(run.team) do
		if not run.fallen[spec.slot] then
			local c = run.carry[spec.slot]
			table.insert(run.players, Util.merge(spec, {
				hp = if c then c.hp else nil,
				energy = if c then c.energy else spec.energy or 0,
			}))
		end
	end
	run.battleCount += 1
	run.battleSeed = Rng.deriveSeed(run.seed, `story-wave-{run.battleCount}`)
	run.battle = Battle.createBattle({
		players = run.players,
		enemies = run.enemies,
		seed = run.battleSeed,
		balance = run.cfg,
		autoUlt = run.autoUlt,
	})
	run.wave = run.waveIdx + 1
	run.phase = "intro"
	run.phaseTime = 0
	local boss = false
	for _, e in ipairs(run.enemies) do
		boss = boss or e.isBoss == true
	end
	table.insert(run.events, { type = "waveStart", wave = run.wave, of = run.waves, boss = boss, story = true })
end

-- Uma fase: N ondas seguidas; HP e energia passam de uma onda para a outra (com uma pequena cura) e quem
-- cai fica fora até o fim da fase.
function Story.createStoryRun(o: {
	team: { any },
	chapter: any,
	stage: number,
	roster: { any },
	manifestIds: any,
	seed: number,
	balance: any,
	autoUlt: boolean?,
}): any
	local run: any = {
		kind = "story",
		cfg = o.balance,
		seed = o.seed,
		rng = Rng.createRng(Rng.deriveSeed(o.seed, `story-{o.chapter.id}-{o.stage}`)),
		chapterId = o.chapter.id,
		chapter = o.chapter,
		stage = o.stage,
		team = o.team,
		pool = Story.chapterPool(o.chapter, o.roster, o.manifestIds),
		boss = Story.chapterBoss(o.chapter, o.roster, o.manifestIds),
		waves = o.chapter.stageWaves[o.stage],
		waveIdx = 0,
		wave = 1,
		autoUlt = o.autoUlt ~= false,
		phase = "intro",
		phaseTime = 0,
		battleCount = 0,
		events = {},
		carry = {}, -- vaga → { hp, energy, maxHp }
		fallen = {}, -- vaga → true
		fallenCount = 0,
		result = nil, -- { win, stars, fallen }
	}
	startStoryWave(run)
	return run
end

function Story.starsFor(fallenCount: number, balance: any): number
	if fallenCount == 0 then
		return 3
	end
	return if fallenCount <= balance.story.twoStarsMaxFallen then 2 else 1
end

function Story.stepStoryRun(run: any, dt: number)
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
		table.insert(run.events, ev)
	end
	if run.phase == "done" then
		return
	end

	if run.phase == "fight" and run.battle.result then
		run.phase = "outro"
		run.phaseTime = 0
		for _, u in ipairs(run.battle.units) do
			if u.side == "player" then
				if u.alive then
					run.carry[u.slot] = { hp = u.hp, energy = u.energy, maxHp = u.maxHp }
				elseif not run.fallen[u.slot] then
					run.fallen[u.slot] = true
					run.fallenCount += 1
				end
			end
		end
		local ev: any
		if run.battle.result ~= "win" then
			run.result = { win = false, stars = 0, fallen = run.fallenCount }
			ev = { type = "stageLose", chapter = run.chapterId, stage = run.stage, wave = run.wave }
		elseif run.waveIdx >= run.waves - 1 then
			local stars = Story.starsFor(run.fallenCount, run.cfg)
			run.result = { win = true, stars = stars, fallen = run.fallenCount }
			ev = { type = "stageWin", chapter = run.chapterId, stage = run.stage, stars = stars }
		else
			ev = { type = "storyWaveWin", wave = run.wave, of = run.waves }
		end
		table.insert(run.events, ev)
		return
	end

	if run.phase == "outro" and run.phaseTime >= tm.waveOutroTime then
		if run.result then
			run.phase = "done"
			run.phaseTime = 0
			return
		end
		-- cura leve entre ondas
		for _, c in pairs(run.carry) do
			c.hp = math.min(c.maxHp, c.hp + c.maxHp * run.cfg.story.healBetweenWaves)
		end
		run.waveIdx += 1
		startStoryWave(run)
	end
end

------------------------------------------------------------ progresso

function Story.stageProgress(save: any, chapter: number, stage: number): any
	return save.story.stages[Story.stageKey(chapter, stage)]
end

function Story.isStageCleared(save: any, chapter: number, stage: number): boolean
	local p = Story.stageProgress(save, chapter, stage)
	return p ~= nil and (p.clears or 0) > 0
end

function Story.isStageUnlocked(save: any, chapter: number, stage: number): boolean
	if chapter == 1 and stage == 1 then
		return true
	end
	if stage > 1 then
		return Story.isStageCleared(save, chapter, stage - 1)
	end
	return Story.isStageCleared(save, chapter - 1, LAST)
end

function Story.isChapterUnlocked(save: any, chapter: number): boolean
	return Story.isStageUnlocked(save, chapter, 1)
end

function Story.isChapterCleared(save: any, chapter: number): boolean
	return Story.isStageCleared(save, chapter, LAST)
end

-- Maior ciclo já liberado
function Story.maxUnlockedCycle(save: any, story: any): number
	local c = 1
	while Story.isChapterUnlocked(save, c * #story.chapters + 1) do
		c += 1
	end
	return c
end

function Story.chapterStars(save: any, chapter: number): number
	local n = 0
	for s = 1, LAST do
		local p = Story.stageProgress(save, chapter, s)
		n += if p then p.stars or 0 else 0
	end
	return n
end

-- Próxima fase a jogar (a primeira liberada e ainda não vencida)
function Story.nextStage(save: any): any
	local c = 1
	while true do
		for s = 1, LAST do
			if not Story.isStageUnlocked(save, c, s) then
				return nil
			end
			if not Story.isStageCleared(save, c, s) then
				return { chapter = c, stage = s }
			end
		end
		c += 1
	end
end

local function chapterUnlocking(feature: string, story: any): any
	for _, c in ipairs(story.chapters) do
		if table.find(c.unlocks, feature) then
			return c
		end
	end
	return nil
end

-- Recurso liberado pela História. Recursos fora da tabela estão sempre liberados.
function Story.featureUnlocked(save: any, feature: string, story: any): boolean
	local ch = chapterUnlocking(feature, story)
	return if ch then Story.isChapterCleared(save, ch.id) else true
end

function Story.featureChapter(feature: string, story: any): number?
	local ch = chapterUnlocking(feature, story)
	return if ch then ch.id else nil
end

-- Inimigos do Infinito: os brainrots dos capítulos já liberados + os iniciais
function Story.infinitePool(save: any, story: any, roster: { any }, manifestIds: any, balance: any): { any }
	local ids: { [string]: boolean } = { [balance.start.guaranteedHero] = true }
	for _, id in ipairs(balance.start.heroes) do
		ids[id] = true
	end
	for _, c in ipairs(story.chapters) do
		if Story.isChapterUnlocked(save, c.id) then
			for _, id in ipairs(c.enemies) do
				ids[id] = true
			end
		end
	end
	local all = Roster.summonablePool(roster, manifestIds)
	local pool = Util.filter(all, function(h)
		return ids[h.id] == true
	end)
	return if #pool > 0 then pool else all
end

-- Prévia das recompensas da fase. Ouro e XP são sempre dados; o bônus, só na primeira vitória.
function Story.stageRewardPreview(save: any, chapter: any, stage: number, balance: any): any
	local st = balance.story
	local waves = chapter.stageWaves[stage]
	local eq = Story.stageWaveEq(chapter, stage)
	local first = not Story.isStageCleared(save, chapter.id, stage)
	local bonus: any = {}
	if first then
		bonus = if stage == LAST then st.bossFirstWin else st.firstWin
	end
	return {
		first = first,
		gold = Util.round((st.goldPerWave[1] + st.goldPerWave[2] * eq) * waves),
		xp = Util.round((st.xpPerWave[1] + st.xpPerWave[2] * eq) * waves),
		gems = bonus.gems or 0,
		freeSummons = bonus.freeSummons or 0,
		items = table.clone(bonus.items or {}),
	}
end

-- Registra uma fase vencida e entrega as recompensas. ctx = { roster, manifestIds, balance, now, boss? }
-- Na primeira vitória da fase 10, o chefe "volta ao normal" e entra para o time (ou vira selo).
function Story.completeStage(save: any, chapter: any, stage: number, stars: number, ctx: any): any
	local balance = ctx.balance
	local story = save.story
	local key = Story.stageKey(chapter.id, stage)
	local prev = story.stages[key] or { stars = 0, clears = 0 }
	local r = Store.boostReward(save, Story.stageRewardPreview(save, chapter, stage, balance), ctx.now)
	story.stages[key] = { stars = math.max(prev.stars or 0, stars), clears = (prev.clears or 0) + 1 }

	local levelUps = Save.applyReward(save, { gold = r.gold, xp = r.xp, gems = r.gems, items = r.items }, balance)
	save.freeSummons += r.freeSummons
	save.stats.storyWins = (save.stats.storyWins or 0) + 1

	local rescue: any = nil
	local unlocked = {}
	if r.first and stage == LAST then
		local hero = ctx.boss or Story.chapterBoss(chapter, ctx.roster, ctx.manifestIds)
		if hero then
			rescue = Util.merge(Gacha.grantHero(save, hero, balance.gacha, ctx.now), { heroId = hero.id })
		end
		unlocked = table.clone(chapter.unlocks)
	end
	if r.first and chapter.id == 1 and stage == 1 then
		story.tutorial = "done"
	end
	return Util.merge(r, {
		stars = stars,
		bestStars = story.stages[key].stars,
		levelUps = levelUps,
		rescue = rescue,
		unlocked = unlocked,
	})
end

------------------------------------------------------------ diálogos e tutorial

-- Diálogo a mostrar antes ("before") ou depois ("after") de uma fase, se ainda não visto
function Story.dialogFor(save: any, chapter: any, stage: number, when: string): string?
	local d = chapter.dialogs
	local key: string? = nil
	if when == "before" and stage == 1 then
		key = d.intro
	elseif when == "after" and stage == 5 then
		key = d.mid
	elseif when == "after" and stage == LAST then
		key = d["end"]
	end
	if not key or save.story.seen[key] then
		return nil
	end
	return key
end

function Story.markDialogSeen(save: any, key: string)
	save.story.seen[key] = true
end

-- Avança o tutorial: "summoned" (fez uma invocação), "teamDone" (fechou a tela de Heróis)
function Story.advanceTutorial(save: any, event: string): boolean
	local story = save.story
	local step = story.tutorial
	if step == "summon" and event == "summoned" then
		story.tutorial = "team"
	elseif step == "team" and event == "teamDone" then
		story.tutorial = "play"
	end
	return story.tutorial ~= step
end

return Story
