--!strict
-- Conquistas (só no Roblox): metas que não zeram, em etapas. Cada etapa paga gemas uma vez.
-- save.achievements[id] = quantas etapas já foram pagas. O servidor paga; o cliente só mostra.
local Achievements = {}

export type Def = { id: string, stat: string, goals: { number }, gems: { number } }

local GEMS = { 40, 80, 150, 300 }

Achievements.LIST = {
	{ id = "waves", stat = "wavesWon", goals = { 50, 250, 1000, 5000 }, gems = GEMS },
	{ id = "best", stat = "bestWave", goals = { 10, 25, 50, 100 }, gems = GEMS },
	{ id = "summons", stat = "summons", goals = { 10, 50, 200, 1000 }, gems = GEMS },
	{ id = "heroes", stat = "heroesOwned", goals = { 5, 10, 20, 35 }, gems = GEMS },
	{ id = "level", stat = "playerLevel", goals = { 5, 15, 30, 50 }, gems = GEMS },
	{ id = "story", stat = "storyWins", goals = { 10, 30, 60, 120 }, gems = GEMS },
	{ id = "levelUps", stat = "levelUps", goals = { 10, 50, 200, 800 }, gems = GEMS },
} :: { Def }

-- Valor atual do que a conquista mede
function Achievements.value(save: any, stat: string): number
	if stat == "bestWave" then
		return save.infinite and save.infinite.best or 0
	elseif stat == "heroesOwned" then
		-- quem foi vendido continua contando: vender não desfaz o progresso
		local n = 0
		for _ in pairs(save.heroes or {}) do
			n += 1
		end
		for id in pairs(save.sold or {}) do
			if not (save.heroes and save.heroes[id]) then
				n += 1
			end
		end
		return n
	elseif stat == "playerLevel" then
		return save.player and save.player.level or 1
	end
	return (save.stats or {})[stat] or 0
end

-- Como está cada conquista: etapa atual, meta, progresso e se dá para pegar
function Achievements.list(save: any): { any }
	local out = {}
	for _, a in ipairs(Achievements.LIST) do
		local paid = (save.achievements or {})[a.id] or 0
		local maxed = paid >= #a.goals
		local goal = a.goals[math.min(paid + 1, #a.goals)]
		local value = Achievements.value(save, a.stat)
		table.insert(out, {
			id = a.id,
			tier = paid,
			tiers = #a.goals,
			goal = goal,
			gems = a.gems[math.min(paid + 1, #a.gems)],
			progress = math.min(value, goal),
			maxed = maxed,
			claimable = not maxed and value >= goal,
		})
	end
	return out
end

-- Paga a próxima etapa da conquista, se já foi alcançada. Devolve as gemas (0 = nada).
function Achievements.claim(save: any, id: string): number
	for _, a in ipairs(Achievements.list(save)) do
		if a.id == id and a.claimable then
			save.achievements = save.achievements or {}
			save.achievements[id] = a.tier + 1
			save.wallet.gems += a.gems
			return a.gems
		end
	end
	return 0
end

-- Quantas dá para pegar agora (bolinha do menu)
function Achievements.badge(save: any): number
	local n = 0
	for _, a in ipairs(Achievements.list(save)) do
		if a.claimable then
			n += 1
		end
	end
	return n
end

return Achievements
