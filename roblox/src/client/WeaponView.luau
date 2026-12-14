--!nonstrict
-- Armas na tela: o desenho, o card, a aba Armas da Bolsa e as janelas de escolher arma e herói.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Heroes = require(Shared.Core.Heroes)
local Roster = require(Shared.Core.Roster)
local Skins = require(Shared.Core.Skins)
local Weapons = require(Shared.Core.Weapons)
local Text = require(Shared.Text)
local Images = require("./Images")
local Kit = require("./Kit")
local ScreenFrame = require("./ScreenFrame")
local Sfx = require("./Sfx")
local Sprite = require("./Sprite")
local Theme = require("./Theme")
local Variant = require("./Variant")

local t = Text.t
local hex = Theme.hex
local LEFT, RIGHT = Enum.TextXAlignment.Left, Enum.TextXAlignment.Right
local TOP = ScreenFrame.TOP

local WeaponView = {}
WeaponView.CARD_W, WeaponView.CARD_H = 112, 122

function WeaponView.name(kind: string): string
	return t(`weapon.name.{kind}`)
end

-- Desenho da arma: a arte grande, se já foi enviada; senão o ícone provisório
function WeaponView.icon(parent: Instance, kind: string, x: number, y: number, size: number): ImageLabel
	local name = `weapon_{kind}`
	if not Images.has(name) then
		return Kit.icon(parent, `w_{kind}`, x, y, size)
	end
	return Kit.make("ImageLabel", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(size, size),
		BackgroundTransparency = 1,
		Image = Images.get(name),
		Parent = parent,
	})
end

-- "+16% Ataque", na ordem de sempre
function WeaponView.bonusLines(w: any): { string }
	local out = {}
	local b = Weapons.bonus(w)
	for _, stat in ipairs(Weapons.STATS) do
		if b[stat] then
			local n = string.gsub(string.format("%.1f", b[stat] * 100), "%.0$", "")
			table.insert(out, `+{string.gsub(n, "%.", ",")}% {t(`weapon.stat.{stat}`)}`)
		end
	end
	return out
end

-- Muda quando muda algo que as telas de armas mostram
function WeaponView.key(save: any): string
	local key = `{Weapons.limit(save)}`
	for _, w in ipairs(Weapons.ensure(save).bag) do
		key ..= `|{w.id}{Weapons.holder(save, w.id) or ""}`
	end
	return key
end

-- Card com raridade, nota e quem está usando
function WeaponView.card(parent: Instance, x: number, y: number, save: any, w: any, selected: boolean, onClick: () -> ())
	local W, H = WeaponView.CARD_W, WeaponView.CARD_H
	local def = Weapons.def(w.kind)
	local cell = Kit.frame(parent, x, y, W, H)
	if selected then
		Kit.frame(cell, -4, -4, W + 8, H + 8, Theme.gold)
	end
	Kit.frame(cell, 0, 4, W, H, Theme.ink, 0.7)
	local _, edge = Kit.box(cell, 0, 0, W, H, 3, Theme.rarity[def.rarity])
	if def.rarity == "Mitico" then
		Kit.rainbow(edge)
	end
	local inner = Kit.frame(edge, 3, 3, W - 12, H - 12, Theme.white)
	Variant.gradient(inner, { "fff8e6", "e6cfa3" }, 90)
	WeaponView.icon(inner, w.kind, 18, 10, W - 48)
	local grade = t("weapon.grade", { n = w.grade })
	local gw = Kit.textWidth(grade, 11) + 10
	local tag = Kit.frame(inner, (W - 12 - gw) / 2, H - 32, gw, 16, if w.grade >= 9 then Theme.gold else Theme.ink)
	Kit.text(tag, grade, 0, 0, gw, 16, { size = 11, color = if w.grade >= 9 then Theme.ink else Theme.white })
	local holder = Weapons.holder(save, w.id)
	if holder and Roster.findHero(Game.roster, holder) then
		local box = Kit.frame(inner, W - 44, 0, 32, 32, Theme.ink)
		local face = Kit.frame(box, 2, 2, 28, 28, Theme.cream)
		face.ClipsDescendants = true
		Sprite.portrait(face, holder, 28, 28)
	end
	Kit.click(cell, onClick)
end

------------------------------------------------------------ janelas

-- Escolhe a arma de um herói. screen precisa de ctx.root, save() e ask().
function WeaponView.pickFor(screen: any, hero: any)
	local save = screen:save()
	local W, H = 620, 430
	local body, close = Kit.modal(screen.ctx.root, t("weapon.pickFor", { name = hero.name }), W, H)
	local now = Weapons.of(save, hero.id)
	Kit.text(body, if now then `{WeaponView.name(now.kind)} · {table.concat(WeaponView.bonusLines(now), " · ")}` else t("weapon.none"), 0, 0, W, 34, {
		size = 13,
		align = LEFT,
		wrap = true,
	})
	local list = Weapons.sorted(save)
	local grid, setHeight = Kit.scroll(body, 0, 40, W, H - 92)
	for i, w in ipairs(list) do
		WeaponView.card(grid, 6 + (i - 1) % 5 * 120, 6 + (i - 1) // 5 * 134, save, w, now ~= nil and now.id == w.id, function()
			if screen:ask("equipWeapon", { hero = hero.id, weapon = w.id }).ok then
				close()
				Sfx.play("claim")
				Kit.toast(t("weapon.equipped", { name = hero.name, weapon = WeaponView.name(w.kind) }), true)
			end
		end)
	end
	setHeight(12 + math.ceil(#list / 5) * 134)
	if #list == 0 then
		Kit.text(grid, t("weapon.empty"), 60, 90, W - 120, 60, { size = 14, color = Theme.inkSoft, wrap = true })
	end
	Kit.text(body, t("weapon.one"), 0, H - 44, if now then W - 200 else W, 40, { size = 12, color = Theme.inkSoft, align = LEFT, wrap = true })
	if now then
		Kit.button(body, t("weapon.takeOff"), W - 180, H - 42, 180, 38, "danger", function()
			if screen:ask("equipWeapon", { hero = hero.id, weapon = false }).ok then
				close()
			end
		end)
	end
end

-- Escolhe quem vai usar a arma
local function pickHero(screen: any, w: any)
	local save = screen:save()
	local W, H = 620, 400
	local body, close = Kit.modal(screen.ctx.root, t("weapon.pickHero"), W, H)
	local grid, setHeight = Kit.scroll(body, 0, 0, W, H)
	local list = Heroes.listOwned(save, Game.roster, Game.balance)
	for i, h in ipairs(list) do
		local cell = Kit.frame(grid, 4 + (i - 1) % 6 * 101, 4 + (i - 1) // 6 * 112, 94, 104)
		local _, edge = Kit.box(cell, 0, 0, 94, 104, 3, Theme.rarity[h.hero.rarity])
		local art = Kit.frame(edge, 2, 2, 84, 66, Theme.cream)
		art.ClipsDescendants = true
		Sprite.portrait(art, Skins.worn(h.owned) or h.hero.id, 84, 66)
		local name = Kit.text(edge, h.hero.name, 2, 70, 84, 26, { size = 9, color = Theme.white, outline = 1, wrap = true })
		name.TextTruncate = Enum.TextTruncate.AtEnd
		if h.weapon then
			WeaponView.icon(art, h.weapon.kind, 60, 42, 22)
		end
		Kit.click(cell, function()
			if screen:ask("equipWeapon", { hero = h.hero.id, weapon = w.id }).ok then
				close()
				Sfx.play("claim")
				Kit.toast(t("weapon.equipped", { name = h.hero.name, weapon = WeaponView.name(w.kind) }), true)
			end
		end)
	end
	setHeight(8 + math.ceil(#list / 6) * 112)
end

------------------------------------------------------------ aba da Bolsa

local function detail(self: any, parent: Instance, save: any, w: any)
	local d = Kit.panel(parent, 886, TOP, 380, 620)
	local W = 358
	if not w then
		Kit.text(d, t("weapon.one"), 10, 200, W - 20, 80, { size = 14, color = Theme.inkSoft, wrap = true })
		return
	end
	local def = Weapons.def(w.kind)
	local _, edge = Kit.box(d, 0, 0, W, 170, 3, Theme.rarity[def.rarity])
	if def.rarity == "Mitico" then
		Kit.rainbow(edge)
	end
	local art = Kit.frame(edge, 3, 3, W - 12, 158, Theme.white)
	Variant.gradient(art, { "fff6dd", "e6cfa3" }, 90)
	WeaponView.icon(art, w.kind, (W - 152) / 2, 9, 140)
	local name = WeaponView.name(w.kind)
	Kit.text(d, name, 0, 178, W, 28, { size = Kit.fit(name, 20, W), align = LEFT, bold = true })
	Kit.rarityTag(d, 0, 212, def.rarity)
	Kit.text(d, t("weapon.grade", { n = w.grade }), W - 150, 210, 150, 24, { size = 18, align = RIGHT, bold = true })
	local set = Kit.bar(d, 0, 240, W, 12, if w.grade >= 9 then Theme.gold else Theme.aqua)
	set(w.grade / Weapons.GRADES)
	local lines = WeaponView.bonusLines(w)
	local _, box = Kit.box(d, 0, 264, W, 34 + #lines * 24, 2, hex("fff6e0"))
	Kit.text(box, t("weapon.bonus"), 8, 4, W - 20, 20, { size = 13, color = hex("7c3219"), align = LEFT })
	for i, line in ipairs(lines) do
		Kit.text(box, line, 8, 4 + i * 24, W - 20, 22, { size = 15, color = Theme.basilDark, align = LEFT, bold = true })
	end
	local y = 310 + #lines * 24
	local holder = Weapons.holder(save, w.id)
	local hero = if holder then Roster.findHero(Game.roster, holder) else nil
	Kit.text(d, if hero then t("weapon.usedBy", { name = hero.name }) else t("weapon.free"), 0, y, W, 20, { size = 13, color = Theme.inkSoft, align = LEFT })
	if def.boss then
		Kit.text(d, t("weapon.bossOnly"), 0, y + 22, W, 20, { size = 13, color = Theme.tomatoDark, align = LEFT })
	end
	Kit.button(d, t("weapon.equipOn"), 0, 494, W, 46, "primary", function()
		pickHero(self, w)
	end)
	if holder then
		Kit.button(d, t("weapon.takeOff"), 0, 548, W, 46, "neutral", function()
			self:ask("equipWeapon", { hero = holder, weapon = false })
		end)
	else
		Kit.button(d, t("weapon.sell", { n = Text.number(Weapons.sellPrice(w)) }), 0, 548, W, 46, "danger", function()
			local r = self:ask("sellWeapon", w.id)
			if r.ok then
				Sfx.play("buy")
				Kit.toast(t("weapon.sold", { n = Text.number(r.gold) }), true)
			end
		end)
	end
end

-- self = tela feita por Economy.screen. self.weapon guarda a escolhida.
function WeaponView.bagTab(self: any, save: any, body: Instance)
	local list = Weapons.sorted(save)
	local cur = Weapons.find(save, self.weapon) or list[1]
	local panel = Kit.panel(body, 14, TOP, 862, 620)
	Kit.text(panel, t("weapon.count", { n = #list, max = Weapons.limit(save) }), 4, 4, 300, 34, { size = 14, align = LEFT })
	Kit.button(panel, t("weapon.sellWeak"), 500, 2, 340, 36, "clay", function()
		local ask, close = Kit.modal(self.ctx.root, t("weapon.sellWeak"), 420, 130)
		Kit.text(ask, t("weapon.sellWeakAsk"), 0, 6, 420, 50, { size = 14, wrap = true })
		Kit.button(ask, t("common.cancel"), 40, 78, 160, 46, "neutral", close)
		Kit.button(ask, t("weapon.sellYes"), 220, 78, 160, 46, "danger", function()
			close()
			local r = self:ask("sellWeak")
			if r.ok then
				Sfx.play("buy")
				Kit.toast(t("weapon.sold", { n = Text.number(r.gold) }), true)
			elseif not r.busy then
				Kit.toast(t("weapon.nothing"))
			end
		end)
	end)
	local grid, setHeight = Kit.scroll(panel, 0, 46, 848, 552)
	for i, w in ipairs(list) do
		WeaponView.card(grid, 6 + (i - 1) % 7 * 119, 6 + (i - 1) // 7 * 134, save, w, cur == w, function()
			self.weapon = w.id
			self:refresh()
		end)
	end
	setHeight(12 + math.ceil(#list / 7) * 134)
	if #list == 0 then
		Kit.text(grid, t("weapon.empty"), 150, 200, 548, 60, { size = 15, color = Theme.inkSoft, wrap = true })
	end
	detail(self, body, save, cur)
end

return WeaponView
