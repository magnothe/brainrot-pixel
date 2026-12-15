--!nonstrict
-- Janelas da tela de Heróis: Evoluir (ouro + pergaminhos) e Detalhes (de onde vem cada status).
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Heroes = require(Shared.Core.Heroes)
local Util = require(Shared.Core.Util)
local Variants = require(Shared.Core.Variants)
local Wallet = require(Shared.Core.Wallet)
local Text = require(Shared.Text)
local Kit = require("./Kit")
local Sprite = require("./Sprite")
local Sfx = require("./Sfx")
local Theme = require("./Theme")
local Variant = require("./Variant")
local WeaponView = require("./WeaponView")

local t = Text.t
local hex = Theme.hex
local LEFT, RIGHT = Enum.TextXAlignment.Left, Enum.TextXAlignment.Right
local balance = Game.balance

local HeroModals = {}

-- Linha de status. up = quanto sobe no próximo nível; power = linha escura do Poder.
function HeroModals.statRow(parent: Instance, x: number, y: number, w: number, name: string, value: string, up: string?, power: boolean?)
	local row = Kit.frame(parent, x, y, w, 20, if power then hex("3b2a22") else hex("e6d3b1"))
	Kit.frame(row, 0, 18, w, 2, if power then Theme.ink else Theme.creamDeep)
	local color = if power then Theme.white else Theme.ink
	local right = if up then w - 86 else w - 6
	Kit.text(row, name, 6, 0, 90, 18, { size = 12, color = color, align = LEFT })
	Kit.text(row, value, right - 110, 0, 110, 18, { size = 13, color = if power then Theme.gold else color, align = RIGHT, bold = true })
	if up then
		Kit.text(row, up, w - 80, 0, 74, 18, { size = 11, color = if power then hex("9ff08a") else Theme.basilDark, align = RIGHT })
	end
end

local statRow = HeroModals.statRow

-- screen = a tela de Heróis. Devolve { refresh, tick }.
function HeroModals.evolve(screen: any, hero: any, onClose: () -> ()): any
	local body, close = Kit.modal(screen.ctx.root, t("heroes.evolveTitle"), 620, 376, onClose)
	local zone = Kit.frame(body, 0, 0, 620, 376)
	local modal: any = { tick = function(_: number) end, close = close }
	local lastKey: string? = nil
	local warn: TextLabel? = nil

	local function level(times: number): () -> ()
		return function()
			local r = screen:ask("levelUp", { id = hero.id, times = times })
			if r.ok then
				Sfx.play("levelUp")
				Kit.toast(t("heroes.leveled", { name = hero.name, n = r.level }), true)
			elseif r.reason then
				Kit.toast(t(`heroes.reason.{r.reason}`))
			end
		end
	end

	function modal.refresh()
		local save = screen:save()
		local own = save.heroes[hero.id]
		local info = Heroes.heroInfo(save, hero, balance)
		local atMax = own.level >= Heroes.maxLevel(own, balance)
		local q = Heroes.levelUpQuote(save, hero.id, balance)
		local gold = Wallet.funds(save, "gold", balance)
		local short = t("need.gold", { n = Text.number(q.gold - gold) })
		local key = `{own.level}|{own.xp}|{q.reason}|{gold < q.gold}`
		for _, id in ipairs(Heroes.SCROLL_IDS) do
			key ..= `|{save.inventory[id]}`
		end
		if key == lastKey then
			-- só o ouro mudou (a batalha continua): acerta a frase de quanto falta
			if warn and q.reason == "noGold" then
				warn.Text = short
			end
			return
		end
		lastKey, warn = key, nil
		zone:ClearAllChildren()

		local _, pic = Kit.box(zone, 0, 0, 180, 220, 3, Theme.white)
		Variant.gradient(pic, { "fffdf4", "e6cfa3" }, 90)
		modal.tick = Sprite.view(pic, hero.id, 174, 160, { anim = if atMax then "victory" else "idle", variant = own.variant, pad = 4 })
		Kit.text(pic, hero.name, 6, 164, 162, 46, { size = 15, wrap = true, bold = true })

		local x, w = 196, 424
		local lv = t("common.level", { n = own.level })
		Kit.text(zone, lv, x, 0, 130, 28, { size = 21, align = LEFT, bold = true })
		if atMax then
			Kit.text(zone, t("heroes.maxLevel"), x, 44, w, 28, { size = 20, align = LEFT, bold = true })
			Kit.text(zone, t("heroes.awakenSoon", { n = balance.awaken.newMax }), x, 78, w, 50, { size = 13, color = Theme.inkSoft, align = LEFT, wrap = true })
			return
		end
		local lw = Kit.textWidth(lv, 21)
		Kit.text(zone, ">", x + lw + 6, 0, 20, 28, { size = 21, color = Theme.terracotta })
		Kit.text(zone, t("common.level", { n = own.level + 1 }), x + lw + 34, 0, 160, 28, { size = 21, color = Theme.basilDark, align = LEFT, bold = true })

		-- status de agora e quanto sobe
		local grown = Util.merge(own, { level = own.level + 1 })
		local after = Heroes.heroInfo(Util.merge(save, { heroes = Util.merge(save.heroes, { [hero.id] = grown }) }), hero, balance)
		for i, k in ipairs({ "hp", "atk", "def" }) do
			statRow(zone, x, 34 + (i - 1) * 23, w, string.upper(k), Text.number(info.stats[k]), `+{Text.number(after.stats[k] - info.stats[k])}`)
		end
		statRow(zone, x, 103, w, t("heroes.power"), Text.number(info.power), `+{Text.number(after.power - info.power)}`, true)

		-- custo e pergaminhos
		Kit.text(zone, t("heroes.cost"), x, 134, w, 18, { size = 12, color = Theme.inkSoft, align = LEFT })
		Kit.icon(zone, "coin", x, 156, 20)
		local price = Text.number(q.gold)
		Kit.text(zone, price, x + 26, 156, 150, 20, { size = 15, color = if gold < q.gold then Theme.tomato else Theme.ink, align = LEFT, bold = true })
		local px = x + 50 + Kit.textWidth(price, 15)
		Kit.icon(zone, "scroll", px, 156, 20)
		Kit.text(zone, `{Text.number(q.xpNeed)} XP`, px + 26, 156, 160, 20, { size = 15, color = if q.reason == "noScrolls" then Theme.tomato else Theme.ink, align = LEFT, bold = true })
		for i, id in ipairs(Heroes.SCROLL_IDS) do
			local y = 184 + (i - 1) * 22
			Kit.icon(zone, Kit.itemIconOf(id), x, y, 18)
			Kit.text(zone, `{t(`item.{id}`)} ({balance.level.scrolls[id]} XP)`, x + 24, y, 290, 18, { size = 11, align = LEFT })
			Kit.text(zone, `×{Text.number(Heroes.scrollCount(save, id, balance))}`, x + 306, y, 70, 18, { size = 12, align = RIGHT, bold = true })
			local use = q.plan and q.plan.use[id]
			if use and not Wallet.isInfinite(save, "scrolls", balance) then
				Kit.text(zone, `-{use}`, x + 378, y, 46, 18, { size = 12, color = Theme.tomato, align = RIGHT })
			end
		end
		if not q.ok then
			local text = if q.reason == "noGold" then short else t(`heroes.reason.{q.reason}`)
			warn = Kit.text(zone, text, x, 266, 250, 34, { size = 13, color = Theme.tomatoDark, align = LEFT, wrap = true })
			Kit.button(zone, t("need.get"), x + w - 160, 266, 160, 34, "primary", function()
				screen.ctx.shop(if q.reason == "noGold" then "gold" else "boost")
			end)
		end
		for i, b in ipairs({ { "+1", 1, "primary" }, { "+5", 5, "primary" }, { t("heroes.plusMax"), 1000, "neutral" } }) do
			Kit.button(zone, b[1], x + (i - 1) * 144, 320, 136, 46, if q.ok then b[3] else "off", level(b[2]))
		end
	end

	modal.refresh()
	return modal
end

function HeroModals.details(screen: any, hero: any)
	local info = Heroes.heroInfo(screen:save(), hero, balance)
	local base = balance.classes[hero.class]
	local body = Kit.modal(screen.ctx.root, hero.name, 640, 270)
	local desc = `{t(`class.{hero.class}`)}: {t(`classDesc.{hero.class}`)}`
	Kit.text(body, desc, 0, 0, 640, 36, { size = 13, align = LEFT, wrap = true })

	local rarity = `×{balance.rarityMult[hero.rarity]}`
	local level = string.format("×%.2f", 1 + balance.level.growthPerLevel * (info.level - 1))
	local seals = string.format("×%.2f", 1 + balance.seals.growthPerSeal * info.seals)
	local variant = `×{Variants.variantDef(info.variant, balance).mult}`
	local rows = {
		{
			"",
			t("heroes.bd.base"),
			t(`rarity.{hero.rarity}`),
			t("common.level", { n = info.level }),
			t("heroes.bd.seals", { n = info.seals }),
			t(`variant.{info.variant}`),
			t("heroes.bd.total"),
		},
		{ "HP", base.hp, rarity, level, seals, variant, Text.number(info.stats.hp) },
		{ "ATK", base.atk, rarity, level, seals, variant, Text.number(info.stats.atk) },
		{ "DEF", base.def, rarity, level, "-", variant, Text.number(info.stats.def) },
		{ "VEL", base.spd, "", "", "", "", Text.number(Util.round(info.stats.spd)) },
	}
	local xs, ws = { 0, 50, 132, 236, 316, 424, 532 }, { 46, 78, 100, 76, 104, 104, 104 }
	for i, row in ipairs(rows) do
		local y = 44 + (i - 1) * 32
		for c, v in ipairs(row) do
			local text = tostring(v)
			Kit.text(body, text, xs[c], y, ws[c], 24, {
				size = Kit.fit(text, if i == 1 then 12 else 14, ws[c]),
				align = if c == 1 then LEFT else RIGHT,
				bold = i == 1 or c == 7,
			})
		end
		Kit.frame(body, 0, y + 26, 640, if i == 1 then 3 else 2, if i == 1 then Theme.ink else Theme.creamDeep)
	end
	local extra = t("heroes.bd.extra", { crit = Util.round(info.stats.crit * 100), range = t(`heroes.range.{base.range}`) })
	if info.owned then
		extra ..= ` · {t("heroes.bd.copies", { n = info.owned.copies or 1 })}`
	end
	if info.weapon then
		extra ..= ` · {WeaponView.name(info.weapon.kind)}: {table.concat(WeaponView.bonusLines(info.weapon), ", ")}`
	end
	Kit.text(body, extra, 0, 214, 640, 40, { size = 12, color = Theme.inkSoft, align = LEFT, wrap = true })
end

return HeroModals
