--!nonstrict
-- Configurações: opções visuais e apagar progresso.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Visual = require(Shared.Core.Visual)
local Text = require(Shared.Text)
local Kit = require("./Kit")
local Sfx = require("./Sfx")
local Theme = require("./Theme")

local t = Text.t
local LEFT = Enum.TextXAlignment.Left
local W = 600
local SOUND = 56 -- altura da parte de som

local Settings = {}

-- ctx = { root, save, ask, onClose }
function Settings.open(ctx: any): any
	local self: any = {}
	local look = Visual.visualOf(ctx.save().settings) -- muda na hora; o servidor confirma depois
	local body, close = Kit.modal(ctx.root, t("settings.title"), W, 376 + SOUND, ctx.onClose)
	local zone = Kit.frame(body, 0, SOUND, W, 260)
	local footer = Kit.frame(body, 0, 290 + SOUND, W, 86)

	local settings = ctx.save().settings
	local level = { volume = settings.volume or 0.8, music = settings.music or 0.6 }
	for i, k in ipairs({ "volume", "music" }) do
		local x = (i - 1) * 304
		Kit.text(body, t(`settings.{k}`), x, 6, 80, 28, { size = 14, align = LEFT })
		Kit.slider(body, x + 84, 6, 200, level[k], function(v: number, done: boolean)
			level[k] = v
			Sfx.volumes(level.volume, level.music)
			if done then
				Sfx.play("coin")
				ctx.ask("volume", level)
			end
		end)
	end

	local draw
	local function set(value: { [string]: boolean })
		look = value
		draw()
		ctx.ask("visual", value)
	end

	function draw()
		zone:ClearAllChildren()
		Kit.text(zone, t("visual.title"), 0, 0, W, 24, { size = 17, align = LEFT, bold = true })
		local preset = Visual.presetOf(look)
		for i, id in ipairs(Visual.PRESET_ORDER) do
			Kit.button(zone, t(`visual.preset.{id}`), (i - 1) * 204, 32, 192, 42, if preset == id then "primary" else "neutral", function()
				set(table.clone(Visual.VISUAL_PRESETS[id]))
			end)
		end
		for i, k in ipairs(Visual.VISUAL_KEYS) do
			local row = Kit.frame(zone, (i - 1) % 2 * 304, 92 + (i - 1) // 2 * 42, 296, 34)
			local _, box = Kit.box(row, 0, 4, 26, 26, 3, Theme.hex("fff6e0"))
			if look[k] then
				Kit.frame(box, 3, 3, 14, 14, Theme.basil)
			end
			Kit.text(row, t(`visual.{k}`), 34, 0, 262, 34, { size = Kit.fit(t(`visual.{k}`), 13, 260), align = LEFT })
			Kit.click(row, function()
				local new = table.clone(look)
				new[k] = not new[k]
				set(new)
			end)
		end
		Kit.text(zone, t("visual.hint"), 0, 226, W, 30, { size = 12, color = Theme.inkSoft, align = LEFT, wrap = true })
	end
	draw()

	local function drawFooter(asking: boolean)
		footer:ClearAllChildren()
		Kit.frame(footer, 0, 0, W, 2, Theme.creamDeep)
		if not asking then
			Kit.button(footer, t("settings.reset"), W - 220, 22, 220, 44, "danger", function()
				drawFooter(true)
			end)
			return
		end
		Kit.text(footer, t("settings.resetConfirm"), 0, 14, 290, 60, { size = 13, align = LEFT, wrap = true })
		Kit.button(footer, t("common.cancel"), 296, 22, 140, 44, "neutral", function()
			drawFooter(false)
		end)
		Kit.button(footer, t("settings.resetYes"), 444, 22, 156, 44, "danger", function()
			close()
			ctx.ask("reset", "apagar")
		end)
	end
	drawFooter(false)

	function self:refresh() end
	function self:tick() end
	function self:close()
		close()
	end
	return self
end

return Settings
