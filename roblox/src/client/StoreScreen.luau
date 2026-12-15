--!nonstrict
-- Loja Premium: ofertas em Robux e compras com gemas. O preço e a entrega são do servidor (Payments e Core/Store).
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Daily = require(Shared.Core.Daily)
local Heroes = require(Shared.Core.Heroes)
local Roster = require(Shared.Core.Roster)
local Skins = require(Shared.Core.Skins)
local Store = require(Shared.Core.Store)
local Util = require(Shared.Core.Util)
local Variants = require(Shared.Core.Variants)
local ItemsData = require(Shared.Data.Items)
local RobuxIds = require(Shared.Data.RobuxIds)
local Text = require(Shared.Text)
local Clock = require("./Clock")
local Economy = require("./Economy")
local Images = require("./Images")
local Kit = require("./Kit")
local ScreenFrame = require("./ScreenFrame")
local Sfx = require("./Sfx")
local Sprite = require("./Sprite")
local Theme = require("./Theme")
local Variant = require("./Variant")

local t = Text.t
local hex = Theme.hex
local LEFT = Enum.TextXAlignment.Left
local balance = Game.balance
local W, H = 1230, 566 -- área útil, sem a nota de baixo
local TIER = { [3] = "cdefff", [4] = "e3c6ff", [5] = "ffd36a" }
local OFFER_BACK = {
	starter = { "ffe9a0", "ffb84d" },
	card30 = { "e2f7ff", "9fdcf5" },
	pass_scroll = { "f8eaff", "d9b3ee" },
}

local StoreScreen = {}

-- Nome de uma oferta para avisos
function StoreScreen.offerName(id: string): string
	local skin = string.match(id, "^(.-)_promo$") -- skin da oferta do dia: o nome é o da skin
	if skin then
		return t(`store.{skin}`)
	end
	local p = Util.findId(Store.STORE.robux, id)
	if p and p.hero then
		local hero = Roster.findHero(Game.roster, p.hero.id)
		return `{if hero then hero.name else p.hero.id} ({t(`variant.{p.hero.variant}`)})`
	elseif p and p.tab == "gold" then
		return `{Text.number(p.grant.gold)} {t("store.grant.gold")}`
	end
	return t(`store.{id}`)
end

-- O que o jogador pode ver à venda nesta aba
local function robuxList(save: any, tab: string): { any }
	return Util.filter(Store.robuxOffers(save, tab), function(p)
		if save.paidRandomBlocked and Store.feedsSummon(p) then
			return false
		end
		return not p.hero or Roster.findHero(Game.roster, p.hero.id) ~= nil
	end)
end

-- Compra de mentira (só no Studio, sem os produtos criados)
local function confirmTest(self: any, p: any)
	local body, close = Kit.modal(self.ctx.root, t("store.confirmTitle"), 440, 330)
	if p.hero then
		self.confirmTick = Sprite.view(Kit.frame(body, 110, 0, 220, 150), p.hero.id, 220, 150, { anim = "victory", next = "idle", variant = p.hero.variant })
	else
		Kit.icon(body, p.icon, 180, 30, 80)
	end
	local name = StoreScreen.offerName(p.id)
	Kit.text(body, name, 0, 156, 440, 28, { size = Kit.fit(name, 20, 430), bold = true })
	local price = Text.number(p.robux)
	local pw = Kit.textWidth(price, 22)
	Kit.icon(body, "robux", 220 - (pw + 34) / 2, 192, 28)
	Kit.text(body, price, 220 - (pw + 34) / 2 + 34, 192, pw, 28, { size = 22, align = LEFT, bold = true })
	Kit.text(body, t("store.testBuy"), 0, 228, 440, 46, { size = 12, color = Theme.inkSoft, wrap = true })
	Kit.button(body, t("common.cancel"), 50, 284, 160, 46, "neutral", close)
	Kit.button(body, t("store.buy"), 230, 284, 160, 46, "primary", function()
		close()
		self:ask("buyRobux", p.id)
	end)
end

local function buy(self: any, p: any)
	if (RobuxIds[p.id] or 0) == 0 and not Game.studio then
		Kit.toast(t("common.soon"))
	elseif (RobuxIds[p.id] or 0) == 0 then
		confirmTest(self, p)
	else
		self:ask("buyRobux", p.id) -- o Roblox abre a janela oficial
	end
end

local function priceButton(self: any, parent: Instance, p: any, x: number, y: number, w: number)
	if p.owned then
		Kit.button(parent, t("store.owned"), x, y, w, 46, "off", function() end)
	else
		Kit.button(parent, Text.number(p.robux), x, y, w, 46, "danger", function()
			buy(self, p)
		end, "robux")
	end
end

local function card(parent: Instance, x: number, y: number, w: number, h: number, colors: { string }, rotation: number?): Frame
	Kit.frame(parent, x, y + 4, w, h, Theme.ink, 0.72)
	local _, inner = Kit.box(parent, x, y, w, h, 3, Theme.white)
	Variant.gradient(inner, colors, rotation or 90)
	return inner
end

-- Quanto valeria comprando separado, riscado, e o desconto de verdade num selo vermelho (Store.saving)
local function promo(parent: Instance, p: any, x: number, y: number, w: number)
	if p.owned then
		return
	end
	local value, pct = Store.saving(p, balance)
	if not value then
		return
	end
	local tag = `-{pct}%`
	local tw = Kit.textWidth(tag, 17) + 18
	local word = `{t("store.worth")} `
	local num = Text.number(value)
	local ww, nw = Kit.textWidth(word, 14), Kit.textWidth(num, 17)
	local x0 = x + (w - (ww + 20 + nw + 10 + tw)) / 2
	Kit.text(parent, word, x0, y + 2, ww + 2, 22, { size = 14, color = Theme.inkSoft, align = LEFT })
	Kit.icon(parent, "robux", x0 + ww, y + 4, 18)
	Kit.text(parent, num, x0 + ww + 20, y + 1, nw + 4, 24, { size = 17, color = Theme.ink, align = LEFT, bold = true })
	Kit.frame(parent, x0 + ww + 18, y + 13, nw + 8, 2, Theme.tomato, 0.1)
	local _, pill = Kit.box(parent, x0 + ww + 20 + nw + 10, y, tw, 28, 2, Theme.tomato)
	Kit.text(pill, tag, 0, 0, tw - 4, 24, { size = 17, color = Theme.white, bold = true })
end

------------------------------------------------------------ abas

-- Passe Brainrot: a aba inteira é dele
local function vipTab(self: any, save: any, root: Instance)
	local p = robuxList(save, "vip")[1]
	local c = card(root, 0, 0, W, H, { "ffe9a0", "ffb84d", "f0708a" }, 25)
	local _, art = Kit.box(c, 34, 60, 360, 420, 3, hex("fff8ea"))
	Variant.gradient(art, { "fff8ea", "ffd36a" }, 90)
	Images.loadHero("tralalero")
	table.insert(self.ticks, Sprite.view(Kit.frame(art, 0, 40, 354, 340), "tralalero", 354, 340, { anim = "victory" }))
	Kit.stars(art, 138, 16, "Mitico", 15)
	local x, w = 430, W - 470
	Kit.text(c, t("store.vip"), x, 40, w, 52, { size = 40, align = LEFT, bold = true })
	Kit.text(c, t(if save.paidRandomBlocked then "store.vip.descNoGems" else "store.vip.desc"), x, 100, w, 44, { size = 15, align = LEFT, wrap = true })
	local y = 166
	for i, icon in ipairs({ "coin", "gem", "play", "swords", "star" }) do
		if not (icon == "gem" and save.paidRandomBlocked) then
			local _, row = Kit.box(c, x, y, w, 46, 2, hex("fff6e0"))
			Kit.icon(row, icon, 8, 6, 30)
			Kit.text(row, t(`store.vip.b{i}`), 50, 0, w - 60, 42, { size = 16, align = LEFT, wrap = true })
			y += 56
		end
	end
	priceButton(self, c, p, x, H - 88, 240)
end

-- Skins: duas por dia, com 40% de desconto de verdade (o preço normal aparece riscado). Trocam à meia-noite.
local function skinsTab(self: any, save: any, root: Instance)
	local day = Clock.today()
	local ids = Skins.daily(day)
	local _, band = Kit.box(root, 0, 0, W, 56, 3, Theme.tomato)
	Kit.text(band, t("skin.dailyTitle"), 14, 0, 760, 50, { size = 24, color = Theme.white, outline = 2, bold = true, align = LEFT })
	local timer = Kit.text(band, "", W - 420, 0, 400, 50, { size = 20, color = Theme.gold, outline = 2, bold = true, align = Enum.TextXAlignment.Right })
	table.insert(self.ticks, function()
		timer.Text = t("skin.dailyEnds", { time = Clock.short(Daily.msToReset(Clock.now())) })
	end)
	if #ids == 0 then
		Kit.text(root, t("skin.soon"), 0, 200, W, 40, { size = 20, color = Theme.inkSoft })
		return
	end
	local cw, ch = (W - 14) / 2, H - 70
	for i, id in ipairs(ids) do
		local def = Skins.def(id)
		local hero = Roster.findHero(Game.roster, def.hero)
		if not hero then
			continue
		end
		local own = save.heroes[def.hero]
		local has = Skins.owned(save)[id] == true
		local c = card(root, (i - 1) * (cw + 14), 70, cw, ch, { "fff6e0", def.aura[3], def.aura[1] }, 60)
		local box = Kit.frame(c, 8, 8, 280, ch - 24)
		Images.loadHero(id)
		table.insert(self.ticks, Sprite.view(box, id, 280, ch - 24))
		local x, w = 296, cw - 314
		local _, ribbon = Kit.box(c, x, 12, 150, 28, 2, Theme.ink)
		Kit.text(ribbon, t("skin.dailyTag"), 0, 0, 146, 24, { size = 13, color = Theme.gold, bold = true })
		local _, off = Kit.box(c, cw - 104, 8, 92, 50, 3, Theme.tomato)
		Kit.text(off, `-{math.floor((1 - Skins.PROMO) * 100 + 0.5)}%`, 0, 0, 86, 44, { size = 28, color = Theme.white, outline = 2, bold = true })
		local name = t(`store.{id}`)
		Kit.text(c, name, x, 62, w, 64, { size = Kit.fit(name, 24, w * 1.6), align = LEFT, wrap = true, bold = true })
		Kit.rarityTag(c, x, 134, hero.rarity)
		Kit.text(c, hero.name, x, 160, w, 34, { size = 13, align = LEFT, wrap = true })
		local by = ch - 60
		if has then
			local on = Skins.worn(own) == id
			Kit.button(c, t(if on then "skin.takeOff" else "skin.use"), x, by, w, 48, if not own then "off" elseif on then "neutral" else "primary", function()
				if not own then
					Kit.toast(t("skin.needHero"))
				elseif self:ask("equipSkin", { hero = def.hero, skin = if on then false else id }).ok then
					Sfx.play("claim")
				end
			end)
			continue
		end
		local function need(then_: () -> ()): () -> ()
			return function()
				if own then
					then_()
				else
					Kit.toast(t("skin.needHero"))
				end
			end
		end
		-- antes riscado, agora no botão: em Robux e na moeda do jogo
		local function was(y: number, icon: string, price: number)
			local text = Text.number(price)
			local tw = Kit.textWidth(text, 20)
			Kit.text(c, t("skin.was"), x, y, 40, 26, { size = 15, color = Theme.inkSoft, align = LEFT })
			Kit.icon(c, icon, x + 40, y + 2, 22)
			Kit.text(c, text, x + 66, y, tw + 4, 26, { size = 20, color = Theme.ink, align = LEFT, bold = true })
			Kit.frame(c, x + 64, y + 13, tw + 8, 2, Theme.tomato, 0.1)
		end
		local coin, price = Skins.price(def)
		local promoCoin = math.floor(price * Skins.PROMO)
		local short = function(n: number): string
			return if n >= 1e6 then `{string.gsub(tostring(Util.round(n / 1e5) / 10), "%.", ",")} mi` else Text.number(n)
		end
		was(by - 164, "robux", def.robux)
		Kit.button(c, Text.number(Skins.promoRobux(def)), x, by - 134, w, 52, "danger", need(function()
			buy(self, Util.findId(Store.robuxOffers(save, "skins"), `{id}_promo`))
		end), "robux")
		was(by - 70, if coin == "gems" then "gem" else "coin", price)
		Kit.button(c, short(promoCoin), x, by - 40, w, 48, "primary", need(function()
			local r = self:ask("buySkin", id)
			if r.ok then
				Sfx.play("buy")
				Kit.toast(t("store.thanks", { name = name }), true)
			elseif r.missing then
				Kit.toast(t(`need.{r.coin}`, { n = Text.number(r.missing) }))
			end
		end), if coin == "gems" then "gem" else "coin")
	end
end

-- Pilha de gemas ou moedas em pirâmide: quanto maior o pacote, maior a pilha
local PILE = { { 1 }, { 1, 2 }, { 1, 2, 3 }, { 2, 3, 4 }, { 1, 2, 3, 4 } }
local function pile(parent: Instance, icon: string, cx: number, cy: number, w: number, rank: number)
	local rows = PILE[math.clamp(rank, 1, #PILE)]
	local widest = rows[#rows]
	local size = math.min(92, w / (1 + (widest - 1) * 0.62))
	local stepX, stepY = size * 0.62, size * 0.5
	local glow = math.min(w * 1.15, size * (1.6 + #rows * 0.5))
	Kit.make("ImageLabel", {
		Position = UDim2.fromOffset(cx - glow / 2, cy - glow / 2),
		Size = UDim2.fromOffset(glow, glow),
		BackgroundTransparency = 1,
		Image = Images.get("ui_glow"),
		ImageTransparency = 0.15,
		Parent = parent,
	})
	local top = cy - (size + (#rows - 1) * stepY) / 2
	for r, n in ipairs(rows) do
		for k = 1, n do
			Kit.icon(parent, icon, cx - size / 2 + (k - (n + 1) / 2) * stepX, top + (r - 1) * stepY, size)
		end
	end
end

local function offersTab(self: any, save: any, root: Instance)
	local cw, ch = (W - 14) / 2, (H - 14) / 2
	local s = Store.ensureStore(save)
	for i, p in ipairs(robuxList(save, "offers")) do
		local c = card(root, (i - 1) % 2 * (cw + 14), (i - 1) // 2 * (ch + 14), cw, ch, OFFER_BACK[p.id] or { "fff6e0", "ffe3a6" }, 20)
		local _, art = Kit.box(c, 14, 14, 136, 176, 2, hex("fff8ea"))
		Kit.icon(art, p.icon, 20, 40, 92)
		local x, tw = 166, cw - 186
		Kit.text(c, t(`store.{p.id}`), x, 12, tw, 28, { size = 20, align = LEFT, bold = true })
		local desc = t(`store.{p.id}.desc`, { n = p.card and p.card.gemsPerDay, days = p.card and p.card.days })
		local lines = Kit.lines(desc, 13, tw)
		Kit.text(c, desc, x, 44, tw, lines * 17, { size = 13, align = LEFT, wrap = true })
		local y = 52 + lines * 17
		if p.grant then
			local function row(icon: string, text: string)
				Kit.icon(c, icon, x, y, 20)
				Kit.text(c, text, x + 26, y, tw - 26, 20, { size = 13, align = LEFT })
				y += 24
			end
			for _, g in ipairs({ { "gems", "gem" }, { "gold", "coin" }, { "freeSummons", "pizza" } }) do
				if p.grant[g[1]] then
					row(g[2], `{Text.number(p.grant[g[1]])} {t(`store.grant.{g[1]}`)}`)
				end
			end
			for _, def in ipairs(ItemsData.items) do
				local n = p.grant.items and p.grant.items[def.id]
				if n then
					row(Kit.itemIcon(def), `{n} {t(`item.{def.id}`)}`)
				end
			end
		end
		if p.card and s.card.daysLeft > 0 then
			local ready = Store.cardReady(save, Clock.today())
			local text = `{if ready then t("store.cardClaim", { n = p.card.gemsPerDay }) else t("store.cardDone")} · {t("store.cardLeft", { n = s.card.daysLeft })}`
			Kit.button(c, text, 14, ch - 64, 360, 46, if ready then "primary" else "off", function()
				local r = self:ask("claimCard")
				if r.ok then
					Sfx.play("claim")
					Kit.toast(t("shop.freeGot", { n = r.gems }), true)
				end
			end)
		end
		promo(c, p, cw - 206, ch - 98, 206)
		priceButton(self, c, p, cw - 166, ch - 64, 146)
	end
end

-- Combos: um pouco de tudo, sempre com o valor de verdade se comprasse separado
local COMBO_BACK = { { "fff6e0", "ffd36a" }, { "e2f7ff", "9fdcf5" }, { "f8eaff", "d9b3ee" }, { "ffe9a0", "f0708a" } }
local function combosTab(self: any, save: any, root: Instance)
	local list = robuxList(save, "combos")
	local cw = (W - 12 * (#list - 1)) / math.max(1, #list)
	local best, bestPct = nil, 0
	for _, p in ipairs(list) do
		local _, pct = Store.saving(p, balance)
		if pct > bestPct then
			best, bestPct = p.id, pct
		end
	end
	for i, p in ipairs(list) do
		local c = card(root, (i - 1) * (cw + 12), 0, cw, H, COMBO_BACK[i] or COMBO_BACK[1], 20)
		local iw = cw - 6
		local name = t(`store.{p.id}`)
		Kit.text(c, name, 8, 14, iw - 16, 30, { size = Kit.fit(name, 22, iw - 16), bold = true })
		Kit.text(c, t(`store.{p.id}.desc`), 10, 46, iw - 20, 44, { size = 12, color = Theme.inkSoft, wrap = true })
		pile(c, if p.icon == "scroll" then "scroll_l" else p.icon, iw / 2, 156, math.min(iw - 40, 150), i + 1)
		if p.id == best then
			local text = t("store.bestDeal")
			local bw = Kit.textWidth(text, 13) + 18
			local tag, tagIn = Kit.box(c, (iw - bw) / 2, 92, bw, 26, 2, Theme.tomato)
			tag.ZIndex = 5
			Kit.text(tagIn, text, 0, 0, bw - 4, 22, { size = 13, color = Theme.white, bold = true })
		end
		local y = 236
		local function row(icon: string, text: string)
			Kit.icon(c, icon, 16, y, 26)
			Kit.text(c, text, 50, y, iw - 60, 26, { size = Kit.fit(text, 16, iw - 60), align = LEFT, bold = true })
			y += 30
		end
		for _, g in ipairs({ { "gems", "gem" }, { "gold", "coin" }, { "freeSummons", "pizza" } }) do
			if p.grant[g[1]] then
				row(g[2], `{Text.number(p.grant[g[1]])} {t(`store.grant.{g[1]}`)}`)
			end
		end
		for _, def in ipairs(ItemsData.items) do
			local n = p.grant.items and p.grant.items[def.id]
			if n then
				row(Kit.itemIcon(def), `{n} {t(`item.{def.id}`)}`)
			end
		end
		promo(c, p, 0, H - 106, iw)
		priceButton(self, c, p, (iw - 180) / 2, H - 68, 180)
	end
end

local function heroesTab(self: any, save: any, root: Instance)
	local cw = (W - 36) / 4
	for i, p in ipairs(robuxList(save, "heroes")) do
		local hero = Roster.findHero(Game.roster, p.hero.id)
		local variant, level = p.hero.variant, p.hero.level
		local tone = Theme.rarity[hero.rarity]:Lerp(hex("fff6e0"), 0.55):ToHex()
		local c = card(root, (i - 1) * (cw + 12), 0, cw, H, if variant == "cosmic" then { "efe2ff", "b48be6" } else { "fff6e0", tone })
		local iw = cw - 6
		Variant.tag(c, variant, 8, 8, 11)
		Images.loadHero(hero.id, true)
		table.insert(self.ticks, Sprite.view(Kit.frame(c, 8, 34, iw - 16, 230), hero.id, iw - 16, 230, { variant = variant }))
		Kit.text(c, hero.name, 8, 272, iw - 16, 48, { size = 17, wrap = true, bold = true })
		local tag, tw = Kit.rarityTag(c, 0, 326, hero.rarity)
		local lv = t("common.level", { n = level })
		local lw = Kit.textWidth(lv, 14)
		tag.Position = UDim2.fromOffset((iw - tw - lw - 8) / 2, 326)
		Kit.text(c, lv, (iw - tw - lw - 8) / 2 + tw + 8, 326, lw, 20, { size = 14, align = LEFT })
		local mult = string.gsub(tostring(Variants.variantDef(variant, balance).mult), "%.", ",")
		Kit.text(c, t("store.heroDesc", { class = t(`class.{hero.class}`), mult = mult }), 10, 356, iw - 20, 40, { size = 13, color = Theme.inkSoft, wrap = true })
		local info = Heroes.heroInfo({ heroes = { [hero.id] = { level = level, seals = 0, variant = variant } } }, hero, balance)
		Kit.text(c, `{t("heroes.power")} {Text.number(info.power)}`, 10, 404, iw - 20, 26, { size = 18, bold = true })
		priceButton(self, c, p, (iw - 180) / 2, H - 68, 180)
	end
end

-- Gemas, ouro e acelerar: pacotes em Robux seguidos dos pagos com gemas
local function packsTab(self: any, save: any, root: Instance, tab: string)
	local list = robuxList(save, tab)
	local paid = #list
	for _, p in ipairs(Store.gemOffers(save, balance, tab)) do
		table.insert(list, p)
	end
	local cols = if tab == "gems" then 5 elseif tab == "gold" then 4 else 2
	local rows = math.ceil(#list / cols)
	local cw, ch = (W - (cols - 1) * 12) / cols, (H - (math.max(rows, 1) - 1) * 14) / math.max(rows, 1)
	for i, p in ipairs(list) do
		local robux = i <= paid
		local special = p.pass or p.turboMinutes
		local colors = if special then { "fff0d0", "ff9d5c" } else { "fff6e0", if robux and TIER[i] then TIER[i] else "fff6e0" }
		local x, y = (i - 1) % cols * (cw + 12), (i - 1) // cols * (ch + 14)
		local c = card(root, x, y, cw, ch, colors)
		local iw = cw - 6
		local size = if tab == "gems" then 66 + i * 16 elseif robux then 60 + i * 6 else 68
		local iconH = ch - (if robux then 198 else 170)
		size = math.min(size, iconH)
		local icon = if p.icon == "scroll" then "scroll_l" else p.icon
		if robux and not special then
			pile(c, icon, iw / 2, 26 + iconH / 2, math.min(iw - 24, iconH * 1.15), i)
		else
			Kit.icon(c, icon, (iw - size) / 2, 16 + (iconH - size) / 2, size)
		end
		local title = if not robux or p.pass then t(`store.{p.id}`) else Text.number(p.grant[tab] * (if p.double then 2 else 1))
		Kit.text(c, title, 6, ch - (if robux then 174 else 146), iw - 12, 30, { size = Kit.fit(title, if robux and not p.pass then 26 else 18, iw - 12), bold = true })
		local note
		if p.pass then
			note = t(`store.{p.id}.desc`)
		elseif p.turboMinutes then
			note = t("store.turbo.desc", { n = p.turboMinutes })
		elseif not robux then
			note = t("store.forGems")
		else
			note = if p.double then t("store.afterDouble", { n = Text.number(p.grant.gems) }) else t(`store.grant.{tab}`)
		end
		local label = Kit.text(c, note, 8, ch - (if robux then 142 else 114), iw - 16, 40, { size = 12, color = Theme.inkSoft, wrap = true })
		if p.turboMinutes then
			table.insert(self.ticks, function()
				local left = Store.turboLeft(self:save(), Clock.now())
				label.Text = if left > 0 then t("store.turboOn", { time = Clock.short(left) }) else note
			end)
		end
		if p.double then
			local text = t("store.double")
			local w = math.min(iw - 8, Kit.textWidth(text, 12) + 14)
			local _, tag = Kit.box(c, (iw - w) / 2, 8, w, 24, 2, Theme.tomato)
			Kit.text(tag, text, 0, 0, w - 4, 19, { size = Kit.fit(text, 12, w - 8), color = Theme.white })
		end
		if robux then
			promo(c, p, 0, ch - 102, iw)
			priceButton(self, c, p, (iw - 170) / 2, ch - 68, 170)
		else
			Kit.button(c, Text.number(p.gems), (iw - 170) / 2, ch - 68, 170, 46, if p.ok then "primary" else "clay", function()
				local r = self:ask("buyGems", p.id)
				if r.ok then
					Sfx.play("buy")
					Kit.toast(t("store.thanks", { name = t(`store.{p.id}`) }), true)
				elseif r.missing then
					Kit.toast(t("need.gems", { n = Text.number(r.missing) }))
					if not save.paidRandomBlocked then
						self.tab = "gems"
						self:refresh()
					end
				end
			end, "gem")
		end
	end
end

-- tab = aba inicial
function StoreScreen.open(ctx: any, tab: string?): any
	local tabs = { "vip", "offers", "combos", "heroes", "skins", "gems", "gold", "boost" }
	if ctx.save().paidRandomBlocked then -- estas abas ficariam vazias
		table.remove(tabs, table.find(tabs, "gems"))
		table.remove(tabs, table.find(tabs, "combos"))
	end
	return Economy.screen(ctx, {
		title = t("store.title"),
		icon = "basket",
		tab = if tab and table.find(tabs, tab) then tab else "vip",
		tabs = tabs,
		prefix = "store.tab",
		tabWidth = 78,
		money = { "gold", "gems" },
		key = function(self, save)
			local key = `{save.paidRandomBlocked}|{Store.cardReady(save, Clock.today())}|{Store.ensureStore(save).card.daysLeft}`
			for _, p in ipairs(Store.robuxOffers(save, self.tab)) do
				key ..= `|{p.owned},{p.double}`
			end
			if self.tab == "skins" then
				key ..= `|{Clock.today()}`
				for _, def in ipairs(Skins.LIST) do
					local own = save.heroes[def.hero]
					key ..= `|{own ~= nil},{own and own.skin},{Skins.owned(save)[def.id]}`
				end
			end
			for _, p in ipairs(Store.gemOffers(save, balance, self.tab)) do
				key ..= `|{p.ok}`
			end
			return key
		end,
		build = function(self, save, body)
			local root = Kit.panel(body, 14, ScreenFrame.TOP, 1252, 620)
			if self.tab == "vip" then
				vipTab(self, save, root)
			elseif self.tab == "skins" then
				skinsTab(self, save, root)
			elseif self.tab == "offers" then
				offersTab(self, save, root)
			elseif self.tab == "combos" then
				combosTab(self, save, root)
			elseif self.tab == "heroes" then
				heroesTab(self, save, root)
			else
				packsTab(self, save, root, self.tab)
			end
			table.insert(self.ticks, function(time: number)
				if self.confirmTick then
					self.confirmTick(time)
				end
			end)
			local noteKey = if self.tab == "skins" then "skin.note" elseif Game.studio then "store.noteTest" else "store.noteRobux"
			Kit.text(root, t(noteKey), 0, H + 10, W, 20, { size = 12, color = Theme.inkSoft })
		end,
	})
end

return StoreScreen
