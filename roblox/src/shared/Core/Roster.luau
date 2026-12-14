--!strict
-- Regras sobre a lista de heróis.
local Util = require("./Util")

local Roster = {}

Roster.RARITIES = { "Comum", "Raro", "Epico", "Lendario", "Mitico" }
Roster.CLASSES = { "Tank", "Bruiser", "Melee", "Assassin", "Ranged", "Caster", "Support" }

-- 0 (Comum) a 4 (Mítico)
function Roster.rarityIndex(rarity: string): number
	local i = table.find(Roster.RARITIES, rarity)
	if not i then
		error(`Raridade desconhecida: {rarity}`)
	end
	return i - 1
end

function Roster.rarityStars(rarity: string): number
	return Roster.rarityIndex(rarity) + 1
end

function Roster.hasSprite(entry: any): boolean
	return entry.sprites == "pronto" or entry.sprites == "parcial"
end

-- manifestIds: { [id] = true } com os heróis que têm imagem e estão ligados (nil = não checar)
function Roster.isSummonable(entry: any, manifestIds: { [string]: boolean }?): boolean
	if not Roster.hasSprite(entry) then
		return false
	end
	return if manifestIds then manifestIds[entry.id] == true else true
end

function Roster.summonablePool(roster: { any }, manifestIds: { [string]: boolean }?): { any }
	return Util.filter(roster, function(e)
		return Roster.isSummonable(e, manifestIds)
	end)
end

function Roster.findHero(roster: { any }, id: any): any
	return Util.findId(roster, id)
end

return Roster
