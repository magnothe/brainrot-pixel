--!strict
-- Cores e fontes da web (src/ui/theme.css)
local Theme = {}

local function hex(s: string): Color3
	return Color3.fromHex(s)
end
Theme.hex = hex

Theme.cream = hex("f3e3c3")
Theme.creamDark = hex("e6cfa3")
Theme.creamDeep = hex("cdb084")
Theme.terracotta = hex("b5532d")
Theme.ink = hex("2a1a12")
Theme.inkSoft = hex("5b4030")
Theme.basil = hex("4e9a3f")
Theme.basilDark = hex("2f6626")
Theme.tomato = hex("d8402f")
Theme.tomatoDark = hex("8f2116")
Theme.aqua = hex("3f8fb5")
Theme.aquaDark = hex("245a74")
Theme.wood = hex("9a6234")
Theme.flag = { hex("2f8a3f"), hex("f7f2e6"), hex("c8372d") }
Theme.gold = hex("ffd23a")
Theme.white = hex("ffffff")
Theme.corrupt = Color3.new(0.72, 0.6, 0.85) -- tinta dos inimigos corrompidos
Theme.starOff = hex("5c5c5c")
Theme.back = hex("2b1512")

Theme.rarity = {
	Comum = hex("8f8a80"),
	Raro = hex("3f9cc4"),
	Epico = hex("8a3fb0"),
	Lendario = hex("f0c02e"),
	Mitico = hex("e0457b"),
} :: { [string]: Color3 }

Theme.rarityOrder = { "Comum", "Raro", "Epico", "Lendario", "Mitico" }

Theme.rainbow = { "e5403a", "f08a2c", "f2c531", "4e9a3f", "3f8fb5", "6b4bc3", "c64fae" }

-- Silkscreen, a mesma fonte dos números da web (Creator Store)
Theme.font = Font.fromId(12187371840, Enum.FontWeight.Regular, Enum.FontStyle.Normal)
Theme.fontBold = Font.fromId(12187371840, Enum.FontWeight.Bold, Enum.FontStyle.Normal)

return Theme
