--!nonstrict
-- Chefe da hora: janela com horário e prêmios, placar durante a luta e resultado.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local BossFight = require(Shared.Core.BossFight)
local Roster = require(Shared.Core.Roster)
local Weapons = require(Shared.Core.Weapons)
local Text = require(Shared.Text)
local Clock = require("./Clock")
local Images = require("./Images")
local Kit = require("./Kit")
local Sfx = require("./Sfx")
local Sprite = require("./Sprite")
local Theme = require("./Theme")
local Variant = require("./Variant")
local WeaponView = require("./WeaponView")

local t = Text.t
local hex = Theme.hex
local LEFT, RIGHT = Enum.TextXAlignment.Left, Enum.TextXAlignment.Right
local DATA = BossFight.DATA

local EventScreen = {}
EventScreen.__index = EventScreen

-- ctx = { root, side = onde fica o placar, ask, busy = () → está numa fase da História? }
function EventScreen.new(ctx: any): any
	local self: any = setmetatable({}, EventScreen)
	self.ctx = ctx
	self.status = nil
	self.at = 0 -- quando a situação chegou
	self.time = 0
	self.told = false
	self.board = Kit.frame(ctx.side, 0, 4, 236, 172)
	self.board.Visible = false
	self.fighting = false
	return self
end

-- Segundos até abrir ou fechar, agora
function EventScreen:left(): number
	local s = self.status
	return if s then math.max(0, s.left - (os.clock() - self.at)) else 0
end

-- Situação nova vinda do servidor
function EventScreen:update(status: any)
	local before = self.status
	self.status = status
	self.at = os.clock()
	if status.open and not (before and before.open) and not status.done and not status.joined then
		Sfx.play("boss")
		Kit.toast(t("event.started"), true)
	end
	if not status.open then
		self.told = self:left() <= DATA.warn
	end
	if self.window and not self.window.result and before and (before.open ~= status.open or before.done ~= status.done) then
		self:openWindow() -- refaz com o botão certo
	end
	self:drawBoard()
end

function EventScreen:tick(dt: number)
	self.time += dt
	local s = self.status
	if s and not s.open and not self.told and self:left() <= DATA.warn then
		self.told = true
		Kit.toast(t("event.soon", { n = math.ceil(DATA.warn / 60) }))
	end
	for _, f in ipairs(self.window and self.window.ticks or {}) do
		f(self.time)
	end
end

------------------------------------------------------------ janela

local function bossStage(parent: Instance, id: string, w: number, h: number): (number) -> ()
	local _, box = Kit.box(parent, 0, 0, w, h, 3, Theme.white)
	box.ClipsDescendants = true
	Variant.gradient(box, { "4a1a5e", "180a26" }, 90)
	Images.loadHero(id)
	return Sprite.view(box, id, w - 6, h - 6, { pad = 8, tint = Theme.corrupt })
end

function EventScreen:closeWindow()
	local w = self.window
	if w then
		self.window = nil
		w.close()
	end
end

function EventScreen:openWindow()
	self:closeWindow()
	local s = self.status
	if not s then
		return
	end
	local hero = Roster.findHero(Game.roster, s.boss)
	local W, H = 660, 384
	local window: any
	local body, close = Kit.modal(self.ctx.root, t("event.name"), W, H, function()
		if self.window == window then
			self.window = nil
		end
	end)
	window = { close = close, ticks = {} }
	self.window = window
	table.insert(window.ticks, bossStage(body, hero.id, 240, 270))
	Kit.text(body, hero.name, 0, 276, 240, 40, { size = 15, wrap = true, bold = true })

	local x, w = 258, W - 258
	Kit.text(body, t("event.about"), x, 0, w, 70, { size = 13, align = LEFT, wrap = true })
	local _, box = Kit.box(body, x, 78, w, 192, 2, hex("fff6e0"))
	Kit.text(box, t("event.prizes"), 10, 6, w - 24, 20, { size = 14, color = hex("7c3219"), align = LEFT, bold = true })
	local special: any = nil
	for _, def in ipairs(Weapons.DATA.list) do
		special = if def.boss then def else special
	end
	local function row(y: number, text: string, icon: (Instance) -> ())
		icon(box)
		Kit.text(box, text, 48, y, w - 64, 36, { size = 13, align = LEFT, wrap = true })
	end
	row(30, t("event.prizeWin", { gems = DATA.win.gems, n = DATA.win.freeSummons or 0 }), function(at)
		Kit.icon(at, "gem", 10, 32, 30)
	end)
	row(70, t("event.prizeWeapon"), function(at)
		WeaponView.icon(at, "baguete", 10, 72, 30)
	end)
	row(110, t("event.prizeExclusive", { pct = DATA.win.exclusive * 100, name = WeaponView.name(special.id), n = DATA.win.pity }), function(at)
		WeaponView.icon(at, special.id, 10, 112, 30)
	end)
	Kit.text(box, t("event.prizeLose", { gems = DATA.lose.gems, n = DATA.lose.freeSummons or 0 }), 10, 156, w - 24, 30, { size = 11, color = Theme.inkSoft, align = LEFT, wrap = true })

	local timer = Kit.text(body, "", x, 278, w, 30, { size = 20, bold = true })
	local people = Kit.text(body, "", x, 308, w, 18, { size = 12, color = Theme.inkSoft })
	table.insert(window.ticks, function()
		local now = self.status
		timer.Text = t(if now.open then "event.left" else "event.in", { time = Clock.short(self:left() * 1000) })
		people.Text = if now.open then t("event.players", { n = now.players }) else ""
	end)
	local can = s.open and not s.done
	Kit.button(body, t(if s.done then "event.done" else "event.fight"), x, 334, w, 48, if can then "danger" else "off", function()
		if can then
			self:join()
		end
	end)
end

function EventScreen:join()
	if self.ctx.busy() then
		Kit.toast(t("event.busy"))
		return
	elseif self:left() < DATA.minLeft then
		Kit.toast(t("event.late"))
		return
	end
	local r = self.ctx.ask("joinEvent")
	if r.ok then
		self:closeWindow()
	elseif r.reason then
		Kit.toast(t(if r.reason == "done" then "event.done" else "event.closed"))
	end
end

------------------------------------------------------------ placar

-- A tela está mostrando a luta do chefe?
function EventScreen:setFighting(on: boolean)
	self.fighting = on
	self:drawBoard()
end

function EventScreen:drawBoard()
	local s = self.status
	local show = self.fighting and s ~= nil and s.open
	self.board.Visible = show
	if not show then
		return
	end
	self.board:ClearAllChildren()
	local rows = #s.top
	local _, box = Kit.box(self.board, 0, 0, 236, 56 + rows * 20, 3, hex("2b1512"), 0.15)
	Kit.text(box, t("event.board"), 8, 3, 100, 20, { size = 13, color = Theme.gold, align = LEFT, bold = true })
	Kit.text(box, t("event.players", { n = s.players }), 110, 3, 112, 20, { size = 11, color = Theme.white, align = RIGHT })
	for i, p in ipairs(s.top) do
		local y = 4 + i * 20
		local name = Kit.text(box, `{i}. {p.name}`, 8, y, 140, 18, { size = 12, color = if p.vip then Theme.gold else Theme.white, align = LEFT })
		name.TextTruncate = Enum.TextTruncate.AtEnd
		Kit.text(box, Text.number(p.damage), 140, y, 82, 18, { size = 12, color = Theme.white, align = RIGHT })
	end
	Kit.frame(box, 6, 26 + rows * 20, 218, 1, Theme.white, 0.6)
	Kit.text(box, t("event.you"), 8, 29 + rows * 20, 100, 18, { size = 12, color = Theme.gold, align = LEFT })
	Kit.text(box, Text.number(s.mine), 110, 29 + rows * 20, 112, 18, { size = 12, color = Theme.gold, align = RIGHT })
end

------------------------------------------------------------ resultado

function EventScreen:result(r: any)
	self:closeWindow()
	local W, H = 560, if r.tooLittle then 250 else 364
	local window: any
	local body, close = Kit.modal(self.ctx.root, t(if r.won then "event.won" else "event.lost"), W, H, function()
		if self.window == window then
			self.window = nil
		end
	end)
	window = { close = close, ticks = {}, result = true }
	self.window = window
	Sfx.play(if r.won then "win" else "lose")
	table.insert(window.ticks, bossStage(body, r.boss, 190, 190))
	local x, w = 208, W - 208
	Kit.text(body, t("event.damage", { n = Text.number(r.damage), place = r.place, of = r.of }), x, 0, w, 36, { size = 13, align = LEFT, wrap = true })
	if r.tooLittle then
		Kit.text(body, t("event.tooLittle"), x, 50, w, 80, { size = 14, color = Theme.inkSoft, align = LEFT, wrap = true })
	else
		Kit.icon(body, "gem", x, 44, 32)
		Kit.text(body, `+{Text.number(r.gems)}`, x + 40, 44, 110, 32, { size = 20, align = LEFT, bold = true })
		Kit.icon(body, "coin", x + 160, 44, 32)
		Kit.text(body, `+{Text.number(r.gold)}`, x + 200, 44, w - 200, 32, { size = 20, align = LEFT, bold = true })
		if (r.freeSummons or 0) > 0 then -- invocações grátis e pergaminhos, embaixo das moedas
			Kit.icon(body, "pizza", x, 80, 28)
			local extra = t("event.gotFree", { n = r.freeSummons })
			for id, n in pairs(r.items or {}) do
				extra ..= ` · {n}× {t(`itemShort.{id}`)}`
			end
			Kit.text(body, extra, x + 34, 80, w - 34, 28, { size = 15, align = LEFT, bold = true })
		end
		local got = r.weapon
		if got then
			local def = Weapons.def(got.kind)
			local _, edge = Kit.box(body, x, 114, w, 170, 3, Theme.rarity[def.rarity])
			if def.rarity == "Mitico" then
				Kit.rainbow(edge)
			end
			local art = Kit.frame(edge, 3, 3, w - 12, 158, Theme.white)
			Variant.gradient(art, { "fff6dd", "e6cfa3" }, 90)
			WeaponView.icon(art, got.kind, 10, 24, 110)
			local tw = w - 148
			Kit.text(art, if r.exclusive then t("event.exclusive") else t(`rarity.{def.rarity}`), 130, 8, tw, 20, {
				size = 13,
				color = if r.exclusive then Theme.tomatoDark else Theme.inkSoft,
				align = LEFT,
				bold = true,
			})
			Kit.text(art, WeaponView.name(got.kind), 130, 28, tw, 40, { size = 15, align = LEFT, wrap = true, bold = true })
			Kit.text(art, t("weapon.grade", { n = got.grade }), 130, 70, tw, 18, { size = 14, align = LEFT })
			for i, line in ipairs(WeaponView.bonusLines(got)) do
				Kit.text(art, line, 130, 74 + i * 18, tw, 18, { size = 12, color = Theme.basilDark, align = LEFT })
			end
		end
	end
	Kit.button(body, t("event.ok"), (W - 180) / 2, H - 48, 180, 46, "primary", close)
end

return EventScreen
