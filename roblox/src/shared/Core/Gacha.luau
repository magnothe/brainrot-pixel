--!strict
-- Invocação (gacha). Recebe o save, devolve os resultados e altera o save. Só roda no servidor.
-- O sorteio usa a semente guardada no save (save.gacha.rng).
local Rng = require("./Rng")
local Roster = require("./Roster")
local Util = require("./Util")
local Variants = require("./Variants")
local Wallet = require("./Wallet")

local Gacha = {}

local RARITIES = Roster.RARITIES
local rarityIndex = Roster.rarityIndex

Gacha.BANNERS = { "featured", "standard" }
Gacha.PULL_COUNTS = { 1, 10, 50 }
Gacha.FREE_MAX = 50 -- invocações grátis abertas de uma vez, no máximo ("Abrir todas")

-- Quantas grátis o "Abrir todas" abre agora
function Gacha.freeBatch(save: any): number
	return math.min(save.freeSummons or 0, Gacha.FREE_MAX)
end

function Gacha.ensureGachaState(save: any): any
	save.gacha = save.gacha or {}
	local g = save.gacha
	g.pityMythic = g.pityMythic or 0 -- invocações desde o último Mítico
	g.pityLegendary = g.pityLegendary or 0 -- invocações desde o último Lendário ou melhor
	g.total = g.total or 0
	g.rng = g.rng or Rng.createRng(Rng.deriveSeed(save.seed or 1, "gacha"))
	return g
end

-- Sorteia uma raridade pelas chances (%). Com minRarity, só raridades iguais ou melhores (pesos mantidos).
function Gacha.rollRarity(rng: Rng.Rng, rates: any, minRarity: string?): string
	local min = if minRarity then rarityIndex(minRarity) else 0
	local options = Util.filter(RARITIES, function(r)
		return rarityIndex(r) >= min
	end)
	local total = 0
	for _, r in ipairs(options) do
		total += rates[r]
	end
	local x = Rng.next(rng) * total
	for _, r in ipairs(options) do
		x -= rates[r]
		if x < 0 then
			return r
		end
	end
	return options[#options]
end

-- Ainda não tirou nenhum Mítico? (bônus de iniciante). Saves antigos: olha os heróis que já tem.
function Gacha.isBeginner(save: any, roster: { any }): boolean
	local got = save.gacha and save.gacha.gotMythic
	if got ~= nil then
		return not got
	end
	for id in pairs(save.heroes or {}) do
		local h = Roster.findHero(roster, id)
		if h and h.rarity == "Mitico" then
			return false
		end
	end
	return true
end

-- Bônus de iniciante: Mítico × mult (o ganho sai de Comum e Raro) e a garantia de Mítico chega antes
function Gacha.beginnerCfg(cfg: any): any
	local b = cfg.firstMythic
	local r = cfg.rates
	local myt = r.Mitico * b.mult
	local low = r.Comum + r.Raro
	local left = math.max(0, low - (myt - r.Mitico))
	return Util.merge(cfg, {
		rates = Util.merge(r, { Comum = (r.Comum / low) * left, Raro = (r.Raro / low) * left, Mitico = myt }),
		pityMythic = math.min(cfg.pityMythic, b.pity),
	})
end

-- Chances com Sorte: Lendário e Mítico × luck; o que eles ganham sai de Comum e Raro (Épico não muda)
function Gacha.luckyRates(rates: any, luck: number): any
	if luck == 1 then
		return rates
	end
	local leg, myt = rates.Lendario * luck, rates.Mitico * luck
	local low = rates.Comum + rates.Raro
	local left = math.max(0, 100 - rates.Epico - leg - myt)
	return Util.merge(rates, {
		Comum = (rates.Comum / low) * left,
		Raro = (rates.Raro / low) * left,
		Lendario = leg,
		Mitico = myt,
	})
end

-- Banner em destaque: 2 Lendários/Míticos que trocam a cada N dias
function Gacha.featuredBanner(pool: { any }, now: number, balance: any): any
	local cfg = balance.gacha
	local period = cfg.featuredRotationDays * 86400000
	local idx = math.floor(now / period)
	local bag = Util.filter(pool, function(h)
		return rarityIndex(h.rarity) >= rarityIndex("Lendario")
	end)
	local heroes = {}
	local rng = Rng.createRng(Rng.deriveSeed(idx + 1, "featured"))
	while #heroes < cfg.featuredCount and #bag > 0 do
		table.insert(heroes, table.remove(bag, math.floor(Rng.next(rng) * #bag) + 1))
	end
	return { heroes = heroes, startsAt = idx * period, endsAt = (idx + 1) * period }
end

local function ofRarity(list: { any }, rarity: string): { any }
	return Util.filter(list, function(h)
		return h.rarity == rarity
	end)
end

local function pickHero(rng: Rng.Rng, rarity: string, pool: { any }, banner: string, featured: { any }, cfg: any): (any, boolean)
	local list = ofRarity(pool, rarity)
	if #list == 0 then
		return nil, false
	end
	if banner == "featured" then
		local feat = ofRarity(featured, rarity)
		if #feat > 0 and Rng.next(rng) < cfg.featuredShare then
			return Rng.pick(rng, feat), true
		end
	end
	local hero = Rng.pick(rng, list)
	return hero, Util.findId(featured, hero.id) ~= nil
end

-- Raridade desta invocação, aplicando as garantias. Atualiza os contadores.
local function pityRarity(g: any, rng: Rng.Rng, cfg: any, minRarity: string?, rarityHas: { [string]: boolean }): (string, string?)
	g.pityMythic += 1
	g.pityLegendary += 1
	local rarity: string
	local pity: string? = nil
	if g.pityMythic >= cfg.pityMythic then
		rarity = "Mitico"
		pity = "mythic"
	elseif g.pityLegendary >= cfg.pityLegendary then
		rarity = Gacha.rollRarity(rng, cfg.rates, "Lendario")
		-- "Lendário ou melhor" garante um HERÓI: se a raridade não tem herói, sobe
		local i = rarityIndex(rarity) + 1
		while not rarityHas[RARITIES[i]] and i < #RARITIES do
			i += 1
		end
		if rarityHas[RARITIES[i]] then
			rarity = RARITIES[i]
		end
		pity = "legendary"
	else
		rarity = Gacha.rollRarity(rng, cfg.rates, minRarity)
		if minRarity then
			pity = "tenPull"
		end
	end
	if rarity == "Mitico" then
		g.pityMythic = 0
		g.gotMythic = true
	end
	if rarityIndex(rarity) >= rarityIndex("Lendario") then
		g.pityLegendary = 0
	end
	return rarity, pity
end

-- Entrega um herói: novo, ou cópia (vira selo; com selos no máximo, vira moeda).
-- A variante fica registrada mesmo numa cópia, e a melhor passa a ser a equipada.
function Gacha.grantHero(save: any, hero: any, cfg: any, now: number, wanted: string?): any
	local variant = wanted or "normal"
	local owned = save.heroes[hero.id]
	if not owned then
		save.heroes[hero.id] = {
			level = 1,
			seals = 0,
			copies = 1,
			obtainedAt = now,
			variant = variant,
			variants = { normal = true, [variant] = true },
		}
		return { isNew = true, coins = 0, variant = variant, newVariant = variant ~= "normal" }
	end
	local newVariant = variant ~= "normal" and Variants.addVariant(owned, variant)
	owned.copies = (owned.copies or 1) + 1
	if owned.seals < cfg.maxSeals then
		owned.seals += 1
		return { isNew = false, seal = owned.seals, coins = 0, variant = variant, newVariant = newVariant }
	end
	local coins = cfg.dupCoins[hero.rarity] or 0
	save.wallet.brainCoins += coins
	return { isNew = false, coins = coins, variant = variant, newVariant = newVariant }
end

local function grantFallback(save: any, rarity: string, cfg: any): any
	local fb = cfg.fallback[rarity] or {}
	for id, n in pairs(fb.items or {}) do
		save.inventory[id] = (save.inventory[id] or 0) + n
	end
	save.wallet.brainCoins += fb.brainCoins or 0
	return { items = table.clone(fb.items or {}), coins = fb.brainCoins or 0 }
end

local function luckOption(balance: any, luck: number): any
	for _, l in ipairs(balance.gacha.luck) do
		if l.mult == luck then
			return l
		end
	end
	return nil
end

-- Moedas aceitas na invocação: gemas, ou ouro (mais caro, em balance.gacha.goldCosts)
Gacha.PULL_CURRENCIES = { "gems", "gold" }

-- Preço em gemas (ou em ouro). Com Sorte, o preço é multiplicado.
function Gacha.pullCost(count: number, balance: any, luck: number?, currency: string?): number
	local opt = luckOption(balance, luck or 1)
	local list = if currency == "gold" then balance.gacha.goldCosts else balance.gacha.costs
	local base = list and list[tostring(count)]
	return if opt and base then Util.round(base * opt.cost) else math.huge
end

-- Pode invocar? nil = sim, ou o motivo.
function Gacha.canSummon(save: any, o: { count: number, free: boolean?, luck: number?, currency: string? }, balance: any): string?
	local luck = o.luck or 1
	local currency = o.currency or "gems"
	if o.free then -- grátis: de 1 até FREE_MAX de uma vez ("Abrir todas"), sempre sem Sorte
		local n = o.count
		local ok = type(n) == "number" and n == math.floor(n) and n >= 1 and n <= Gacha.FREE_MAX
		return if ok and luck == 1 and save.freeSummons >= n then nil else "noFree"
	end
	if not table.find(Gacha.PULL_COUNTS, o.count) or not luckOption(balance, luck) then
		return "invalid"
	end
	local cost = Gacha.pullCost(o.count, balance, luck, currency)
	if not table.find(Gacha.PULL_CURRENCIES, currency) or cost == math.huge then
		return "invalid"
	end
	if Wallet.funds(save, currency, balance) >= cost then
		return nil
	end
	return if currency == "gold" then "noGold" else "noGems"
end

-- Invoca ×1/×10/×50. ×10 garante pelo menos 1 Épico; ×50 = 5 blocos de ×10, cada um com a garantia.
-- Grátis (free): count invocações de ×1, uma grátis cada (sem a garantia do ×10).
-- ctx = { roster, manifestIds, balance, now }. Devolve { ok, error?, cost, results }.
function Gacha.summon(save: any, o: { banner: string?, count: number, free: boolean?, luck: number?, currency: string? }, ctx: any): any
	local balance = ctx.balance
	local luck = o.luck or 1
	local err = Gacha.canSummon(save, o, balance)
	if err then
		return { ok = false, error = err, cost = 0, results = {} }
	end
	local count = o.count
	local banner = o.banner or "standard"
	local cfg = Util.merge(balance.gacha, { rates = Gacha.luckyRates(balance.gacha.rates, luck) })

	local g = Gacha.ensureGachaState(save)
	local rng = g.rng
	if g.gotMythic == nil then
		g.gotMythic = not Gacha.isBeginner(save, ctx.roster)
	end
	local bcfg = Gacha.beginnerCfg(cfg)
	local pool = Roster.summonablePool(ctx.roster, ctx.manifestIds)
	local featured = if banner == "featured" then Gacha.featuredBanner(pool, ctx.now, balance).heroes else {}
	local rarityHas: { [string]: boolean } = {}
	for _, h in ipairs(pool) do
		rarityHas[h.rarity] = true
	end
	local currency = o.currency or "gems"
	local cost = if o.free then 0 else Gacha.pullCost(count, balance, luck, currency)
	if o.free then
		save.freeSummons -= count
	else
		Wallet.pay(save, currency, cost, balance)
	end

	local results = {}
	local minIdx = rarityIndex(cfg.tenPullMinRarity)
	local size = if o.free then 1 else math.min(count, 10)
	for _ = 1, if o.free then count else math.max(1, count / 10) do
		local hasMin = false
		for i = 1, size do
			local last = size == 10 and i == size
			local rarity, pity = pityRarity(g, rng, if g.gotMythic then cfg else bcfg, if last and not hasMin then cfg.tenPullMinRarity else nil, rarityHas)
			if rarityIndex(rarity) >= minIdx then
				hasMin = true
			end
			local hero, isFeatured = pickHero(rng, rarity, pool, banner, featured, cfg)
			local r: any = { rarity = rarity, pity = pity, featured = isFeatured }
			if hero then
				r.heroId = hero.id
				r = Util.merge(r, Gacha.grantHero(save, hero, cfg, ctx.now, Variants.rollVariant(rng, balance)))
			else
				r.fallback = grantFallback(save, rarity, cfg)
			end
			table.insert(results, r)
		end
	end
	g.total += count
	save.stats.summons = (save.stats.summons or 0) + count
	return { ok = true, cost = cost, results = results }
end

-- Melhor raridade de uma lista de resultados (para a cor da caixa)
function Gacha.bestRarity(results: { any }): string
	local best = "Comum"
	for _, r in ipairs(results) do
		if rarityIndex(r.rarity) > rarityIndex(best) then
			best = r.rarity
		end
	end
	return best
end

-- A invocação automática para quando sai Lendário ou melhor, ou faltam gemas
function Gacha.shouldStopAuto(save: any, lastResults: { any }, balance: any, luck: number?, currency: string?): string?
	local stopIdx = rarityIndex(balance.gacha.autoStopAt)
	for _, r in ipairs(lastResults) do
		if r.heroId and rarityIndex(r.rarity) >= stopIdx then
			return "gotRare"
		end
	end
	if Wallet.funds(save, currency or "gems", balance) < Gacha.pullCost(10, balance, luck, currency) then
		return if currency == "gold" then "noGold" else "noGems"
	end
	return nil
end

-- Chances de cada raridade com Sorte e, se for o caso, o bônus de iniciante
function Gacha.oddsRates(balance: any, luck: number, beginner: boolean?): any
	local cfg = balance.gacha
	local lucky = Gacha.luckyRates(cfg.rates, luck)
	return if beginner then Gacha.beginnerCfg(Util.merge(cfg, { rates = lucky })).rates else lucky
end

-- Tabela para "Ver chances": por raridade e por herói
function Gacha.oddsTable(pool: { any }, balance: any, banner: string?, now: number, luck: number?, beginner: boolean?): { any }
	local cfg = balance.gacha
	local rates = Gacha.oddsRates(balance, luck or 1, beginner)
	local featured = if banner == "featured" then Gacha.featuredBanner(pool, now, balance).heroes else {}
	return Util.map(RARITIES, function(rarity)
		local rate = rates[rarity]
		local heroes = ofRarity(pool, rarity)
		local feat = ofRarity(featured, rarity)
		local per = Util.map(heroes, function(h)
			local isF = Util.findId(feat, h.id) ~= nil
			local p = rate / #heroes
			if #feat > 0 then
				p = rate * ((if isF then cfg.featuredShare / #feat else 0) + (1 - cfg.featuredShare) / #heroes)
			end
			return { id = h.id, name = h.name, rate = p, featured = isF }
		end)
		return { rarity = rarity, rate = rate, heroes = per, fallback = if #heroes > 0 then nil else cfg.fallback[rarity] }
	end)
end

return Gacha
