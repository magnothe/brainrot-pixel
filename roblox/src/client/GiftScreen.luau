--!nonstrict
-- Prêmio diário: cartão fidelidade da pizzaria. Cada dia pego ganha um carimbo; o 7º é o prêmio grande.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local DailyGift = require(Shared.Core.DailyGift)
local Items = require(Shared.Core.Items)
local Text = require(Shared.Text)
local Clock = require("./Clock")
local Images = require("./Images")
local Kit = require("./Kit")
local Sfx = require("./Sfx")
local Theme = require("./Theme")

local t = Text.t
local hex = Theme.hex
local LEFT = Enum.TextXAlignment.Left
local W, H = 1010, 478
local CARD_W, CARD_H, GAP, TOP = 218, 172, 12, 38
local BIG_X = (CARD_W + GAP) * 3
local SLAM = TweenInfo.new(0.2, Enum.EasingStyle.Quad, Enum.EasingDirection.In)

local GiftScreen = {}

-- O que o prêmio é, na ordem de mostrar: { ícone, texto }
local function parts(reward: any): { { string } }
	local out = {}
	if reward.freeSummons then
		table.insert(out, { "pizza", t(if reward.freeSummons == 1 then "gift.spin" else "gift.spins", { n = reward.freeSummons }) })
	end
	if reward.gems then
		table.insert(out, { "gem", t("gift.gems", { n = Text.number(reward.gems) }) })
	end
	if reward.gold then
		table.insert(out, { "coin", t("gift.gold", { n = Text.number(reward.gold) }) })
	end
	for _, def in ipairs(Items.ITEMS) do
		local n = (reward.items or {})[def.id]
		if n then
			table.insert(out, { Kit.itemIcon(def), `{n}× {t(`item.{def.id}`)}` })
		end
	end
	return out
end

local function rewardText(reward: any): string
	local names = {}
	for i, p in ipairs(parts(reward)) do
		names[i] = p[2]
	end
	return table.concat(names, " + ")
end

local function image(parent: Instance, name: string, cx: number, cy: number, size: number, clear: number): ImageLabel
	return Kit.make("ImageLabel", {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromOffset(cx, cy),
		Size = UDim2.fromOffset(size, size),
		BackgroundTransparency = 1,
		Image = Images.get(name),
		ImageTransparency = clear,
		Parent = parent,
	})
end

-- Círculo em degraus de pixel: uma faixa por linha
local function disc(parent: Instance, cx: number, cy: number, r: number, px: number, color: Color3, clear: number?)
	for y = -r, r - px, px do
		local mid = y + px / 2
		local half = math.floor(math.sqrt(r * r - mid * mid) / px + 0.5) * px
		Kit.frame(parent, cx - half, cy + y, half * 2, px, color, clear)
	end
end

-- Carimbo de pizza por cima do prêmio já pego. slam = acabou de ser pego: cai com força.
local function stamp(parent: Instance, cx: number, cy: number, size: number, slam: boolean)
	local r = size // 2
	local mark = Kit.make("Frame", {
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromOffset(cx, cy),
		Size = UDim2.fromOffset(size, size),
		BackgroundTransparency = 1,
		Rotation = -9,
		ZIndex = 8,
		Parent = parent,
	})
	disc(mark, r, r, r, 4, Theme.tomatoDark)
	disc(mark, r, r, r - 4, 4, hex("fff6e0"))
	disc(mark, r, r, r - 10, 4, Theme.tomato)
	local s = math.floor(size * 0.62)
	Kit.icon(mark, "pizza", r - s // 2, r - s // 2, s).ZIndex = 2
	if slam then
		local scale = Kit.make("UIScale", { Scale = 2.4, Parent = mark })
		TweenService:Create(scale, SLAM, { Scale = 1 }):Play()
	end
end

-- Linha picotada, como a de um cupom
local function perforation(parent: Instance, x: number, y: number, w: number, color: Color3)
	for i = 0, w // 12 - 1 do
		Kit.frame(parent, x + i * 12 + 3, y, 6, 3, color)
	end
end

-- Um dos 6 dias menores. look: "done", "today" ou "next"
local function card(self: any, parent: Instance, n: number, look: string, slam: boolean)
	local x, y = (n - 1) % 3 * (CARD_W + GAP), TOP + (n - 1) // 3 * (CARD_H + GAP)
	local today, done = look == "today", look == "done"
	if today then
		Kit.box(parent, x - 5, y - 5, CARD_W + 10, CARD_H + 10, 3, Theme.gold)
	end
	local outer, paper = Kit.box(parent, x, y, CARD_W, CARD_H, 3, if done then Theme.creamDark else hex("fff6e0"))
	local iw = CARD_W - 6
	local head = Kit.frame(paper, 0, 0, iw, 34, Theme.white)
	local c = Theme.slab[if today then "primary" elseif done then "off" else "night"]
	Kit.shade(head, c[1], c[2])
	Kit.frame(head, 0, 0, iw, 3, Theme.white, if done then 0.8 else 0.6)
	Kit.text(head, if today then t("gift.today") else t("gift.day", { n = n }), 10, 2, iw - 20, 30, { size = 17, color = Theme.white, outline = 2, pixel = true })
	perforation(paper, 4, 40, iw - 8, Theme.creamDeep)

	local part = parts(DailyGift.LIST[n])[1]
	if not done then
		image(paper, "ui_glow", iw / 2, 88, 128, if today then 0.15 else 0.6)
	end
	local art = Kit.icon(paper, part[1], iw / 2 - 37, 50, 74)
	Kit.text(paper, part[2], 6, 132, iw - 12, 28, { size = 15, color = if done then Theme.inkSoft else Theme.ink, pixel = false })
	if done then
		art.ImageTransparency = 0.55
		stamp(paper, iw / 2, 86, 92, slam)
	elseif today then
		Kit.click(outer, self.claim)
		table.insert(self.ticks, function(time: number)
			art.Position = UDim2.fromOffset(iw / 2 - 37, 50 - math.floor(math.abs(math.sin(time * 4)) * 4 + 0.5) * 2)
		end)
	end
end

-- O 7º dia: o forno aberto, com as pizzas saindo
local function grand(self: any, parent: Instance, look: string, slam: boolean)
	local w, h = W - BIG_X, CARD_H * 2 + GAP
	local today, done = look == "today", look == "done"
	local outer, edge = Kit.box(parent, BIG_X, TOP, w, h, 3, Theme.gold)
	if today then
		Kit.rainbow(edge)
	end
	local iw, ih = w - 18, h - 18
	local oven = Kit.frame(edge, 6, 6, iw, ih, Theme.white)
	oven.ClipsDescendants = true
	Kit.shade(oven, hex("5a1226"), hex("e8602a"))
	local rays = image(oven, "ui_rays", iw / 2, 160, 460, if done then 0.85 else 0.55)
	image(oven, "ui_glow", iw / 2, 160, 300, if done then 0.7 else 0.1)
	local big = Kit.icon(oven, "pizza", iw / 2 - 66, 86, 132)
	big.ZIndex = 3
	local sides = {}
	for i = 0, 1 do
		local side = Kit.icon(oven, "pizza", if i == 0 then 18 else iw - 106, 120, 88)
		side.Rotation = if i == 0 then -14 else 14
		side.ZIndex = 2
		sides[i + 1] = side
	end
	for i, at in ipairs({ { 0.5, 208, 54 }, { 0.29, 204, 42 }, { 0.71, 204, 42 } }) do
		Kit.icon(oven, "gem", iw * at[1] - at[3] / 2, at[2], at[3]).ZIndex = if i == 1 then 5 else 4
	end
	local floor = Kit.frame(oven, 0, ih - 78, iw, 78, Theme.nightDark, 0.1)
	floor.ZIndex = 6
	Kit.frame(floor, 0, 0, iw, 3, Theme.rail)
	local list = parts(DailyGift.LIST[DailyGift.DAYS])
	for i, p in ipairs(list) do
		Kit.text(floor, if i > 1 then `+ {p[2]}` else p[2], 8, if i == 1 then 8 else 42, iw - 16, if i == 1 then 34 else 28, {
			size = if i == 1 then 22 else 16,
			color = if i == 1 then Theme.gold else Theme.white,
			outline = 2,
			pixel = false,
		})
	end
	local title = if today then t("gift.today") else t("gift.day", { n = DailyGift.DAYS })
	Kit.ribbon(oven, title, 34, 10, iw - 68, 52, 24).TextSize = 24
	if done then
		stamp(oven, iw / 2, 162, 164, slam)
		return
	end
	table.insert(self.ticks, function(time: number)
		rays.Rotation = time * 14 % 360
		if today then
			big.Rotation = math.sin(time * 5) * 5
		end
	end)
	if today then
		Kit.click(outer, self.claim)
	end
end

-- ctx = { root, visual, save, ask, onClose }
function GiftScreen.open(ctx: any): any
	local self: any = { ticks = {}, time = 0 }
	local body, close = Kit.modal(ctx.root, t("gift.title"), W, H, ctx.onClose)

	function self.claim()
		if self.busy or not DailyGift.state(ctx.save(), Clock.today()).ready then
			return
		end
		self.busy = true
		local r = ctx.ask("claimGift")
		self.busy = false
		if r.ok then
			Sfx.play(if r.day == DailyGift.DAYS then "win" else "claim")
			Kit.toast(t("gift.got", { what = rewardText(DailyGift.LIST[r.day]) }), true)
		end
	end

	function self:refresh()
		local s = DailyGift.state(ctx.save(), Clock.today())
		local key = `{s.ready}|{s.stamps}`
		if key == self.key then
			return
		end
		local slam = self.key ~= nil and not s.ready and ctx.visual.motion -- carimbou com a tela aberta
		self.key = key
		self.ticks = {}
		self.wait = nil
		if self.zone then
			self.zone:Destroy()
		end
		local zone = Kit.frame(body, 0, 0, W, H)
		self.zone = zone
		Kit.text(zone, t("gift.intro"), 0, 0, W, 28, { size = 16, pixel = false })
		for n = 1, DailyGift.DAYS do
			local look = if n <= s.stamps then "done" elseif n == s.next then "today" else "next"
			local last = slam and n == s.stamps
			if n == DailyGift.DAYS then
				grand(self, zone, look, last)
			else
				card(self, zone, n, look, last)
			end
		end
		local y = TOP + CARD_H * 2 + GAP + 14
		Kit.text(zone, t("gift.rule"), 0, y, 660, 56, { size = 14, color = Theme.inkSoft, align = LEFT, pixel = false })
		if s.ready then
			Kit.button(zone, t("gift.claim"), BIG_X, y, W - BIG_X, 60, "primary", self.claim)
		else
			Kit.button(zone, t("gift.tomorrow"), BIG_X, y, W - BIG_X, 38, "off", function() end)
			self.wait = Kit.text(zone, Clock.resetIn(), BIG_X, y + 40, W - BIG_X, 22, { size = 12, color = Theme.inkSoft, pixel = false })
		end
	end

	function self:tick(dt: number)
		self.time += dt
		if self.wait then
			self.wait.Text = Clock.resetIn()
			if DailyGift.state(ctx.save(), Clock.today()).ready then -- virou o dia com a tela aberta
				self:refresh()
				return
			end
		end
		if ctx.visual.motion then
			for _, f in ipairs(self.ticks) do
				f(self.time)
			end
		end
	end

	function self:close()
		close()
	end

	self:refresh()
	return self
end

return GiftScreen
