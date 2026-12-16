--!strict
-- Vender herói por gemas (mesmas regras de src/core/sell.js).
-- Cada herói só pode ser vendido UMA vez (save.sold[id]): se ele voltar numa invocação, fica com o jogador,
-- mas não vende de novo. Assim invocar (com gemas ou ouro) e vender nunca vira uma fábrica de gemas.
-- O herói sai inteiro (nível, selos, variantes); a arma que ele usava volta para a Bolsa.
local Skins = require("./Skins")
local Store = require("./Store")

local Sell = {}

-- Gemas que o herói vale: preço da raridade × a melhor variante que o jogador tem dele (owned = save.heroes[id])
function Sell.price(hero: any, balance: any, owned: any?): number
	local variant = if owned and owned.variant then owned.variant else "normal"
	local mult = if balance.sell.variantMult then balance.sell.variantMult[variant] or 1 else 1
	return (balance.sell.gems[hero.rarity] or 0) * mult
end

function Sell.wasSold(save: any, id: string): boolean
	return save.sold ~= nil and save.sold[id] == true
end

-- Está em algum dos times salvos?
function Sell.inAnyTeam(save: any, id: string): boolean
	for _, tm in ipairs(save.teams) do
		if table.find(tm.slots, id) then
			return true
		end
	end
	return false
end

-- Herói que veio de um pacote pago em Robux (ele volta sozinho ao recomeçar o jogo)
local function boughtWithRobux(save: any, id: string): boolean
	local bought = Store.ensureStore(save).bought
	for _, p in ipairs(Store.STORE.robux) do
		if p.hero and p.hero.id == id and (bought[p.id] or 0) > 0 then
			return true
		end
	end
	return false
end

local function hasBoughtSkin(save: any, id: string): boolean
	local owned = Skins.owned(save)
	for _, s in ipairs(Skins.LIST) do
		if s.hero == id and owned[s.id] then
			return true
		end
	end
	return false
end

-- nil = pode vender; senão o motivo: notOwned, soldBefore, inTeam, minHeroes, skin, paid
function Sell.block(save: any, id: string, balance: any): string?
	if not save.heroes[id] then
		return "notOwned"
	elseif Sell.wasSold(save, id) then
		return "soldBefore"
	elseif Sell.inAnyTeam(save, id) then
		return "inTeam"
	end
	local n = 0
	for _ in pairs(save.heroes) do
		n += 1
	end
	if n <= balance.sell.minKeep then
		return "minHeroes"
	elseif hasBoughtSkin(save, id) then
		return "skin"
	elseif boughtWithRobux(save, id) then
		return "paid"
	end
	return nil
end

-- { ok, reason?, gems }
function Sell.sell(save: any, hero: any, balance: any): any
	local reason = Sell.block(save, hero.id, balance)
	if reason then
		return { ok = false, reason = reason, gems = 0 }
	end
	local gems = Sell.price(hero, balance, save.heroes[hero.id])
	save.heroes[hero.id] = nil
	save.sold = save.sold or {}
	save.sold[hero.id] = true
	save.wallet.gems += gems
	return { ok = true, gems = gems }
end

return Sell
