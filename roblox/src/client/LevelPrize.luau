--!nonstrict
-- Janela do prêmio de nível de conta: aparece quando a conta sobe e ainda não pegou. O botão pede ao servidor.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local LevelRewards = require(Shared.Core.LevelRewards)
local Text = require(Shared.Text)
local Kit = require("./Kit")
local Modern = require("./Modern")
local Sfx = require("./Sfx")

local t = Text.t

local LevelPrize = {}

local W = 520

-- ctx = { root, ask }. Devolve fechar, ou nil se não havia prêmio.
function LevelPrize.open(save: any, ctx: any, onClose: () -> ()): (() -> ())?
	local levels = LevelRewards.pending(save)
	if #levels == 0 then
		return nil
	end
	local top = levels[#levels]
	local best = "small"
	for _, level in ipairs(levels) do
		local k = LevelRewards.kind(level)
		if k == "big" or (k == "mid" and best == "small") then
			best = k
		end
	end
	local reward = LevelRewards.total(levels)
	local probe = Instance.new("Frame")
	local rows = Kit.rewards(probe, 0, 0, W, reward)
	probe:Destroy()
	local h = 190 + rows
	local body, close = Modern.window(ctx.root, t("level.title", { n = top }), "present", W, h, onClose)

	local look = if best == "big" then "purple" elseif best == "mid" then "pink" else "blue"
	local face = Modern.card(body, 0, 0, W, 64, look)
	local headline = if #levels > 1 then t("level.many", { n = #levels }) else t(`level.{best}`)
	Modern.text(face, headline, 8, 0, W - 22, 58, { size = 26, stroke = 3, font = Modern.titleFont, fit = true })
	Kit.rewards(body, 0, 78, W, reward)
	local big = LevelRewards.nextBig(top, Game.balance)
	if big then
		Modern.text(body, t("level.nextBig", { n = big }), 0, 86 + rows, W, 22, { size = 17, color = Modern.C.cream, stroke = 0 })
	end
	local busy = false
	Modern.button(body, t("level.claim"), (W - 300) / 2, h - 78, 300, 78, "go", function()
		if busy then
			return
		end
		busy = true
		local r = ctx.ask("claimLevel", nil)
		close()
		if r.ok then
			Sfx.play("claim")
			Kit.toast(t("level.got"), true)
		end
	end)
	Sfx.play("levelUp")
	return close
end

return LevelPrize
