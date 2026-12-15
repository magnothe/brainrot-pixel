--!strict
-- Prêmio por nível de conta (só no Roblox). Todo nível dá alguma coisa; de 5 em 5 vem um prêmio melhor e de 10 em 10 o
-- melhor de todos. save.levelPrize = último nível já pago. O servidor paga; o cliente só mostra.
local Save = require("./Save")

local LevelRewards = {}

export type Reward = { gold: number, gems: number, freeSummons: number?, items: { [string]: number }? }

-- O que o nível dá
function LevelRewards.of(level: number): Reward
	if level % 10 == 0 then -- grande
		local tier = level // 10
		return {
			gold = 4000 * tier,
			gems = 150 + 25 * tier,
			freeSummons = 2,
			items = { scroll_l = 1, scroll_m = 2, pizza_slice = 1 },
		}
	elseif level % 5 == 0 then -- médio
		return { gold = 1500 + 150 * level, gems = 60, freeSummons = 1, items = { scroll_m = 2 } }
	end
	return { gold = 300 + 60 * level, gems = 15, items = { scroll_s = 2 } } -- pequeno, mas sempre tem
end

-- Que tipo de prêmio é: "big", "mid" ou "small"
function LevelRewards.kind(level: number): string
	return if level % 10 == 0 then "big" elseif level % 5 == 0 then "mid" else "small"
end

-- Primeiro nível ainda não pago
local function first(save: any): number
	return (save.levelPrize or save.player.level) + 1
end

-- Níveis com prêmio esperando
function LevelRewards.pending(save: any): { number }
	local out = {}
	for level = first(save), save.player.level do
		table.insert(out, level)
	end
	return out
end

-- Soma de vários prêmios, para mostrar numa janela só
function LevelRewards.total(levels: { number }): Reward
	local sum: Reward = { gold = 0, gems = 0, freeSummons = 0, items = {} }
	for _, level in ipairs(levels) do
		local r = LevelRewards.of(level)
		sum.gold += r.gold
		sum.gems += r.gems
		sum.freeSummons = (sum.freeSummons :: number) + (r.freeSummons or 0)
		for id, n in pairs(r.items or {}) do
			(sum.items :: any)[id] = ((sum.items :: any)[id] or 0) + n
		end
	end
	return sum
end

-- Próximo nível com prêmio grande (de 10 em 10)
function LevelRewards.nextBig(level: number, balance: any): number?
	local n = (level // 10 + 1) * 10
	return if n <= balance.account.maxLevel then n else nil
end

-- Paga tudo o que está esperando. Devolve { levels, reward } ou nil se não havia nada.
function LevelRewards.claim(save: any, balance: any): any
	local levels = LevelRewards.pending(save)
	if #levels == 0 then
		return nil
	end
	local reward = LevelRewards.total(levels)
	save.levelPrize = save.player.level
	Save.applyReward(save, { gold = reward.gold, gems = reward.gems, items = reward.items }, balance) -- sem XP: não sobe de nível aqui
	save.freeSummons += reward.freeSummons or 0
	return { levels = levels, reward = reward }
end

return LevelRewards
