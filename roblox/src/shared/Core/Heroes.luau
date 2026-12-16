--!strict
-- Heróis: evolução (pergaminhos + ouro), time, poder e listagem.
local Infinite = require("./Infinite")
local Roster = require("./Roster")
local Save = require("./Save")
local Stats = require("./Stats")
local Util = require("./Util")
local Wallet = require("./Wallet")
local Weapons = require("./Weapons")

local Heroes = {}

Heroes.SCROLL_IDS = { "scroll_s", "scroll_m", "scroll_l" }
Heroes.SLOT_KEYS = { "frontLeft", "frontRight", "backLeft", "backRight" }
Heroes.SORTS = { "power", "level", "rarity", "name" }

-- XP de herói para ir do nível L ao L+1
function Heroes.heroXpToNext(level: number, balance: any): number
	return Util.round(balance.level.xpBase * level ^ balance.level.xpExp)
end

function Heroes.maxLevel(owned: any, balance: any): number
	return if owned and owned.awakened then balance.awaken.newMax else balance.level.max
end

-- save: só o inventário e se a conta é de desenvolvedor importam
function Heroes.scrollCount(save: any, id: string, balance: any): number
	return if Wallet.isInfinite(save, "scrolls", balance) then math.huge else save.inventory[id] or 0
end

function Heroes.scrollXpAvailable(save: any, balance: any): number
	local sum = 0
	for _, id in ipairs(Heroes.SCROLL_IDS) do
		sum += Heroes.scrollCount(save, id, balance) * balance.level.scrolls[id]
	end
	return sum
end

-- Escolhe pergaminhos para cobrir o XP com o menor desperdício: grandes enquanto cabem, e fecha com o
-- menor que cobre o resto. Devolve { use, xp } ou nil se não houver o bastante.
function Heroes.planScrolls(save: any, need: number, balance: any): any
	local use: { [string]: number } = {}
	if need <= 0 then
		return { use = use, xp = 0 }
	end
	local values = balance.level.scrolls
	local left: { [string]: number } = {}
	for _, id in ipairs(Heroes.SCROLL_IDS) do
		left[id] = Heroes.scrollCount(save, id, balance)
	end
	local desc = Util.stableSort(Heroes.SCROLL_IDS, function(a, b)
		return values[b] - values[a]
	end)
	local asc = Util.stableSort(Heroes.SCROLL_IDS, function(a, b)
		return values[a] - values[b]
	end)
	local xp = 0
	local function take(id: string)
		left[id] -= 1
		use[id] = (use[id] or 0) + 1
		xp += values[id]
	end

	for _, id in ipairs(desc) do
		while left[id] > 0 and xp + values[id] <= need do
			take(id)
		end
	end
	while xp < need do
		local rest = need - xp
		local choice: string? = nil
		for _, id in ipairs(asc) do
			if left[id] > 0 and values[id] >= rest then
				choice = id
				break
			end
		end
		if not choice then
			for _, id in ipairs(desc) do
				if left[id] > 0 then
					choice = id
					break
				end
			end
		end
		if not choice then
			return nil
		end
		take(choice)
	end
	return { use = use, xp = xp }
end

-- O que falta para subir 1 nível: { ok, reason?, gold, xpNeed, plan? }
function Heroes.levelUpQuote(save: any, id: string, balance: any): any
	local owned = save.heroes[id]
	if not owned then
		return { ok = false, reason = "notOwned", gold = 0, xpNeed = 0 }
	end
	if owned.level >= Heroes.maxLevel(owned, balance) then
		return { ok = false, reason = "maxLevel", gold = 0, xpNeed = 0 }
	end
	local gold = Stats.levelUpGoldCost(owned.level, balance)
	local xpNeed = math.max(0, Heroes.heroXpToNext(owned.level, balance) - (owned.xp or 0))
	local plan = Heroes.planScrolls(save, xpNeed, balance)
	if not plan then
		return { ok = false, reason = "noScrolls", gold = gold, xpNeed = xpNeed }
	end
	if Wallet.funds(save, "gold", balance) < gold then
		return { ok = false, reason = "noGold", gold = gold, xpNeed = xpNeed, plan = plan }
	end
	return { ok = true, gold = gold, xpNeed = xpNeed, plan = plan }
end

-- Sobe até `times` níveis (para quando faltar ouro/pergaminho ou no máximo): { levels, gold, used, reason? }
function Heroes.levelUp(save: any, id: string, balance: any, times: number?): any
	local owned = save.heroes[id]
	local out: any = { levels = 0, gold = 0, used = {} }
	for _ = 1, times or 1 do
		local q = Heroes.levelUpQuote(save, id, balance)
		if not q.ok then
			out.reason = q.reason
			break
		end
		Wallet.pay(save, "gold", q.gold, balance)
		out.gold += q.gold
		for sid, n in pairs(q.plan.use) do
			if not Wallet.isInfinite(save, "scrolls", balance) then
				save.inventory[sid] -= n
			end
			out.used[sid] = (out.used[sid] or 0) + n
		end
		-- sobra de XP fica guardada para o próximo nível
		owned.xp = (owned.xp or 0) + q.plan.xp - Heroes.heroXpToNext(owned.level, balance)
		owned.level += 1
		out.levels += 1
	end
	if owned and owned.level >= Heroes.maxLevel(owned, balance) then
		owned.xp = 0
	end
	if out.levels > 0 then
		save.stats.levelUps = (save.stats.levelUps or 0) + out.levels
	end
	return out
end

------------------------------------------------------------ status e poder

function Heroes.heroInfo(save: any, hero: any, balance: any): any
	local owned = save.heroes[hero.id]
	local level = if owned then owned.level else 1
	local seals = if owned then owned.seals else 0
	local variant = (owned and owned.variant) or "normal"
	local weapon = if owned and owned.weapon then Weapons.find(save, owned.weapon) else nil
	local stats = Weapons.applyTo(Stats.heroStats(hero, level, seals, balance, variant), weapon)
	return {
		hero = hero,
		owned = owned,
		level = level,
		seals = seals,
		variant = variant,
		weapon = weapon,
		stats = stats,
		power = Stats.power(stats, balance),
	}
end

function Heroes.teamPowerOf(save: any, roster: { any }, teamIdx: number, balance: any): number
	local team = save.teams[teamIdx + 1]
	local total = 0
	for _, id in ipairs(if team then team.slots else {}) do
		local hero = if id then Roster.findHero(roster, id) else nil
		if hero and save.heroes[id] then
			total += Heroes.heroInfo(save, hero, balance).power
		end
	end
	return total
end

------------------------------------------------------------ time (teamIdx 0..2, slot 0..3, como na web)

function Heroes.teamCount(save: any, teamIdx: number): number
	local n = 0
	for _, id in ipairs(save.teams[teamIdx + 1].slots) do
		if id then
			n += 1
		end
	end
	return n
end

-- Coloca um herói numa vaga. Se ele já estiver em outra vaga do mesmo time, troca com quem estiver no destino.
function Heroes.assignSlot(save: any, teamIdx: number, slot: number, heroId: string): boolean
	if slot < 0 or slot >= Save.TEAM_SLOTS or not save.heroes[heroId] then
		return false
	end
	local slots = save.teams[teamIdx + 1].slots
	local from = table.find(slots, heroId)
	if from == slot + 1 then
		return true
	end
	local occupant = slots[slot + 1]
	slots[slot + 1] = heroId
	if from then
		slots[from] = occupant
	end
	return true
end

-- Remove da vaga. O time ativo nunca fica vazio.
function Heroes.clearSlot(save: any, teamIdx: number, slot: number): boolean
	local slots = save.teams[teamIdx + 1].slots
	if not slots[slot + 1] then
		return false
	end
	if teamIdx == save.activeTeam and Heroes.teamCount(save, teamIdx) <= 1 then
		return false
	end
	slots[slot + 1] = false
	return true
end

-- Primeira vaga livre (frente primeiro), ou -1
function Heroes.firstFreeSlot(save: any, teamIdx: number): number
	local i = table.find(save.teams[teamIdx + 1].slots, false)
	return if i then i - 1 else -1
end

-- O que dá para fazer agora (aviso "!"): heróis do time ativo que já podem subir de nível, e vaga livre no time
-- quando sobra herói. Devolve os heróis prontos e quantas coisas há ao todo.
function Heroes.todo(save: any, balance: any): ({ [string]: boolean }, number)
	local ready: { [string]: boolean } = {}
	local n = 0
	for _, id in ipairs(save.teams[save.activeTeam + 1].slots) do
		if id and not ready[id] and Heroes.levelUpQuote(save, id, balance).ok then
			ready[id] = true
			n += 1
		end
	end
	local owned = 0
	for _ in pairs(save.heroes) do
		owned += 1
	end
	if Heroes.teamCount(save, save.activeTeam) < math.min(owned, Save.TEAM_SLOTS) then
		n += 1
	end
	return ready, n
end

-- Melhor time: os 4 heróis de mais poder, com quem luta de perto na frente e quem ataca de longe atrás.
-- Devolve true se o time mudou.
function Heroes.bestTeam(save: any, roster: { any }, teamIdx: number, balance: any): boolean
	local team = save.teams[teamIdx + 1]
	local best = {}
	for i, info in ipairs(Heroes.listOwned(save, roster, balance, { sort = "power" })) do
		if i > Save.TEAM_SLOTS then
			break
		end
		table.insert(best, info.hero)
	end
	if #best == 0 or not team then
		return false
	end
	local slots = table.create(Save.TEAM_SLOTS, false)
	for _, spec in ipairs(Infinite.formation(best, {})) do
		slots[spec.slot + 1] = spec.hero.id
	end
	local same = true
	for i = 1, Save.TEAM_SLOTS do
		same = same and (slots[i] or false) == (team.slots[i] or false)
	end
	if same then
		return false
	end
	team.slots = slots
	return true
end

function Heroes.setActiveTeam(save: any, teamIdx: number): boolean
	if Heroes.teamCount(save, teamIdx) == 0 then
		return false
	end
	save.activeTeam = teamIdx
	return true
end

------------------------------------------------------------ listagem

-- Filtra e ordena os heróis do jogador: f = { search?, cls?, rarity?, sort? }
function Heroes.listOwned(save: any, roster: { any }, balance: any, f: any?): { any }
	local o = f or {}
	local q = string.lower(o.search or "")
	local list = {}
	for _, h in ipairs(roster) do
		if
			save.heroes[h.id]
			and (q == "" or string.find(string.lower(h.name), q, 1, true))
			and (not o.cls or h.class == o.cls)
			and (not o.rarity or h.rarity == o.rarity)
		then
			table.insert(list, Heroes.heroInfo(save, h, balance))
		end
	end
	return Util.stableSort(list, function(a, b)
		local byPower = b.power - a.power
		if o.sort == "level" then
			return if a.level ~= b.level then b.level - a.level else byPower
		elseif o.sort == "rarity" then
			local d = Roster.rarityIndex(b.hero.rarity) - Roster.rarityIndex(a.hero.rarity)
			return if d ~= 0 then d else byPower
		elseif o.sort == "name" then
			local x, y = string.lower(a.hero.name), string.lower(b.hero.name)
			return if x == y then 0 elseif x < y then -1 else 1
		end
		return byPower
	end)
end

return Heroes
