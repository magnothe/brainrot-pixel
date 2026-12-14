--!strict
-- Opções visuais do jogador. Nada aqui muda a luta nem as recompensas, só o que é desenhado.
local Visual = {}

Visual.VISUAL_KEYS = { "numbers", "effects", "shake", "motion", "notices", "smooth" }
Visual.PRESET_ORDER = { "full", "light", "minimal" }

local function make(on: { string }): { [string]: boolean }
	local out = {}
	for _, k in ipairs(Visual.VISUAL_KEYS) do
		out[k] = table.find(on, k) ~= nil
	end
	return out
end

Visual.VISUAL_PRESETS = {
	full = make(Visual.VISUAL_KEYS),
	light = make({ "numbers", "shake", "notices", "smooth" }),
	minimal = make({}),
} :: { [string]: { [string]: boolean } }

function Visual.visualOf(settings: any): { [string]: boolean }
	local base = Visual.VISUAL_PRESETS[if settings and settings.quality == "low" then "light" else "full"]
	local own = (settings and settings.visual) or {}
	local out = {}
	for _, k in ipairs(Visual.VISUAL_KEYS) do
		out[k] = if own[k] ~= nil then own[k] else base[k]
	end
	return out
end

-- Nome do modo pronto igual às opções atuais, ou nil se o jogador personalizou
function Visual.presetOf(visual: { [string]: boolean }): string?
	for _, id in ipairs(Visual.PRESET_ORDER) do
		local same = true
		for _, k in ipairs(Visual.VISUAL_KEYS) do
			same = same and Visual.VISUAL_PRESETS[id][k] == visual[k]
		end
		if same then
			return id
		end
	end
	return nil
end

return Visual
