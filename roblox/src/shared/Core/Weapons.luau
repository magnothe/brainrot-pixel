--!strict
-- Armas: cada uma tem raridade fixa e uma nota de 1 a 10, sorteada quando cai. Uma arma por herói.
-- rnd é sempre uma função que devolve um número de 0 a 1.
local WeaponsData = require("../Data/Weapons")
local Roster = require("./Roster")
local Util = require("./Util")

local Weapons = {}

Weapons.DATA = WeaponsData
Weapons.GRADES = 10
Weapons.STATS = { "atk", "hp", "def", "spd", "crit" }
local VIP_EXTRA = 40 -- vagas a mais com o Passe Brainrot

function Weapons.def(kind: any): any
	return Util.findId(WeaponsData.list, kind)
end

function Weapons.ensure(save: any): any
	save.weapons = save.weapons or {}
	save.weapons.next = save.weapons.next or 1
	save.weapons.bag = save.weapons.bag or {}
	return save.weapons
end

function Weapons.limit(save: any): number
	local vip = save.store and save.store.passes and save.store.passes.vip
	return WeaponsData.max + (if vip then VIP_EXTRA else 0)
end

function Weapons.find(save: any, id: any): any
	return if id then Util.findId(Weapons.ensure(save).bag, id) else nil
end

-- Parte do bônus máximo que a nota dá: 46% na nota 1, 100% na nota 10
function Weapons.gradeMult(grade: number): number
	local low = WeaponsData.gradeMin
	return low + (1 - low) * grade / Weapons.GRADES
end

-- Bônus desta arma: { atk = 0.16, ... }
function Weapons.bonus(w: any): { [string]: number }
	local out = {}
	local k = Weapons.gradeMult(w.grade)
	for stat, v in pairs(Weapons.def(w.kind).bonus) do
		out[stat] = math.floor(v * k * 1000 + 0.5) / 1000
	end
	return out
end

-- Quanto a arma vale ao comparar com outra
function Weapons.score(w: any): number
	local sum = 0
	for stat, v in pairs(Weapons.bonus(w)) do
		sum += if stat == "crit" then v * 0.5 else v
	end
	return sum
end

function Weapons.sellPrice(w: any): number
	return Util.round(WeaponsData.sell[Weapons.def(w.kind).rarity] * (0.5 + w.grade / 10))
end

------------------------------------------------------------ em uso

-- Herói que está com a arma
function Weapons.holder(save: any, id: string): string?
	for heroId, own in pairs(save.heroes) do
		if own.weapon == id then
			return heroId
		end
	end
	return nil
end

-- Arma do herói (nil = nenhuma)
function Weapons.of(save: any, heroId: string): any
	local own = save.heroes[heroId]
	return if own and own.weapon then Weapons.find(save, own.weapon) else nil
end

-- id = false tira. Se a arma estava com outro herói, passa para este.
function Weapons.equip(save: any, heroId: string, id: any): boolean
	local own = save.heroes[heroId]
	if not own then
		return false
	end
	if id == false then
		own.weapon = nil
		return true
	end
	if type(id) ~= "string" or not Weapons.find(save, id) then
		return false
	end
	local other = Weapons.holder(save, id)
	if other then
		save.heroes[other].weapon = nil
	end
	own.weapon = id
	return true
end

-- Status do herói com a arma
function Weapons.applyTo(stats: any, w: any): any
	if not w then
		return stats
	end
	local b = Weapons.bonus(w)
	return Util.merge(stats, {
		hp = Util.round(stats.hp * (1 + (b.hp or 0))),
		atk = Util.round(stats.atk * (1 + (b.atk or 0))),
		def = Util.round(stats.def * (1 + (b.def or 0))),
		spd = stats.spd * (1 + (b.spd or 0)),
		crit = stats.crit + (b.crit or 0),
	})
end

-- Ficha de batalha com o bônus da arma
function Weapons.applyToSpec(spec: any, w: any): any
	if not w then
		return spec
	end
	local b = Weapons.bonus(w)
	return Util.merge(spec, {
		hpMult = (spec.hpMult or 1) * (1 + (b.hp or 0)),
		atkMult = (spec.atkMult or 1) * (1 + (b.atk or 0)),
		defMult = (spec.defMult or 1) * (1 + (b.def or 0)),
		spdMult = 1 + (b.spd or 0),
		critAdd = b.crit or 0,
	})
end

------------------------------------------------------------ sorteio

-- source: "normal" (ondas e fases) ou "event" (chefe da hora)
function Weapons.roll(rnd: () -> number, source: string): any
	local rates = WeaponsData.rates[source]
	local total = 0
	for _, r in ipairs(Roster.RARITIES) do
		total += rates[r]
	end
	local at = rnd() * total
	local rarity = Roster.RARITIES[1]
	for _, r in ipairs(Roster.RARITIES) do
		if rates[r] > 0 then
			rarity = r
			at -= rates[r]
			if at < 0 then
				break
			end
		end
	end
	local pool = Util.filter(WeaponsData.list, function(d)
		return d.rarity == rarity and not d.boss
	end)
	local kind = pool[math.min(#pool, 1 + math.floor(rnd() * #pool))].id
	return { kind = kind, grade = Weapons.rollGrade(rnd, source) }
end

-- Nota baixa é comum, 10 é rara (uns 6%). O chefe da hora sorteia duas vezes e fica com a maior.
function Weapons.rollGrade(rnd: () -> number, source: string): number
	local best = 0
	for _ = 1, if source == "event" then 2 else 1 do
		best = math.max(best, math.min(Weapons.GRADES, 1 + math.floor(rnd() ^ 1.8 * Weapons.GRADES)))
	end
	return best
end

-- Guarda a arma. Com a bolsa cheia, a mais fraca que ninguém usa (talvez a nova) vira ouro.
-- Devolve { kind, grade, id?, gold? }
function Weapons.add(save: any, rolled: any): any
	local store = Weapons.ensure(save)
	local w = { id = `w{store.next}`, kind = rolled.kind, grade = rolled.grade }
	store.next += 1
	table.insert(store.bag, w)
	local out: any = { kind = w.kind, grade = w.grade, id = w.id }
	if #store.bag > Weapons.limit(save) then
		local worst, at = nil, 0
		for i, x in ipairs(store.bag) do
			if not Weapons.holder(save, x.id) and (not worst or Weapons.score(x) < Weapons.score(worst)) then
				worst, at = x, i
			end
		end
		table.remove(store.bag, at)
		out.gold = Weapons.sellPrice(worst)
		save.wallet.gold += out.gold
		if worst == w then
			out.id = nil
		end
	end
	return out
end

-- Arma de uma vitória comum, se a sorte ajudar
function Weapons.tryDrop(save: any, rnd: () -> number, from: string): any
	if rnd() >= WeaponsData.drop[from] then
		return nil
	end
	return Weapons.add(save, Weapons.roll(rnd, "normal"))
end

------------------------------------------------------------ venda

-- Vende uma arma que ninguém está usando. Devolve o ouro, ou nil.
function Weapons.sell(save: any, id: any): number?
	local bag = Weapons.ensure(save).bag
	for i, w in ipairs(bag) do
		if w.id == id then
			if Weapons.holder(save, w.id) then
				return nil
			end
			table.remove(bag, i)
			local gold = Weapons.sellPrice(w)
			save.wallet.gold += gold
			return gold
		end
	end
	return nil
end

-- Vende de uma vez as Comuns e Raras que ninguém está usando: quantas e quanto ouro
function Weapons.sellWeak(save: any): (number, number)
	local store = Weapons.ensure(save)
	local keep, n, gold = {}, 0, 0
	for _, w in ipairs(store.bag) do
		if Roster.rarityIndex(Weapons.def(w.kind).rarity) <= 1 and not Weapons.holder(save, w.id) then
			n += 1
			gold += Weapons.sellPrice(w)
		else
			table.insert(keep, w)
		end
	end
	store.bag = keep
	save.wallet.gold += gold
	return n, gold
end

-- Da melhor para a pior
function Weapons.sorted(save: any): { any }
	return Util.stableSort(Weapons.ensure(save).bag, function(a, b)
		return Weapons.score(b) - Weapons.score(a)
	end)
end

return Weapons
