--!strict
-- Card compacto do time em batalha: moldura da raridade, estrelas, HP e energia em pizza.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Roster = require(Shared.Core.Roster)
local Text = require(Shared.Text)
local Kit = require("./Kit")
local Sprite = require("./Sprite")
local Theme = require("./Theme")
local Variant = require("./Variant")
local WeaponView = require("./WeaponView")

local HeroCard = {}

HeroCard.WIDTH = 134
HeroCard.HEIGHT = 148

local ART_W, ART_H = 120, 84

-- Fundo do desenho: cor da raridade clareada, ou o da variante
local function artBack(art: Frame, rarity: string, variant: string?)
	local special = Variant.artColors(variant)
	if special then
		Variant.gradient(art, special, 90)
		return
	end
	local color = Theme.rarity[rarity]
	Kit.make("UIGradient", {
		Rotation = 90,
		Color = ColorSequence.new(color:Lerp(Theme.white, 0.55), color:Lerp(Theme.cream, 0.75)),
		Parent = art,
	})
end

-- Desenho do herói no card. Só os Míticos se mexem; devolve a função que anda a animação deles.
-- Com skin, entra a arte dela, sem a tinta da variante.
local function artHero(art: Frame, hero: any, w: number, h: number, variant: string?, skin: string?): (number) -> ()
	if skin then
		variant = nil
	end
	if hero.rarity == "Mitico" then
		return Sprite.view(art, skin or hero.id, w, h, { variant = variant })
	end
	Sprite.portrait(art, skin or hero.id, w, h, variant)
	return Variant.sparkles(art, variant, w, h, 1) or function() end
end

-- Card do time em batalha. hero = entrada do roster. onClick = soltar o Especial (só com a automática desligada).
function HeroCard.new(parent: Instance, x: number, y: number, hero: any, variant: string?, onClick: () -> (), skin: string?): any
	local W, H = HeroCard.WIDTH, HeroCard.HEIGHT
	local root = Kit.frame(parent, x, y, W, H)
	Kit.frame(root, 3, 5, W - 6, H, Theme.ink, 0.5)
	local _, border = Kit.box(root, 0, 0, W, H, 3, Theme.rarity[hero.rarity])
	local shine = if hero.rarity == "Mitico" then Kit.rainbow(border) else nil
	Kit.frame(border, 0, 0, W - 6, 2, Theme.white, 0.4)
	local inner = Kit.frame(border, 4, 4, ART_W, H - 14, Theme.nightDark)

	local art = Kit.frame(inner, 0, 0, ART_W, ART_H, Theme.white)
	art.ClipsDescendants = true
	artBack(art, hero.rarity, variant)
	local tick = artHero(art, hero, ART_W, ART_H, variant, skin)
	Kit.frame(inner, 0, ART_H, ART_W, 3, Theme.ink)

	local lvBox = Kit.frame(art, 0, 0, 50, 18, Theme.ink)
	lvBox.ZIndex = 5
	local lv = Kit.text(lvBox, "", 0, 0, 48, 17, { size = 12, color = Theme.gold, pixel = true })
	local stars = Roster.rarityStars(hero.rarity)
	for i = 1, stars do
		local icon = Kit.icon(art, if hero.rarity == "Mitico" then `star{i}` else "star", 3 + (i - 1) * 14, ART_H - 17, 14)
		icon.ZIndex = 5
	end

	Kit.text(inner, hero.name, 5, ART_H + 4, ART_W - 10, 18, { size = 12, color = Theme.white, align = Enum.TextXAlignment.Left })

	local setHp, hp = Kit.bar(inner, 5, ART_H + 28, ART_W - 46, 15, Theme.basil)
	local pizza = Kit.pizza(inner, ART_W - 37, ART_H + 16, 35)
	pizza.ZIndex = 3
	local shade = Kit.frame(inner, 0, 0, ART_W, H - 14, Theme.ink, 1)
	shade.ZIndex = 10
	Kit.click(root, onClick)

	local card = {}

	-- u = { level, hp, maxHp, energy, alive }
	function card.update(u: any, time: number, motion: boolean)
		lv.Text = Text.t("common.level", { n = u.level })
		local p = math.clamp(u.hp / u.maxHp, 0, 1)
		setHp(p)
		hp.BackgroundColor3 = if p <= 0.3 then Theme.tomato else Theme.basil
		Kit.setPizza(pizza, u.energy)
		local ready = u.alive and u.energy >= 100
		pizza.Rotation = if ready and motion then math.sin(time * 14) * 7 else 0 -- especial pronto: a pizza treme
		pizza.ImageColor3 = if ready and motion and time % 0.6 < 0.3 then Theme.hex("ffe28a") else Theme.white
		shade.BackgroundTransparency = if u.alive then 1 else 0.45
		if shine then
			shine.Offset = Vector2.new(if motion then (time / 1.6) % 1 - 0.5 else 0, 0)
		end
		tick(if motion then time else 0)
	end

	function card.destroy()
		root:Destroy()
	end

	return card
end

export type FullOptions = { level: number?, seals: number?, variant: string?, locked: boolean?, skin: string?, weapon: string? }

HeroCard.FULL_HEIGHT = 164

-- Card completo das listas (Heróis e Invocação). Largura livre, altura FULL_HEIGHT.
function HeroCard.full(parent: Instance, x: number, y: number, w: number, hero: any, o: FullOptions): any
	local color = Theme.rarity[hero.rarity]
	local variant = if o.locked then nil else o.variant
	local h = HeroCard.FULL_HEIGHT
	local root = Kit.frame(parent, x, y, w, h)
	Kit.frame(root, 3, 5, w - 6, h, Theme.ink, 0.5)
	local _, border = Kit.box(root, 0, 0, w, h, 3, color)
	local shine = if hero.rarity == "Mitico" then Kit.rainbow(border) else nil
	local ring = Kit.frame(root, 3, 3, w - 6, h - 6, Theme.white)
	ring.Visible = false
	local inner = Kit.frame(root, 6, 6, w - 12, h - 12, Theme.cream)
	local aw, ah = w - 12, 96
	local art = Kit.frame(inner, 0, 0, aw, ah, Theme.white)
	art.ClipsDescendants = true
	artBack(art, hero.rarity, variant)
	local tick = function(_: number) end
	if o.locked then
		local label = Sprite.portrait(art, hero.id, aw, ah)
		label.ImageColor3 = Color3.new(0, 0, 0)
		label.ImageTransparency = 0.25
	else
		tick = artHero(art, hero, aw, ah, variant, o.skin)
	end
	Kit.frame(inner, 0, ah, aw, 2, Theme.ink)

	local over = Kit.frame(art, 0, 0, aw, ah)
	over.ZIndex = 6
	if o.level then
		local lv = Kit.frame(over, 3, 3, 38, 14, Theme.ink)
		Kit.text(lv, Text.t("common.level", { n = o.level }), 0, 0, 38, 14, { size = 10, color = Theme.gold, pixel = true })
	end
	if o.seals and o.seals > 0 then
		local seal = Kit.frame(over, 3, 20, 22, 14, Theme.gold)
		Kit.text(seal, `+{o.seals}`, 0, 0, 22, 14, { size = 10 })
	end
	if o.weapon then
		WeaponView.icon(over, o.weapon, aw - 29, ah - 29, 26)
	end
	local stars = Roster.rarityStars(hero.rarity)
	Kit.stars(over, aw - 3 - stars * 12, 3, hero.rarity, 11)
	local v = Variant.special(variant)
	if v then
		Variant.tag(over, v, 3, ah - 18, 8)
	end
	Kit.text(inner, hero.name, 4, ah + 3, aw - 8, 34, { size = if #hero.name > 22 then 9 else 11, align = Enum.TextXAlignment.Left, wrap = true })
	Kit.text(inner, Text.t(`class.{hero.class}`), 4, ah + 37, aw - 8, 12, { size = 9, color = Theme.inkSoft, align = Enum.TextXAlignment.Left })
	return {
		root = root,
		select = function(on: boolean)
			ring.Visible = on
		end,
		tick = function(t: number)
			if shine then
				shine.Offset = Vector2.new((t / 1.6) % 1 - 0.5, 0)
			end
			tick(t)
		end,
	}
end

return HeroCard
