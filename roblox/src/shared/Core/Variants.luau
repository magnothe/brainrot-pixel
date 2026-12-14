--!strict
-- Variantes de um herói (Normal, Dourado, Diamante, Arco-íris, Cósmico).
local Rng = require("./Rng")
local Util = require("./Util")

local Variants = {}

Variants.VARIANT_IDS = { "normal", "gold", "diamond", "rainbow", "cosmic" }

function Variants.variantIndex(id: string): number
	return (table.find(Variants.VARIANT_IDS, id) or 1) - 1
end

function Variants.variantDef(id: string, balance: any): any
	return Util.findId(balance.variants.list, id) or balance.variants.list[1]
end

-- Sorteia a variante de um herói invocado (chances em %, independentes da raridade)
function Variants.rollVariant(rng: Rng.Rng, balance: any): string
	local r = Rng.next(rng) * 100
	local acc = 0
	-- da mais rara para a mais comum
	local sorted = Util.stableSort(balance.variants.list, function(a, b)
		return Variants.variantIndex(b.id) - Variants.variantIndex(a.id)
	end)
	for _, v in ipairs(sorted) do
		if v.id ~= "normal" then
			acc += v.chance
			if r < acc then
				return v.id
			end
		end
	end
	return "normal"
end

function Variants.ensureVariants(owned: any): any
	owned.variants = owned.variants or { normal = true }
	owned.variant = owned.variant or "normal"
	return owned
end

-- Registra uma variante ganha; se for melhor que a equipada, passa a ser a equipada. true = era nova.
function Variants.addVariant(owned: any, id: string): boolean
	Variants.ensureVariants(owned)
	local isNew = not owned.variants[id]
	owned.variants[id] = true
	if Variants.variantIndex(id) > Variants.variantIndex(owned.variant) then
		owned.variant = id
	end
	return isNew
end

-- Troca a variante equipada (só entre as que o jogador tem)
function Variants.equipVariant(save: any, heroId: string, id: string): boolean
	local owned = save.heroes[heroId]
	if not owned then
		return false
	end
	Variants.ensureVariants(owned)
	if not owned.variants[id] then
		return false
	end
	owned.variant = id
	return true
end

return Variants
