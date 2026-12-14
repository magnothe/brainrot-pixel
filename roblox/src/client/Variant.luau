--!strict
-- Visual das variantes: tinge a versão cinza do desenho (tools/roblox/extra_art.py) e pisca estrelinhas por cima.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Text = require(ReplicatedStorage:WaitForChild("Shared").Text)
local Images = require("./Images")
local Kit = require("./Kit")
local Theme = require("./Theme")

local Variant = {}

local TINT: { [string]: { string } } = {
	gold = { "ffd65c", "faba28" },
	diamond = { "78d6ff", "beeeff", "68ccff" },
	rainbow = { "ff5454", "ffaa40", "fff046", "5aeb73", "46cdff", "7d7dff", "e15aff" },
	cosmic = { "703ee0", "9654ff", "6838d2" },
}
local ART: { [string]: { string } } = { -- fundo do card
	gold = { "fff1b8", "ffd96a" },
	diamond = { "e6f8ff", "a8e2fa" },
	rainbow = { "ffe6f6", "f6d0ff" },
	cosmic = { "2a1150", "150a2a" },
}
local TAG: { [string]: string } = { gold = "e0a21a", diamond = "2ea8dc", cosmic = "5a22b8" }
local SPARKS: { [string]: number } = { gold = 5, diamond = 5, rainbow = 8, cosmic = 11 }
Variant.SWATCH = { normal = "c9a27a", gold = "ffc83a", diamond = "8adcff", rainbow = "ffffff", cosmic = "4a1a90" } :: { [string]: string }

-- nil para Normal e para quem não tem o herói
function Variant.special(variant: string?): string?
	return if variant and TINT[variant] then variant else nil
end

function Variant.gradient(target: Instance, colors: { string }, rotation: number): UIGradient
	local keys = {}
	for i, c in ipairs(colors) do
		keys[i] = ColorSequenceKeypoint.new((i - 1) / (#colors - 1), Theme.hex(c))
	end
	return Kit.make("UIGradient", { Color = ColorSequence.new(keys), Rotation = rotation, Parent = target })
end

-- Nome da imagem na variante: a cinza, se já foi enviada; senão a normal, só tingida
function Variant.image(name: string, variant: string?): string
	return if Variant.special(variant) and Images.has(`gray_{name}`) then `gray_{name}` else name
end

-- Tinge um ImageLabel (o gradiente multiplica as cores da imagem)
function Variant.tint(label: ImageLabel, variant: string?): UIGradient?
	local v = Variant.special(variant)
	return if v then Variant.gradient(label, TINT[v], 45) else nil
end

function Variant.artColors(variant: string?): { string }?
	local v = Variant.special(variant)
	return if v then ART[v] else nil
end

function Variant.swatch(target: Frame, variant: string)
	target.BackgroundColor3 = Theme.hex(Variant.SWATCH[variant])
	if variant == "rainbow" then
		Variant.gradient(target, TINT.rainbow, 45)
	end
end

-- Selo com o nome da variante. Devolve o selo e a largura.
function Variant.tag(parent: Instance, variant: string, x: number, y: number, size: number): (Frame, number)
	local text = string.upper(Text.t(`variant.{variant}`))
	local w, h = Kit.textWidth(text, size) + 10, size + 6
	local box, inner = Kit.box(parent, x, y, w, h, 2, Theme.hex(TAG[variant] or "ffffff"))
	if variant == "rainbow" then
		Variant.gradient(inner, { "ff3b3b", "ff9a1f", "e8c800", "2fbf4c", "2ea8dc", "7a4cff", "d23cff" }, 0)
	end
	Kit.text(inner, text, 0, 0, w - 4, h - 4, { size = size, color = Theme.white, outline = 1 })
	box.ZIndex = 6
	return box, w
end

-- Estrelinhas "+" piscando numa área w × h. Devolve a função que anda o tempo.
function Variant.sparkles(parent: Instance, variant: string?, w: number, h: number, size: number): ((number) -> ())?
	local v = Variant.special(variant)
	if not v then
		return nil
	end
	local list = {}
	for i = 1, SPARKS[v] do
		local star = Kit.frame(parent, w * (0.24 + 0.52 * (i * 0.618 % 1)), h * (0.12 + 0.74 * (i * 0.382 % 1)), 0, 0)
		star.ZIndex = 5
		local s = size * (if i % 3 == 0 then 1.6 else 1)
		Kit.frame(star, -s * 2, -s / 2, s * 4, s, Theme.white)
		Kit.frame(star, -s / 2, -s * 2, s, s * 4, Theme.white)
		list[i] = star
	end
	return function(t: number)
		for i, star in ipairs(list) do
			star.Visible = math.sin(t * 2.6 + i * 2.4) > 0.35
		end
	end
end

return Variant
