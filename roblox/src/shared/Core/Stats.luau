--!strict
-- Fórmulas de status, poder e dano.
local Rng = require("./Rng")
local Util = require("./Util")

local Stats = {}

export type Stats = { hp: number, atk: number, def: number, spd: number, crit: number, range: string }

function Stats.heroStats(hero: any, level: number, seals: number, balance: any, variant: string?): Stats
	local base = balance.classes[hero.class]
	if not base then
		error(`Classe sem status: {hero.class}`)
	end
	local r = balance.rarityMult[hero.rarity] or 1
	local lv = 1 + balance.level.growthPerLevel * (math.max(1, level) - 1)
	local sl = 1 + balance.seals.growthPerSeal * math.max(0, math.min(balance.seals.max, seals))
	local def = Util.findId(balance.variants.list, variant or "normal")
	local vm = if def then def.mult else 1
	return {
		hp = Util.round(base.hp * r * lv * sl * vm),
		atk = Util.round(base.atk * r * lv * sl * vm),
		def = Util.round(base.def * r * lv * vm),
		spd = base.spd,
		crit = base.crit,
		range = base.range,
	}
end

function Stats.power(stats: Stats, balance: any): number
	local p = balance.power
	return Util.round(stats.hp / p.hpDiv + stats.atk * p.atkMult + stats.def * p.defMult + stats.spd * p.spdMult)
end

function Stats.levelUpGoldCost(level: number, balance: any): number
	return Util.round(balance.level.goldCostBase * level ^ balance.level.goldCostExp)
end

-- Dano = ATQ × (100 / (100 + DEF)) × variação (0,9 a 1,1) × mult; crítico ×1,5. Devolve o dano e se foi crítico.
function Stats.rollDamage(rng: Rng.Rng, atk: number, def: number, critChance: number, mult: number, balance: any): (number, boolean)
	local c = balance.combat
	local variation = Rng.range(rng, c.variationMin, c.variationMax)
	local crit = Rng.chance(rng, critChance)
	local raw = atk * (c.defConstant / (c.defConstant + math.max(0, def))) * variation * mult * (if crit then c.critMult else 1)
	return math.max(1, Util.round(raw)), crit
end

return Stats
