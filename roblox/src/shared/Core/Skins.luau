--!strict
-- Skins: trocam só o desenho do herói e as faíscas em volta dele, nunca a força.
-- Uma skin só existe para o jogador quando a arte dela já foi montada (Data/Atlas).
local Atlas = require("../Data/Atlas")
local SkinsData = require("../Data/Skins")
local Util = require("./Util")
local Wallet = require("./Wallet")

local Skins = {}

Skins.LIST = SkinsData.list

function Skins.def(id: any): any
	return Util.findId(Skins.LIST, id)
end

function Skins.ready(id: string): boolean
	return Atlas.heroes[id] ~= nil
end

-- As skins que o jogador comprou ficam junto das compras: não somem ao recomeçar o jogo
function Skins.owned(save: any): { [string]: boolean }
	save.store = save.store or {}
	save.store.skins = save.store.skins or {}
	return save.store.skins
end

function Skins.give(save: any, id: string)
	local def = Skins.def(id)
	if not def then
		return
	end
	Skins.owned(save)[id] = true
	if save.heroes[def.hero] then
		save.heroes[def.hero].skin = id -- comprou, já veste
	end
end

-- Pode comprar? Precisa ter o herói, para ninguém pagar pelo que não pode usar.
function Skins.canBuy(save: any, id: string): boolean
	local def = Skins.def(id)
	return def ~= nil and Skins.ready(id) and save.heroes[def.hero] ~= nil and not Skins.owned(save)[id]
end

-- Moeda do jogo em que ela também é vendida
function Skins.price(def: any): (string, number)
	if def.gems then
		return "gems", def.gems
	end
	return "gold", def.gold
end

function Skins.buy(save: any, id: string, balance: any): any
	if not Skins.canBuy(save, id) then
		return { ok = false, reason = "missing" }
	end
	local coin, price = Skins.price(Skins.def(id))
	local have = Wallet.funds(save, coin, balance)
	if have < price then
		return { ok = false, reason = "noFunds", coin = coin, missing = price - have }
	end
	Wallet.pay(save, coin, price, balance)
	Skins.give(save, id)
	return { ok = true }
end

-- id = false tira a skin
function Skins.equip(save: any, heroId: string, id: any): boolean
	local own = save.heroes[heroId]
	if not own then
		return false
	end
	if id == false then
		own.skin = nil
		return true
	end
	local def = Skins.def(id)
	if not def or def.hero ~= heroId or not Skins.owned(save)[id] then
		return false
	end
	own.skin = id
	return true
end

-- Skin que o herói está usando (nil = nenhuma, ou a arte dela saiu do jogo)
function Skins.worn(own: any): string?
	return if own and own.skin and Skins.ready(own.skin) then own.skin else nil
end

return Skins
