--!nonstrict
-- Tela principal em volta da batalha: conta, rádio, placa da onda, moedas, menu, time, baú e caixa de pizza.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Roster = require(Shared.Core.Roster)
local Save = require(Shared.Core.Save)
local Store = require(Shared.Core.Store)
local Story = require(Shared.Core.Story)
local Wallet = require(Shared.Core.Wallet)
local Text = require(Shared.Text)
local HeroCard = require("./HeroCard")
local Kit = require("./Kit")
local Stage = require("./Stage")
local Theme = require("./Theme")

local t = Text.t
local LEFT = Enum.TextXAlignment.Left

local Hud = {}
Hud.__index = Hud

export type Callbacks = {
	pause: () -> (),
	speed: () -> (),
	auto: () -> (),
	ult: (number) -> (),
	collectIdle: () -> (),
	summon: () -> (),
	heroes: () -> (),
}

-- Faixa escura com filete de madeira (conta e moedas)
local function chip(parent: Instance, x: number, y: number, w: number, h: number): (Frame, Frame)
	local outer, inner = Kit.box(parent, x, y, w, h, 3, Theme.wood)
	Kit.frame(inner, 2, 2, w - 10, h - 10, Theme.hex("1e0e08"))
	return outer, inner
end

local function radioKey(parent: Instance, text: string, x: number, w: number, onClick: () -> ()): any
	local outer, inner = Kit.box(parent, x, 8, w, 34, 2, Theme.cream)
	local base = Kit.frame(inner, 0, 26, w - 4, 4, Theme.creamDeep)
	local label = Kit.text(inner, text, 0, 0, w - 4, 27, { size = 14 })
	Kit.click(outer, onClick)
	return {
		label = label,
		set = function(on: boolean)
			inner.BackgroundColor3 = if on then Theme.hex("ffd36a") else Theme.cream
			base.BackgroundColor3 = if on then Theme.hex("d9a536") else Theme.creamDeep
		end,
	}
end

-- Balão com seta: aponta para baixo (em ax) ou para a direita (a partir de ax)
local function arrow(parent: Instance, text: string, x: number, y: number, w: number, ax: number, right: boolean): Frame
	local group = Kit.frame(parent, 0, 0, 1280, 720)
	group.ZIndex = 40
	local h = Kit.lines(text, 13, w - 24) * 16 + 18
	Kit.frame(group, x, y + 4, w, h, Theme.ink, 0.6)
	local _, inner = Kit.box(group, x, y, w, h, 3, Theme.hex("fff6e0"))
	Kit.text(inner, text, 8, 0, w - 22, h - 6, { size = 13, wrap = true })
	for i = 0, 10 do -- triângulo em degraus
		local s = 3 * (11 - i)
		if right then
			Kit.frame(group, ax + i * 2, y + (h - s) / 2, 2, s, Theme.gold)
		else
			Kit.frame(group, ax - s / 2, y + h + 3 + i * 2, s, 2, Theme.gold)
		end
	end
	group.Visible = false
	return group
end

function Hud.new(root: Frame, visual: { [string]: boolean }, on: Callbacks): any
	local self: any = setmetatable({}, Hud)
	self.root = root
	self.on = on
	self.visual = visual
	local layer = Kit.frame(root, 0, 0, 1280, 720)
	layer.ZIndex = 10
	self.layer = layer

	local function soon(name: string, v2: boolean?): () -> ()
		return function()
			Kit.toast(t(if v2 then "menu.soonV2" else "menu.soonStage", { name = name }))
		end
	end

	-- nível da conta
	local account = Kit.frame(layer, 16, 12, 216, 34)
	local _, accountIn = chip(account, 0, 0, 216, 34)
	self.accountLv = Kit.text(accountIn, "", 8, 2, 66, 24, { size = 15, color = Theme.gold, align = LEFT })
	Kit.frame(accountIn, 78, 7, 122, 14, Theme.ink)
	Kit.frame(accountIn, 80, 9, 118, 10, Theme.hex("3b2418"))
	self.accountXp = Kit.frame(accountIn, 80, 9, 0, 10, Theme.aqua)
	Kit.text(accountIn, "XP", 170, 7, 26, 14, { size = 9, color = Theme.white, align = Enum.TextXAlignment.Right })
	local function placeAccount()
		-- os botões do Roblox ficam no canto de cima: a conta anda para o lado deles
		account.Position = UDim2.fromOffset(math.max(16, Stage.topbarRight() + 8), 12)
	end
	placeAccount()
	Stage.changed.Event:Connect(placeAccount)

	-- rádio de controles
	local radio, radioIn = Kit.box(layer, 16, 62, 206, 56, 3, Theme.hex("be8848"))
	Kit.frame(radioIn, 0, 0, 200, 3, Theme.hex("ffe6b4"), 0.6)
	Kit.frame(radioIn, 0, 46, 200, 4, Theme.hex("3c1e0a"), 0.6)
	self.pauseKey = radioKey(radio, "II", 11, 40, on.pause)
	self.speedKey = radioKey(radio, "1×", 57, 46, on.speed)
	self.speedLock = Kit.icon(radio, "lock", 88, 11, 11)
	self.speedLock.ZIndex = 3
	self.autoKey = radioKey(radio, t("battle.auto"), 109, 58, on.auto)
	local dial = Kit.frame(radio, 174, 14, 22, 22, Theme.ink)
	Kit.frame(dial, 3, 3, 16, 16, Theme.hex("3b2418"))
	Kit.frame(dial, 3, 3, 16, 4, Theme.hex("6b4a32"))
	Kit.frame(dial, 3, 3, 4, 16, Theme.hex("6b4a32"))

	-- placa de madeira pendurada
	local sign = Kit.frame(layer, 500, 0, 280, 90)
	for _, x in ipairs({ 28, 248 }) do
		Kit.frame(sign, x, 0, 4, 24, Theme.hex("74522f"))
	end
	Kit.frame(sign, 0, 26, 280, 68, Theme.ink, 0.45)
	local _, board = Kit.box(sign, 0, 22, 280, 68, 3, Theme.hex("a96e3b"))
	for y = 14, 62, 16 do
		Kit.frame(board, 0, y, 274, 2, Theme.hex("3c1e0a"), 0.65)
	end
	Kit.frame(board, 0, 0, 274, 3, Theme.hex("ffdca0"), 0.65)
	self.signWave = Kit.text(board, "", 0, 4, 274, 34, { size = 28, color = Theme.white, outline = 2, bold = true })
	self.signSub = Kit.text(board, "", 0, 38, 274, 18, { size = 12, color = Theme.hex("ffe8c0"), outline = 1 })
	self.sign = sign

	-- moedas e configurações
	local function money(x: number, icon: string): TextLabel
		local outer, inner = chip(layer, x, 12, 150, 36)
		Kit.icon(inner, icon, 5, 3, 24)
		Kit.button(outer, "+", 116, 5, 28, 26, "primary", soon(t("menu.shop")))
		return Kit.text(inner, "", 33, 2, 78, 26, { size = 14, color = Theme.white, align = LEFT })
	end
	self.gold = money(956, "coin")
	self.gems = money(1114, "gem")
	Kit.button(layer, "", 1216, 56, 48, 44, "neutral", soon(t("settings.title")), "gear")

	-- menu lateral
	Kit.text(layer, t("menu.title"), 1142, 108, 124, 16, { size = 12, color = Theme.white, outline = 2 })
	self.menuLocks = {}
	local items = { { "heroes", "heroes" }, { "bag", "chest" }, { "play", "play" }, { "shop", "shop" }, { "missions", "mission" } }
	for i, it in ipairs(items) do
		local name = t(`menu.{it[1]}`)
		local b, inner = Kit.box(layer, 1142, 130 + (i - 1) * 58, 124, 50, 3, Theme.cream)
		Kit.frame(inner, 0, 39, 118, 5, Theme.creamDeep)
		Kit.frame(inner, 0, 0, 4, 44, Theme.terracotta)
		Kit.icon(inner, it[2], 9, 7, 28)
		Kit.text(inner, name, 42, 0, 76, 40, { size = 13, align = LEFT })
		local lock = Kit.icon(inner, "lock", 100, 3, 14)
		lock.Visible = false
		self.menuLocks[it[1]] = lock
		Kit.click(b, if it[1] == "heroes" then on.heroes else soon(name))
	end
	for i, it in ipairs({ { "pets", "paw" }, { "guild", "flag" }, { "pvp", "swords" } }) do
		local b, inner = Kit.box(layer, 1142 + (i - 1) * 43, 424, 38, 36, 3, Theme.hex("a79d8c"))
		Kit.icon(inner, it[2], 6, 4, 20).ImageColor3 = Theme.hex("9a9a9a")
		Kit.icon(inner, "lock", 20, 0, 11)
		Kit.click(b, soon(t(`menu.{it[1]}`), true))
	end

	-- caixa de pizza (Invocar)
	local box = Kit.frame(layer, 1114, 578, 150, 128)
	Kit.frame(box, 0, 13, 150, 120, Theme.ink, 0.4)
	local _, lid = Kit.box(box, 0, 8, 150, 90, 3, Theme.hex("d9a35f"))
	Kit.frame(lid, 0, 0, 144, 4, Theme.hex("ffebbe"), 0.5)
	Kit.frame(lid, 0, 78, 144, 6, Theme.hex("a8713a"))
	local plate = Kit.frame(box, 44, 18, 62, 62, Theme.ink)
	Kit.make("UICorner", { CornerRadius = UDim.new(0.5, 0), Parent = plate })
	local red = Kit.frame(plate, 3, 3, 56, 56, Theme.tomato)
	Kit.make("UICorner", { CornerRadius = UDim.new(0.5, 0), Parent = red })
	Kit.icon(box, "pizza", 55, 28, 40)
	local ribbon = Kit.frame(box, -4, 94, 158, 34, Theme.ink)
	for i = 1, 3 do
		Kit.frame(ribbon, 3 + (i - 1) * 51, 3, if i == 3 then 50 else 51, 28, Theme.flag[i])
	end
	Kit.text(ribbon, t("btn.summon"), 0, 0, 158, 33, { size = 20, color = Theme.white, outline = 2 })
	local badge, badgeIn = Kit.box(box, 76, -6, 82, 24, 3, Theme.gold)
	self.freeText = Kit.text(badgeIn, "", 0, 0, 76, 18, { size = 11 })
	self.freeBadge = badge
	self.pizzaBox = box
	Kit.click(box, on.summon)

	-- baú do descanso
	local chest = Kit.frame(layer, 16, 490, 60, 62)
	Kit.icon(chest, "chest", 8, 0, 44)
	Kit.text(chest, t("idle.short"), 0, 44, 60, 18, { size = 14, color = Theme.gold, outline = 2 })
	chest.Visible = false
	Kit.click(chest, function()
		self:openIdle()
	end)
	self.chest = chest

	-- setas do tutorial
	self.arrows = {
		summon = arrow(layer, t("tutorial.summon"), 980, 474, 250, 1190, false),
		team = arrow(layer, t("tutorial.team"), 876, 126, 224, 1104, true),
	}

	self.hint = Kit.text(layer, t("battle.manualHint"), 16, 540, 700, 20, { size = 13, color = Theme.white, outline = 2, align = LEFT })
	self.hint.Visible = false

	-- time
	self.cards = {}
	for slot = 0, Save.TEAM_SLOTS - 1 do
		self.cards[slot] = { heroId = nil, view = nil }
	end
	return self
end

local function cardX(slot: number): number
	return 16 + slot * (HeroCard.WIDTH + 10)
end

-- Save novo vindo do servidor
function Hud:setState(save: any)
	self.save = save
	local balance = Game.balance
	local p = save.player
	self.accountLv.Text = t("common.level", { n = p.level })
	self.accountXp.Size = UDim2.fromOffset(118 * math.clamp(p.xp / Save.xpToNext(p.level, balance), 0, 1), 10)
	self.gold.Text = Text.number(Wallet.funds(save, "gold", balance))
	self.gems.Text = Text.number(Wallet.funds(save, "gems", balance))
	self.freeBadge.Visible = save.freeSummons > 0
	self.freeText.Text = t("hud.free", { n = save.freeSummons })
	self.chest.Visible = save.idle.pending ~= nil
	self.menuLocks.shop.Visible = not Story.featureUnlocked(save, "shop", Game.story)
	self.menuLocks.missions.Visible = not Story.featureUnlocked(save, "missions", Game.story)
	self.speedLock.Visible = Store.maxSpeed(save) == 1
	for step, group in pairs(self.arrows) do
		group.Visible = save.story.tutorial == step
	end
end

function Hud:setControls(speed: number, paused: boolean, auto: boolean)
	self.auto = auto
	self.pauseKey.label.Text = if paused then ">" else "II"
	self.pauseKey.set(paused)
	self.speedKey.label.Text = `{speed}×`
	self.autoKey.set(auto)
	self.hint.Visible = not auto
end

function Hud:setWave(wave: any)
	local balance = Game.balance
	local every = balance.waves.bossEvery
	self.signWave.Text = string.upper(`{t("battle.waveLabel")} {wave.wave}`)
	local bossText = if wave.boss then t("battle.bossNow") else t("battle.bossIn", { n = every - wave.wave % every })
	self.signSub.Text = t("battle.record", { n = wave.best }) .. " · " .. bossText
end

-- Cards do time que está lutando (mudanças no time valem a partir da próxima onda)
function Hud:update(battle: any, time: number)
	local units: { [number]: any } = {}
	for _, u in ipairs(battle.units) do
		if u.side == "player" then
			units[u.slot] = u
		end
	end
	for slot, c in pairs(self.cards) do
		local u = units[slot]
		local id = if u then `{u.heroId}:{u.variant}` else "empty"
		if c.heroId ~= id then
			if c.view then
				c.view.destroy()
			end
			c.heroId = id
			if u then
				c.view = HeroCard.new(self.layer, cardX(slot), 566, Roster.findHero(Game.roster, u.heroId), u.variant, function()
					if not self.auto then
						self.on.ult(slot)
					end
				end)
			else
				local empty = Kit.frame(self.layer, cardX(slot), 566, HeroCard.WIDTH, HeroCard.HEIGHT, Theme.cream, 0.82)
				Kit.make("UIStroke", { Color = Theme.cream, Transparency = 0.35, Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Parent = empty })
				Kit.text(empty, "+", 0, 30, HeroCard.WIDTH, 44, { size = 36, color = Theme.cream })
				Kit.text(empty, t("hud.emptySlot"), 0, 80, HeroCard.WIDTH, 16, { size = 11, color = Theme.cream })
				Kit.click(empty, self.on.heroes)
				c.view = {
					update = function() end,
					destroy = function()
						empty:Destroy()
					end,
				}
			end
		end
		if u then
			c.view.update(u, time, self.visual.motion)
		end
	end
	if self.visual.motion then
		self.sign.Rotation = math.sin(time * math.pi / 2)
		local bob = if time % 1 < 0.5 then 0 else -8
		self.arrows.summon.Position = UDim2.fromOffset(0, bob)
		self.arrows.team.Position = UDim2.fromOffset(bob, 0)
		local free = self.freeBadge.Visible
		local k = time % 1.2 / 1.2
		self.pizzaBox.Rotation = if free and k > 0.65 and k < 0.95 then (if k < 0.8 then -3 else 3) else 0
	end
end

-- Janela do baú: quanto rendeu enquanto o jogador estava fora
function Hud:openIdle()
	local save = self.save
	local pending = save and save.idle.pending
	if not pending or self.idleOpen then
		return
	end
	self.idleOpen = true
	local now = DateTime.now().UnixTimestampMillis
	local r = Store.boostReward(save, pending, now, true)
	local body, close = Kit.modal(self.root, t("idle.title"), 446, 300, function()
		self.idleOpen = false
	end)
	Kit.icon(body, "chest", 175, 0, 96)
	Kit.text(body, t("idle.away", { time = Text.duration(pending.minutes) }), 0, 100, 446, 48, { size = 14, wrap = true })
	if pending.capped then
		Kit.text(body, t("idle.capped"), 0, 148, 446, 16, { size = 11, color = Theme.inkSoft })
	end
	Kit.icon(body, "coin", 60, 172, 32)
	Kit.text(body, `+{Text.number(r.gold)}`, 100, 172, 140, 32, { size = 20, align = LEFT })
	Kit.text(body, `XP +{Text.number(r.xp)}`, 250, 172, 180, 32, { size = 20, align = LEFT })
	Kit.text(
		body,
		t("idle.rate", { gold = Text.number(save.infinite.best * Game.balance.idle.goldPerMinPerWave), best = save.infinite.best }),
		0,
		212,
		446,
		30,
		{ size = 11, color = Theme.inkSoft, wrap = true }
	)
	Kit.button(body, t("idle.collect"), 143, 250, 160, 46, "primary", function()
		close()
		self.on.collectIdle()
	end)
end

return Hud
