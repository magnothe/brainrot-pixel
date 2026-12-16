--!strict
-- Número de cada produto e passe no painel do Roblox (create.roblox.com → seu jogo → Monetização).
-- 0 = ainda não criado: no Studio a compra é de mentira e de graça; no jogo publicado o botão avisa que não está pronto.
-- O preço de verdade é o do painel. Use lá os mesmos valores de src/core/data/store.json e skins.json.
local RobuxIds: { [string]: number } = {
	-- passes (Passes)
	vip = 2120587884,
	pass_gold = 2125366370,
	pass_scroll = 2123778261,
	speed3 = 2121494074,
	speed5 = 2125462322,
	-- produtos (Developer Products)
	starter = 3746068209,
	card30 = 3746068461,
	op_cappuccino = 3746068535,
	op_tungtung = 3746068559,
	op_tralalero = 3746068583,
	op_tralaleritos = 3746068611,
	gems_1 = 3746068638,
	gems_2 = 3746068661,
	gems_3 = 3746068684,
	gems_4 = 3746068716,
	gems_5 = 3746068742,
	rgold_1 = 3746068773,
	rgold_2 = 3746068794,
	rgold_3 = 3746068815,
	rgold_4 = 3746068840,
	combo_invoca = 3746347780,
	combo_evolui = 3746347812,
	combo_mega = 3746347846,
	combo_lenda = 3746347899,
	-- skins (Developer Products)
	skin_tralalero = 3746068904,
	skin_tungtung = 3746068928,
	skin_bombardiro = 3746068954,
	skin_cappuccino = 3746068979,
	skin_ballerina = 3746535036,
	skin_brr = 3746069007,
	-- ofertas do dia (as mesmas skins com desconto)
	skin_tralalero_promo = 3746347930,
	skin_tungtung_promo = 3746347966,
	skin_bombardiro_promo = 3746348005,
	skin_cappuccino_promo = 3746348042,
	skin_ballerina_promo = 3746535057,
	skin_brr_promo = 3746348077,
}

return RobuxIds
