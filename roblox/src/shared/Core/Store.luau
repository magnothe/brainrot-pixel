--!strict
-- Loja Premium: pacotes em Robux, compras com gemas, passes, cartão diário e Turbo.
-- grantRobux() roda dentro do ProcessReceipt, no servidor: o mesmo recibo nunca entrega duas vezes.
local STORE = require("../Data/Store")
local Save = require("./Save")
local Skins = require("./Skins")
local Util = require("./Util")
local Variants = require("./Variants")
local Wallet = require("./Wallet")

local Store = {}

Store.STORE = STORE
-- Tudo o que se vende em Robux: a lista da loja e as skins que já têm arte
Store.ROBUX = table.clone(STORE.robux)
for _, skin in ipairs(Skins.LIST) do
	if Skins.ready(skin.id) then
		table.insert(Store.ROBUX, { id = skin.id, type = "product", robux = skin.robux, once = true, tab = "skins", icon = "star", skin = true })
	end
end
local MAX_RECEIPTS = 200

function Store.ensureStore(save: any): any
	save.store = save.store or {}
	local s = save.store
	s.receipts = s.receipts or {}
	s.bought = s.bought or {}
	s.passes = s.passes or {}
	s.card = s.card or { daysLeft = 0 }
	s.turboUntil = s.turboUntil or 0
	return s
end

function Store.robuxOffers(save: any, tab: string?): { any }
	local s = Store.ensureStore(save)
	local out = {}
	for _, p in ipairs(Store.ROBUX) do
		if not tab or p.tab == tab then
			local owned = p.once == true and (s.bought[p.id] or 0) > 0
			if p.pass then
				-- o 3× já vem no 5× e no Passe Brainrot
				owned = s.passes[p.pass] == true or (p.pass == "speed3" and Store.maxSpeed(save) >= 3)
			end
			if p.skin then
				owned = Skins.owned(save)[p.id] == true
			end
			if p.hero then
				local h = save.heroes[p.hero.id]
				owned = h ~= nil and h.variants ~= nil and h.variants[p.hero.variant] == true
			end
			table.insert(out, Util.merge(p, { owned = owned, double = p.firstDouble == true and not s.bought[p.id] }))
		end
	end
	return out
end

function Store.gemOffers(save: any, balance: any, tab: string?): { any }
	local have = Wallet.funds(save, "gems", balance)
	local out = {}
	for _, p in ipairs(STORE.gems) do
		if not tab or p.tab == tab then
			table.insert(out, Util.merge(p, { ok = have >= p.gems }))
		end
	end
	return out
end

local function give(save: any, grant: any?, mult: number)
	if not grant then
		return
	end
	save.wallet.gems += (grant.gems or 0) * mult
	save.wallet.gold += grant.gold or 0
	save.freeSummons += grant.freeSummons or 0
	Save.addItems(save, grant.items)
end

-- Herói comprado: já vem com a variante e, no mínimo, no nível do pacote
local function giveHero(save: any, h: any, now: number)
	local owned = save.heroes[h.id]
	if not owned then
		owned = { level = 1, seals = 0, copies = 1, obtainedAt = now }
		save.heroes[h.id] = owned
	end
	if owned.level < h.level then
		owned.level = h.level
		owned.xp = 0
	end
	Variants.addVariant(owned, h.variant)
end

-- Devolve os heróis comprados em Robux a um save recomeçado
function Store.restoreHeroes(save: any, now: number)
	local s = Store.ensureStore(save)
	for _, p in ipairs(STORE.robux) do
		if p.hero and (s.bought[p.id] or 0) > 0 then
			giveHero(save, p.hero, now)
		end
	end
end

-- O pacote dá algo que pode ser gasto em invocação (gemas ou invocações grátis)?
function Store.feedsSummon(p: any): boolean
	return p.card ~= nil or (p.grant ~= nil and ((p.grant.gems or 0) > 0 or (p.grant.freeSummons or 0) > 0))
end

-- Maior velocidade de batalha liberada: até 2× grátis; 3× e 5× com passe (o Passe Brainrot inclui o 3×)
function Store.maxSpeed(save: any): number
	local passes = Store.ensureStore(save).passes
	return if passes.speed5 then 5 elseif passes.speed3 or passes.vip then 3 else 2
end

-- Entrega um produto já pago em Robux: { ok, reason?, duplicate?, gems? }
function Store.grantRobux(save: any, productId: string, receiptId: string, now: number): any
	local s = Store.ensureStore(save)
	if table.find(s.receipts, receiptId) then
		return { ok = true, duplicate = true }
	end
	local p = Util.findId(Store.robuxOffers(save), productId)
	if not p then
		return { ok = false, reason = "missing" }
	end
	if p.owned then
		return { ok = false, reason = "owned" }
	end
	local mult = if p.double then 2 else 1
	give(save, p.grant, mult)
	if p.hero then
		giveHero(save, p.hero, now)
	end
	if p.pass then
		s.passes[p.pass] = true
	end
	if p.skin then
		Skins.give(save, p.id)
	end
	if p.card then
		s.card.daysLeft += p.card.days
	end
	s.bought[p.id] = (s.bought[p.id] or 0) + 1
	table.insert(s.receipts, receiptId)
	while #s.receipts > MAX_RECEIPTS do
		table.remove(s.receipts, 1)
	end
	return { ok = true, gems = (if p.grant then p.grant.gems or 0 else 0) * mult }
end

-- Compra com gemas (ouro, pergaminhos, Turbo)
function Store.buyWithGems(save: any, id: string, balance: any, now: number): any
	local p = Util.findId(Store.gemOffers(save, balance), id)
	if not p then
		return { ok = false, reason = "missing" }
	end
	if not p.ok then
		return { ok = false, reason = "noGems", missing = p.gems - Wallet.funds(save, "gems", balance) }
	end
	Wallet.pay(save, "gems", p.gems, balance)
	give(save, p.grant, 1)
	if p.turboMinutes then
		local s = Store.ensureStore(save)
		s.turboUntil = math.max(now, s.turboUntil) + p.turboMinutes * 60000 -- comprar de novo soma tempo
	end
	return { ok = true }
end

------------------------------------------------------------ cartão diário

function Store.cardReady(save: any, day: number): boolean
	local c = Store.ensureStore(save).card
	return c.daysLeft > 0 and c.lastDay ~= day
end

-- Gemas do dia do Cartão da Nonna. Dia sem entrar no jogo não é perdido: só conta quando coleta.
function Store.claimCard(save: any, day: number): number
	if not Store.cardReady(save, day) then
		return 0
	end
	local gems = 0
	for _, p in ipairs(STORE.robux) do
		if p.card then
			gems = p.card.gemsPerDay
			break
		end
	end
	local c = save.store.card
	c.daysLeft -= 1
	c.lastDay = day
	save.wallet.gems += gems
	return gems
end

------------------------------------------------------------ multiplicadores

function Store.turboLeft(save: any, now: number): number
	return math.max(0, Store.ensureStore(save).turboUntil - now)
end

-- Multiplicadores ativos. O Turbo vale só jogando (não no baú de quando você está fora).
function Store.rewardMults(save: any, now: number, idle: boolean?): any
	local s = Store.ensureStore(save)
	local m: any = { gold = 1, xp = 1, scroll = 1, gems = 1 }
	local function apply(b: any)
		for k, v in pairs(b) do
			m[k] *= v
		end
	end
	for id, b in pairs(STORE.passes) do
		if s.passes[id] then
			apply(b)
		end
	end
	if not idle and Store.turboLeft(save, now) > 0 then
		apply(STORE.turbo)
	end
	if save.paidRandomBlocked then
		m.gems = 1 -- onde a lei proíbe sorteio pago, o passe não rende gemas (elas viram invocação)
	end
	return m
end

-- Recompensa com os multiplicadores aplicados
function Store.boostReward(save: any, reward: any, now: number, idle: boolean?): any
	local m = Store.rewardMults(save, now, idle)
	local items = {}
	for id, n in pairs(reward.items or {}) do
		items[id] = if string.sub(id, 1, 7) == "scroll_" then n * m.scroll else n
	end
	return Util.merge(reward, {
		gold = Util.round((reward.gold or 0) * m.gold),
		xp = Util.round((reward.xp or 0) * m.xp),
		gems = Util.round((reward.gems or 0) * m.gems),
		items = items,
	})
end

return Store
