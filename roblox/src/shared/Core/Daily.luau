--!strict
-- Loja e Missões diárias. O "dia" vem do relógio do servidor + fuso fixo (balance não muda por jogador:
-- aceitar o fuso do cliente deixaria trapacear a virada do dia).
local Gacha = require("./Gacha")
local Rng = require("./Rng")
local Roster = require("./Roster")
local Save = require("./Save")
local Util = require("./Util")
local Wallet = require("./Wallet")

local Daily = {}

local DAY = 86400000
local BRASILIA = 180 -- minutos: o dia vira à meia-noite de Brasília para todos

-- Número do dia local (tzOffsetMin em minutos; 180 = horário de Brasília)
function Daily.dayKey(now: number, tzOffsetMin: number?): number
	return math.floor((now - (tzOffsetMin or 0) * 60000) / DAY)
end

-- Milissegundos até o próximo dia
function Daily.msToNextDay(now: number, tzOffsetMin: number?): number
	return DAY - ((now - (tzOffsetMin or 0) * 60000) % DAY)
end

function Daily.today(now: number): number
	return Daily.dayKey(now, BRASILIA)
end

function Daily.msToReset(now: number): number
	return Daily.msToNextDay(now, BRASILIA)
end

------------------------------------------------------------ Loja

function Daily.ensureShop(save: any, day: number): any
	if not save.shop or save.shop.day ~= day then
		save.shop = { day = day, bought = {}, freeClaimed = false }
	end
	return save.shop
end

-- Herói do dia para a oferta de Selo: sorteado entre os seus que ainda não estão no +5. nil se todos estiverem.
function Daily.featuredSealHero(save: any, roster: { any }, day: number, balance: any): any
	if save.dailySeal then -- save visto pelo cliente: o servidor já mandou quem é
		return Roster.findHero(roster, save.dailySeal)
	end
	local ids = {}
	for id, owned in pairs(save.heroes) do
		if owned.seals < balance.gacha.maxSeals and Roster.findHero(roster, id) then
			table.insert(ids, id)
		end
	end
	if #ids == 0 then
		return nil
	end
	table.sort(ids)
	local rng = Rng.createRng(Rng.deriveSeed(save.seed or 1, `shop-{day}`))
	return Roster.findHero(roster, Rng.pick(rng, ids))
end

function Daily.shopOffers(save: any, roster: { any }, day: number, balance: any): { any }
	local shop = Daily.ensureShop(save, day)
	local hero = Daily.featuredSealHero(save, roster, day, balance)
	local out = {}
	for _, o in ipairs(balance.shop.offers) do
		if not o.seal or hero then
			local bought = shop.bought[o.id] or 0
			local left = o.limit - bought
			local afford = Wallet.funds(save, o.currency, balance) >= o.price
			table.insert(out, Util.merge(o, {
				hero = if o.seal then hero else nil,
				bought = bought,
				left = left,
				afford = afford,
				ok = left > 0 and afford,
			}))
		end
	end
	return out
end

-- Compra uma oferta: { ok, reason?, got? }
function Daily.buyOffer(save: any, offerId: string, roster: { any }, day: number, balance: any, now: number): any
	local offer = Util.findId(Daily.shopOffers(save, roster, day, balance), offerId)
	if not offer then
		return { ok = false, reason = "missing" }
	end
	if offer.left <= 0 then
		return { ok = false, reason = "soldOut" }
	end
	if not offer.afford then
		return { ok = false, reason = "noMoney" }
	end
	Wallet.pay(save, offer.currency, offer.price, balance)
	save.shop.bought[offer.id] = offer.bought + 1
	save.stats.shopBuys = (save.stats.shopBuys or 0) + 1
	if offer.seal then
		local r = Gacha.grantHero(save, offer.hero, balance.gacha, now)
		return { ok = true, got = Util.merge(r, { heroId = offer.hero.id }) }
	end
	Save.addItems(save, { [offer.item] = offer.qty })
	return { ok = true, got = { item = offer.item, qty = offer.qty } }
end

function Daily.claimFreeGems(save: any, day: number, balance: any): number
	local shop = Daily.ensureShop(save, day)
	if shop.freeClaimed then
		return 0
	end
	shop.freeClaimed = true
	save.wallet.gems += balance.shop.freeGems
	return balance.shop.freeGems
end

------------------------------------------------------------ Missões

-- Começa o dia: guarda os contadores atuais como base (o progresso conta a partir daqui)
function Daily.ensureMissions(save: any, day: number, balance: any): any
	if not save.missions or save.missions.day ~= day then
		local base = {}
		for _, m in ipairs(balance.missions.list) do
			base[m.stat] = save.stats[m.stat] or 0
		end
		save.missions = { day = day, base = base, claimed = {}, allClaimed = false }
	end
	return save.missions
end

function Daily.missionList(save: any, day: number, balance: any): { any }
	local ms = Daily.ensureMissions(save, day, balance)
	return Util.map(balance.missions.list, function(m)
		local progress = math.max(0, (save.stats[m.stat] or 0) - (ms.base[m.stat] or 0))
		local done = progress >= m.goal
		local claimed = ms.claimed[m.id] == true
		return Util.merge(m, {
			progress = math.min(progress, m.goal),
			done = done,
			claimed = claimed,
			claimable = done and not claimed,
		})
	end)
end

function Daily.claimMission(save: any, id: string, day: number, balance: any): number
	local m = Util.findId(Daily.missionList(save, day, balance), id)
	if not m or not m.claimable then
		return 0
	end
	save.missions.claimed[id] = true
	save.wallet.gems += m.gems
	return m.gems
end

-- Baú de "todas completas"
function Daily.allMissionsState(save: any, day: number, balance: any): any
	local list = Daily.missionList(save, day, balance)
	local count = 0
	for _, m in ipairs(list) do
		if m.claimed then
			count += 1
		end
	end
	local all = save.missions.allClaimed
	return { ready = count == #list and not all, claimed = all, count = count, total = #list }
end

function Daily.claimAllBonus(save: any, day: number, balance: any): any
	if not Daily.allMissionsState(save, day, balance).ready then
		return nil
	end
	local b = balance.missions.allDone
	save.missions.allClaimed = true
	save.wallet.gems += b.gems
	Save.addItems(save, b.items)
	return b
end

-- Quantas coisas há para pegar (bolinha vermelha do menu)
function Daily.missionsBadge(save: any, day: number, balance: any): number
	local n = if Daily.allMissionsState(save, day, balance).ready then 1 else 0
	for _, m in ipairs(Daily.missionList(save, day, balance)) do
		if m.claimable then
			n += 1
		end
	end
	return n
end

function Daily.shopBadge(save: any, day: number): number
	return if save.shop and save.shop.day == day and save.shop.freeClaimed then 0 else 1
end

return Daily
