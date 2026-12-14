--!strict
-- Dados do jogo já prontos para usar nos dois lados.
local RunService = game:GetService("RunService")

local Balance = require("./Data/Balance")
local HeroSwitch = require("./Data/HeroSwitch")
local AllHeroes = require("./Data/Roster")
local Atlas = require("./Data/Atlas")
local Story = require("./Data/Story")
local Util = require("./Core/Util")

local Game = {}

-- A carteira infinita é só para testar dentro do Studio. No jogo publicado vale o dinheiro de verdade.
local function pickBalance(): any
	return if RunService:IsStudio() then Balance else Util.merge(Balance, { infiniteWallet = {} })
end

Game.studio = RunService:IsStudio()
Game.balance = pickBalance()
Game.story = Story
Game.roster = Util.filter(AllHeroes, function(h)
	return not HeroSwitch[h.id]
end)

-- Heróis que têm imagem (e estão ligados)
Game.manifestIds = {} :: { [string]: boolean }
for _, h in ipairs(Game.roster) do
	if Atlas.heroes[h.id] then
		Game.manifestIds[h.id] = true
	end
end

return Game
