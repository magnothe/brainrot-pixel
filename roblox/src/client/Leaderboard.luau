--!nonstrict
-- Top do servidor: quem está aqui agora, do maior recorde no Infinito para o menor.
-- Os números vêm de atributos que o servidor põe em cada jogador (rankBest, rankLevel, rankPower).
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Text = require(Shared.Text)
local Kit = require("./Kit")
local Theme = require("./Theme")

local t = Text.t
local hex = Theme.hex
local LEFT, RIGHT = Enum.TextXAlignment.Left, Enum.TextXAlignment.Right
local W, H = 640, 470
local ROW = 40
local MEDAL = { hex("ffd23f"), hex("d6dde6"), hex("d68a4a") }

local Leaderboard = {}

-- Jogadores em ordem: recorde, depois nível, depois poder
function Leaderboard.ranking(list: { Player }): { any }
	local out = {}
	for _, p in ipairs(list) do
		table.insert(out, {
			player = p,
			name = p.DisplayName,
			best = p:GetAttribute("rankBest") or 0,
			level = p:GetAttribute("rankLevel") or 1,
			power = p:GetAttribute("rankPower") or 0,
		})
	end
	table.sort(out, function(a, b)
		if a.best ~= b.best then
			return a.best > b.best
		elseif a.level ~= b.level then
			return a.level > b.level
		elseif a.power ~= b.power then
			return a.power > b.power
		end
		return a.name < b.name
	end)
	return out
end

-- ctx = { root, onClose }
function Leaderboard.open(ctx: any): any
	local self: any = {}
	local body, close = Kit.modal(ctx.root, t("top.title"), W, H, ctx.onClose)
	Kit.text(body, t("top.hint"), 0, 0, W, 20, { size = 13, color = Theme.inkSoft })
	local head = Kit.frame(body, 0, 28, W, 24)
	Kit.text(head, "#", 6, 0, 40, 24, { size = 14, bold = true, align = LEFT })
	Kit.text(head, t("top.player"), 56, 0, 250, 24, { size = 14, bold = true, align = LEFT })
	Kit.text(head, t("top.best"), 300, 0, 110, 24, { size = 14, bold = true, align = RIGHT })
	Kit.text(head, t("top.level"), 420, 0, 80, 24, { size = 14, bold = true, align = RIGHT })
	Kit.text(head, t("top.power"), 510, 0, 120, 24, { size = 14, bold = true, align = RIGHT })
	Kit.frame(body, 0, 54, W, 3, Theme.ink)
	local area, setHeight = Kit.scroll(body, 0, 62, W, H - 62)
	local lastKey = ""

	local function draw()
		local rank = Leaderboard.ranking(Players:GetPlayers())
		local key = ""
		for _, r in ipairs(rank) do
			key ..= `|{r.player.UserId},{r.best},{r.level},{r.power}`
		end
		if key == lastKey then
			return
		end
		lastKey = key
		area:ClearAllChildren()
		for i, r in ipairs(rank) do
			local me = r.player == Players.LocalPlayer
			local y = (i - 1) * (ROW + 6)
			local _, row = Kit.box(area, 0, y, W - 16, ROW, 2, if me then hex("eef8e2") else hex("fff6e0"))
			local _, medal = Kit.box(row, 4, 4, 30, 28, 2, MEDAL[i] or Theme.creamDeep)
			Kit.text(medal, tostring(i), 0, 0, 26, 24, { size = 15, bold = true })
			local name = if me then `{r.name} {t("top.you")}` else r.name
			Kit.text(row, name, 52, 0, 240, ROW - 4, { size = Kit.fit(name, 16, 236), align = LEFT, bold = me })
			Kit.text(row, Text.number(r.best), 296, 0, 110, ROW - 4, { size = 16, align = RIGHT, bold = true })
			Kit.text(row, Text.number(r.level), 416, 0, 80, ROW - 4, { size = 16, align = RIGHT })
			Kit.text(row, Text.number(r.power), 506, 0, 112, ROW - 4, { size = 16, align = RIGHT })
		end
		setHeight(#rank * (ROW + 6))
	end
	draw()

	local wait = 0
	function self:refresh() end
	function self:tick(dt: number)
		wait += dt or 0
		if wait >= 1 then -- quem entrou, saiu ou subiu aparece sozinho
			wait = 0
			draw()
		end
	end
	function self:close()
		close()
	end
	return self
end

return Leaderboard
