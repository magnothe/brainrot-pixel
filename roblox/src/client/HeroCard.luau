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

HeroCard.WIDTH = 124
HeroCard.HEIGHT = 142

local ART_W, ART_H = 112, 62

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
	local color = Theme.rarity[hero.rarity]
	local root = Kit.frame(parent, x, y, HeroCard.WIDTH, HeroCard.HEIGHT)
	Kit.frame(root, 0, 4, HeroCard.WIDTH, HeroCard.HEIGHT, Theme.ink, 0.45)
	local border = Kit.frame(root, 0, 0, HeroCard.WIDTH, HeroCard.HEIGHT, color)
	local shine = if hero.rarity == "Mitico" then Kit.rainbow(border) else nil
	local _, inner = Kit.box(root, 4, 4, HeroCard.WIDTH - 8, HeroCard.HEIGHT - 8, 2, Theme.cream)

	local art = Kit.frame(inner, 0, 0, ART_W, ART_H, Theme.white)
	art.ClipsDescendants = true
	artBack(art, hero.rarity, variant)
	local tick = artHero(art, hero, ART_W, ART_H, variant, skin)
	Kit.frame(inner, 0, ART_H, ART_W, 2, Theme.ink)

	local lvBox = Kit.frame(art, 3, 3, 38, 14, Theme.ink)
	lvBox.ZIndex = 5
	local lv = Kit.text(lvBox, "", 0, 0, 38, 14, { size = 10, color = Theme.white })
	local stars = Roster.rarityStars(hero.rarity)
	for i = 1, stars do
		local icon = Kit.icon(art, if hero.rarity == "Mitico" then `star{i}` else "star", ART_W - 3 - (stars - i + 1) * 12, 3, 11)
		icon.ZIndex = 5
	end

	local name = Kit.text(inner, hero.name, 4, ART_H + 4, ART_W - 8, 18, { size = 11, align = Enum.TextXAlignment.Left })
	name.TextTruncate = Enum.TextTruncate.AtEnd

	local barY = ART_H + 38
	Kit.frame(inner, 5, barY, 64, 10, Theme.ink)
	Kit.frame(inner, 7, barY + 2, 60, 6, Theme.hex("3b2418"))
	local hp = Kit.frame(inner, 7, barY + 2, 60, 6, Theme.basil)
	local pizza = Kit.pizza(inner, ART_W - 39, ART_H + 24, 34)
	local shade = Kit.frame(inner, 0, 0, ART_W, HeroCard.HEIGHT - 12, Theme.ink, 1)
	shade.ZIndex = 10
	Kit.click(root, onClick)

	local card = {}

	-- u = { level, hp, maxHp, energy, alive }
	function card.update(u: any, time: number, motion: boolean)
		lv.Text = Text.t("common.level", { n = u.level })
		local p = math.clamp(u.hp / u.maxHp, 0, 1)
		hp.Size = UDim2.fromOffset(60 * p, 6)
		hp.BackgroundColor3 = if p <= 0.3 then Theme.tomato else Theme.basil
		Kit.setPizza(pizza, u.energy)
		local ready = u.alive and u.energy >= 100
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
	Kit.frame(root, 0, 4, w, h, Theme.ink, 0.45)
	local border = Kit.frame(root, 0, 0, w, h, color)
	local shine = if hero.rarity == "Mitico" then Kit.rainbow(border) else nil
	local ring = Kit.frame(root, 1, 1, w - 2, h - 2, Theme.white)
	ring.Visible = false
	local _, inner = Kit.box(root, 4, 4, w - 8, h - 8, 2, Theme.cream)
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
		Kit.text(lv, Text.t("common.level", { n = o.level }), 0, 0, 38, 14, { size = 10, color = Theme.white })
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
	Kit.text(inner, hero.name, 4, ah + 3, aw - 8, 34, { size = 11, align = Enum.TextXAlignment.Left, wrap = true })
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
