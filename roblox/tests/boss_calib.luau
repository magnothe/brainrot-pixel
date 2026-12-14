-- Mede a luta do chefe da hora com times sorteados, para acertar hpPerAtk e bossSurvive em src/core/data/event.json.
-- Uso (dentro de roblox/):  .tools/lune run tests/boss_calib
local Balance = require("../src/shared/Data/Balance")
local RosterData = require("../src/shared/Data/Roster")
local BossFight = require("../src/shared/Core/BossFight")
local STEP = Balance.timing.step
local function pct(list, p)
	return list[math.max(1, math.ceil(#list * p))]
end
for _, id in ipairs(BossFight.DATA.bosses) do
	local hero
	for _, h in ipairs(RosterData) do
		if h.id == id then hero = h end
	end
	local rates, rounds = {}, {}
	for n = 1, 150 do
		local team = {}
		for slot = 0, 3 do
			table.insert(team, { hero = RosterData[math.random(#RosterData)], level = math.random(1, 40), seals = 0, variant = "normal", slot = slot })
		end
		local run = BossFight.create({ team = team, hero = hero, seed = math.random(1, 2e9), balance = Balance, autoUlt = true })
		local total, ticks = 0, BossFight.DATA.duration * 60
		for _ = 1, ticks do
			BossFight.step(run, STEP)
			total += run.dealt
			run.dealt = 0
			run.events = {}
		end
		table.insert(rates, total / (ticks * STEP) / BossFight.hpRate(team, Balance))
		table.insert(rounds, ticks * STEP / run.wave)
	end
	table.sort(rates)
	table.sort(rounds)
	print(string.format("%-12s dano/(s·atk): p10 %.2f  mediana %.2f  p90 %.2f  max %.2f | rodada: p10 %.0f s  mediana %.0f s  p90 %.0f s",
		id, pct(rates, 0.1), pct(rates, 0.5), pct(rates, 0.9), rates[#rates], pct(rounds, 0.1), pct(rounds, 0.5), pct(rounds, 0.9)))
end
