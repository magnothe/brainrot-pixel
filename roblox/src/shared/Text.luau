--!strict
-- Textos do jogo. t("common.level", { n = 8 }) → "Nv 8". Chave ausente devolve a própria chave.
local TextPt = require("./Data/TextPt")
local TextRoblox = require("./Data/TextRoblox")

local Text = {}

function Text.t(key: string, vars: { [string]: any }?): string
	local s: string = TextRoblox[key] or TextPt[key] or key
	for k, v in pairs(vars or {}) do
		-- função no lugar do texto novo, para um "%" no valor não virar comando do gsub
		s = string.gsub(s, "{" .. k .. "}", function()
			return tostring(v)
		end)
	end
	return s
end

-- 1234567 → "1.234.567"
function Text.number(n: number): string
	if n == math.huge then
		return "∞"
	end
	local s = string.format("%.0f", math.abs(math.floor(n)))
	local out = string.gsub(string.reverse(s), "(%d%d%d)", "%1.")
	out = string.reverse(out)
	if string.sub(out, 1, 1) == "." then
		out = string.sub(out, 2)
	end
	return if n < 0 then `-{out}` else out
end

function Text.duration(minutes: number): string
	local h, m = minutes // 60, minutes % 60
	return if h > 0 then `{h} h {m} min` else `{m} min`
end

return Text
