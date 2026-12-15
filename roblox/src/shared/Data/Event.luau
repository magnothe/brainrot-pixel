-- Gerado de src/core/data/event.json. Não edite à mão: rode node tools/roblox/gen_data.mjs
local Event: any = {
	period = 1800,
	duration = 480,
	studioPeriod = 420,
	studioDuration = 240,
	warn = 120,
	minLeft = 45,
	speed = 2,
	scene = "forest_sahur",
	bosses = { "tungtung", "bombardiro", "tralalero", "los49" },
	bossScale = 1.7,
	bossSurvive = 40,
	hpPerAtk = 0.58,
	groupBonus = 0.08,
	groupMax = 0.8,
	minShare = 0.1,
	win = { gems = 350, goldWaves = 150, freeSummons = 3, items = { scroll_l = 3 }, exclusive = 0.1, pity = 8 },
	lose = { gems = 100, goldWaves = 50, freeSummons = 1, items = { scroll_m = 2 } },
}

return Event
