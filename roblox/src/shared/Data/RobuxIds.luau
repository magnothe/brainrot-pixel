--!strict
-- Número de cada produto e passe no painel do Roblox (create.roblox.com → seu jogo → Monetização).
-- 0 = ainda não criado: no Studio a compra é de mentira e de graça; no jogo publicado o botão avisa que não está pronto.
-- O preço de verdade é o do painel. Use lá os mesmos valores de src/core/data/store.json.
local RobuxIds: { [string]: number } = {
	-- passes (Passes)
	pass_gold = 0,
	pass_scroll = 0,
	speed2 = 0,
	speed3 = 0,
	-- produtos (Developer Products)
	starter = 0,
	card30 = 0,
	op_cappuccino = 0,
	op_tungtung = 0,
	op_tralalero = 0,
	op_tralaleritos = 0,
	gems_1 = 0,
	gems_2 = 0,
	gems_3 = 0,
	gems_4 = 0,
	gems_5 = 0,
	rgold_1 = 0,
	rgold_2 = 0,
	rgold_3 = 0,
	rgold_4 = 0,
}

return RobuxIds
