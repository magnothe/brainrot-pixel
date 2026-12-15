--!nonstrict
-- Desenha a batalha. Só lê o estado da repetição (Core/Replay), nunca muda a luta.
-- Mesmas medidas, cores e tempos do src/render/battleRenderer.js da web.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Anim = require(Shared.Core.Anim)
local Battle = require(Shared.Core.Battle)
local Skins = require(Shared.Core.Skins)
local Game = require(Shared.Game)
local Text = require(Shared.Text)
local Arena = require("./Arena")
local Images = require("./Images")
local Kit = require("./Kit")
local Sprite = require("./Sprite")
local Stage = require("./Stage")
local Sfx = require("./Sfx")
local Theme = require("./Theme")
local Variant = require("./Variant")

local t = Text.t
local hex = Theme.hex

local TARGET_H = 160 -- altura de cada personagem na arena
local MAX_PARTICLES = 160
local ENEMY_TINT = Color3.new(0.79, 0.77, 0.83)
local CORRUPT_TINT = Theme.corrupt
local HIT_TINT = Color3.new(1, 0.62, 0.55)
local PROJECTILE: { [string]: { Color3 } } = {
	Ranged = { hex("f08a2c"), hex("ffd36a") },
	Caster = { hex("8a3fb0"), hex("d9a6f0") },
	Support = { hex("4e9a3f"), hex("b8f0a0") },
}
local PROJECTILE_DEFAULT = { hex("f7f2e6"), hex("ffffff") }
local AURA: { [string]: { motes: number, color: Color3? } } = {
	Epico = { motes = 3, color = hex("b06be0") },
	Lendario = { motes = 4, color = hex("ffce4a") },
	Mitico = { motes = 5 }, -- arco-íris
}

local SKIN_MOTES = 9 -- faíscas de quem usa skin, nas cores dela

local BattleView = {}
BattleView.__index = BattleView

function BattleView.new(root: Frame, visual: { [string]: boolean }): any
	local self: any = setmetatable({}, BattleView)
	self.visual = visual
	self.world = Kit.frame(root, 0, 0, 1280, 720) -- treme inteiro
	self.arena = Arena.new(self.world)
	local function layer(z: number): Frame
		local f = Kit.frame(self.world, 0, 0, 1280, 720)
		f.ZIndex = z
		return f
	end
	self.arena.ZIndex = 1
	self.shadows = layer(2)
	self.bodies = layer(3)
	self.shots = layer(4)
	self.bars = layer(5)
	self.sparks = layer(6)
	self.numbers = layer(7)
	self.flash = Stage.fill(Kit.frame(root, 0, 0, 1280, 720, Theme.white, 1))
	self.flash.ZIndex = 2

	self.units = {} -- uid → objetos e estado visual
	self.clock = 0 -- tempo de animação (acompanha a velocidade do jogo)
	self.real = 0
	self.shake = 0
	self.particles = {}
	self.freeSquares = {}
	self.usedSquares = 0
	self.floaters = {}
	self.projectiles = {}
	self.flashFx = nil
	self.bannerFx = nil

	self.banner = Kit.text(root, "", 0, 250, 1280, 100, { size = 46, color = Theme.white, outline = 4, bold = true })
	self.banner.ZIndex = 4
	self.banner.Visible = false

	local top = Stage.edge(root, 0, -1)
	top.ZIndex = 3
	local boss = Kit.frame(top, 380, 150, 520, 18)
	boss.Visible = false
	Kit.frame(boss, -4, -4, 528, 26, Theme.ink)
	Kit.frame(boss, 0, 0, 520, 18, hex("4a1712"))
	self.bossFill = Kit.frame(boss, 0, 0, 520, 18, Theme.tomato)
	Kit.make("Frame", { Size = UDim2.new(1, 0, 0, 4), BackgroundColor3 = Theme.white, BackgroundTransparency = 0.7, Parent = self.bossFill })
	self.bossName = Kit.text(boss, "", 0, -30, 360, 22, { size = 17, color = Theme.gold, outline = 2, align = Enum.TextXAlignment.Left })
	self.bossHp = Kit.text(boss, "", 320, -28, 200, 20, { size = 13, color = Theme.white, outline = 2, align = Enum.TextXAlignment.Right })
	self.boss = boss
	return self
end

-- Variante que tinge o desenho: com skin, a arte dela aparece do jeito que é
local function tintOf(u: any): string?
	return if u.skin then nil else u.variant
end

------------------------------------------------------------ preparo

-- Todos desta batalha já podem ser desenhados? Pede o que faltar.
function BattleView:isReady(battle: any): boolean
	local ok = true
	for _, u in ipairs(battle.units) do
		local special = Variant.special(tintOf(u)) ~= nil
		Images.loadHero(u.look, special)
		ok = ok and Images.heroReady(u.look, special)
	end
	return ok
end

function BattleView:clearUnits()
	for _, v in pairs(self.units) do
		v.shadow:Destroy()
		v.body:Destroy()
		v.bar:Destroy()
	end
	self.units = {}
end

-- Tira da tela tudo o que sobrou da luta anterior
function BattleView:clear()
	self:clearUnits()
	for _, f in ipairs(self.floaters) do
		f.label:Destroy()
	end
	self.floaters = {}
	self.particles = {}
	self.bannerFx = nil
end

function BattleView:unitScale(u: any): number
	local def = Sprite.def(u.look)
	local base = if def then math.clamp(TARGET_H / Anim.contentHeight(def), 0.4, 1) else 1
	local rows = Game.balance.arena.rowsY
	local depth = 0.95 + 0.05 * ((u.homeY - rows[1]) / (rows[2] - rows[1]))
	return base * depth * u.scale
end

function BattleView:unitHeight(u: any): number
	local def = Sprite.def(u.look)
	return (if def then Anim.contentHeight(def) else 160) * self:unitScale(u)
end

-- Cartão provisório para herói sem imagem enviada
local function placeholder(parent: Instance, u: any): Frame
	local h = 150 * u.scale
	local w = h * 0.68
	local card = Kit.frame(parent, 0, 0, w, h, Theme.rarity[u.rarity])
	card.AnchorPoint = Vector2.new(0.5, 1)
	Kit.frame(card, 4, 4, w - 8, h - 8, Theme.cream)
	Kit.text(card, u.name, 8, 8, w - 16, h - 16, { size = 12, wrap = true })
	return card
end

-- Sombra no chão em degraus, como na web
local function makeShadow(parent: Instance, scale: number): Frame
	local w = math.floor(70 * scale * 1.6 + 0.5)
	local h = math.max(6, math.floor(w * 0.22 + 0.5))
	local box = Kit.frame(parent, 0, 0, w, h)
	box.AnchorPoint = Vector2.new(0.5, 0.5)
	local rows = 6
	for i = 0, rows - 1 do
		local y = (i + 0.5) / rows * 2 - 1
		local rw = w * math.sqrt(1 - y * y)
		Kit.frame(box, (w - rw) / 2, i * h / rows, rw, h / rows, hex("281408"), 0.72)
	end
	return box
end

local function makeBar(parent: Instance, u: any): any
	local box = Kit.frame(parent, 0, 0, 70, 6)
	Kit.frame(box, -2, -2, 74, 10, Theme.ink)
	Kit.frame(box, 0, 0, 70, 6, hex("5a1f18"))
	local ghost = Kit.frame(box, 0, 0, 70, 6, hex("f7d9a0"))
	local fill = Kit.frame(box, 0, 0, 70, 6, if u.side == "player" then hex("5fb04a") else Theme.tomato)
	Kit.make("Frame", { Size = UDim2.new(1, 0, 0, 2), BackgroundColor3 = Theme.white, BackgroundTransparency = 0.65, Parent = fill })
	local shield = Kit.frame(box, 0, 6, 0, 2, hex("9fd6ec"))
	local number = Kit.text(box, "", -20, -19, 110, 16, { size = 11, color = Theme.white, outline = 1.5 })
	local taunt = Kit.frame(box, 74, -6, 4, 14)
	Kit.frame(taunt, 0, 0, 4, 9, Theme.tomato)
	Kit.frame(taunt, 0, 11, 4, 3, Theme.tomato)
	return { box = box, ghost = ghost, fill = fill, shield = shield, number = number, taunt = taunt }
end

function BattleView:visFor(u: any): any
	local v = self.units[u.uid]
	if v then
		return v
	end
	local body = Kit.frame(self.bodies, 0, 0, 1280, 720)
	local bar = makeBar(self.bars, u)
	v = {
		anim = "summon",
		start = self.clock,
		flashUntil = -1,
		hpShown = u.hp,
		scale = self:unitScale(u),
		height = self:unitHeight(u),
		shadow = makeShadow(self.shadows, self:unitScale(u)),
		body = body,
		bar = bar.box,
		parts = bar,
		motes = {},
	}
	if Sprite.available(u.look) then
		v.label = Sprite.new(body, u.look, tintOf(u))
		v.label.ZIndex = 2
		if Variant.special(tintOf(u)) and self.visual.effects then
			v.sparkBox = Kit.frame(body, 0, 0, v.height * 0.8, v.height)
			v.sparkBox.AnchorPoint = Vector2.new(0.5, 1)
			v.sparkBox.ZIndex = 3
			v.sparkle = Variant.sparkles(v.sparkBox, u.variant, v.height * 0.8, v.height, 1.5)
		end
	else
		v.card = placeholder(body, u)
	end
	self.units[u.uid] = v
	return v
end

function BattleView:setAnim(v: any, anim: string)
	if v.anim == anim and anim ~= "hurt" then
		return
	end
	v.anim = anim
	v.start = self.clock
end

------------------------------------------------------------ partículas (quadradinhos reaproveitados)

function BattleView:square(x: number, y: number, w: number, h: number, color: Color3, transparency: number)
	self.usedSquares += 1
	local f = self.freeSquares[self.usedSquares]
	if not f then
		f = Kit.frame(self.sparks, 0, 0, 1, 1, Theme.white)
		self.freeSquares[self.usedSquares] = f
	end
	f.Position = UDim2.fromOffset(math.floor(x + 0.5), math.floor(y + 0.5))
	f.Size = UDim2.fromOffset(w, h)
	f.BackgroundColor3 = color
	f.BackgroundTransparency = transparency
	f.Visible = true
end

function BattleView:spawn(p: any)
	if not self.visual.effects or #self.particles >= MAX_PARTICLES then
		return
	end
	p.born = self.real
	table.insert(self.particles, p)
end

function BattleView:burst(x: number, y: number, n: number, o: any)
	local speed = o.speed
	for i = 1, n do
		local a = math.random() * math.pi * 2
		local sp = speed * (0.35 + math.random() * 0.65)
		self:spawn({
			x = x,
			y = y,
			vx = math.cos(a) * sp,
			vy = math.sin(a) * sp - speed * 0.3,
			g = o.g or 600,
			life = o.life * (0.6 + math.random() * 0.4),
			size = o.size,
			color = o.colors[(i - 1) % #o.colors + 1],
		})
	end
end

function BattleView:ring(x: number, y: number, color: Color3, life: number, radius: number)
	self:spawn({ x = x, y = y, vx = 0, vy = 0, g = 0, life = life, size = 5, color = color, shape = "ring", radius = radius })
end

function BattleView:coinShower(battle: any)
	for _, u in ipairs(battle.units) do
		if u.side == "player" and u.alive then
			local px, py = self:bodyPoint(u, 1)
			for _ = 1, 5 do
				self:spawn({
					x = px + (math.random() - 0.5) * 50,
					y = py,
					vx = (math.random() - 0.5) * 160,
					vy = -260 - math.random() * 140,
					g = 900,
					life = 0.9,
					size = 6,
					color = hex("ffc83a"),
					shape = "coin",
					floor = u.y,
				})
			end
		end
	end
end

function BattleView:drawParticles(dt: number)
	local keep = {}
	for _, p in ipairs(self.particles) do
		local age = self.real - p.born
		if age < p.life then
			table.insert(keep, p)
			p.vy += p.g * dt
			p.x += p.vx * dt
			p.y += p.vy * dt
			if p.floor and p.y > p.floor then
				p.y = p.floor
				p.vy *= -0.45
				p.vx *= 0.7
			end
			local k = age / p.life
			local tr = if k > 0.7 then 1 - (1 - k) / 0.3 else 0
			local s = p.size
			if p.shape == "ring" then
				local r = p.radius * (0.3 + 0.7 * k)
				local steps = math.clamp(math.floor(r / 4), 12, 40)
				for i = 1, steps do
					local a = i / steps * math.pi * 2
					self:square(p.x + math.cos(a) * r, p.y + math.sin(a) * r * 0.6, s, s, p.color, tr)
				end
			elseif p.shape == "plus" then
				self:square(p.x - s, p.y, s * 3, s, p.color, tr)
				self:square(p.x, p.y - s, s, s * 3, p.color, tr)
			elseif p.shape == "coin" then
				local cw = math.max(2, math.floor(s * 2 * math.abs(math.cos(age * 12)) + 0.5))
				self:square(p.x - cw / 2 - 1, p.y - s - 1, cw + 2, s * 2 + 2, hex("a8641a"), tr)
				self:square(p.x - cw / 2, p.y - s, cw, s * 2, p.color, tr)
			else
				self:square(p.x - s / 2, p.y - s / 2, s, s, p.color, tr)
			end
		end
	end
	self.particles = keep
end

------------------------------------------------------------ números e avisos

-- Ponto no corpo da unidade (0 = pés, 1 = topo da cabeça)
function BattleView:bodyPoint(u: any, k: number): (number, number)
	return u.x, u.y - self:unitHeight(u) * k
end

function BattleView:addFloater(u: any, text: string, color: Color3, size: number, lift: number?)
	if not self.visual.numbers or #self.floaters > 40 then
		return
	end
	local label = Kit.text(self.numbers, text, 0, 0, 300, 50, { size = size, color = color, outline = 2 })
	label.AnchorPoint = Vector2.new(0.5, 0.5)
	table.insert(self.floaters, {
		label = label,
		stroke = label:FindFirstChildOfClass("UIStroke"),
		x = u.x + (math.random() - 0.5) * 30,
		y = u.y - self:unitHeight(u) - 10 - (lift or 0),
		size = size,
		born = self.real,
	})
end

function BattleView:drawFloaters()
	local keep = {}
	for _, f in ipairs(self.floaters) do
		local p = (self.real - f.born) / 0.9
		if p >= 1 then
			f.label:Destroy()
		else
			table.insert(keep, f)
			local jump = math.sin(math.min(1, p * 2) * math.pi) * 18
			f.label.Position = UDim2.fromOffset(f.x, f.y - p * 34 - jump)
			f.label.TextSize = f.size * (if p < 0.12 then 1.35 - p * 3 else 1)
			local tr = if p > 0.75 then 1 - (1 - p) / 0.25 else 0
			f.label.TextTransparency = tr
			f.stroke.Transparency = tr
		end
	end
	self.floaters = keep
end

function BattleView:showBanner(text: string, color: Color3, dur: number)
	self.bannerFx = { text = text, color = color, start = self.real, dur = dur }
end

function BattleView:drawBanner()
	local bn = self.bannerFx
	local p = if bn then (self.real - bn.start) / bn.dur else 1
	if p >= 1 or not self.visual.notices then
		self.bannerFx = nil
		self.banner.Visible = false
		return
	end
	local label = self.banner
	label.Visible = true
	label.Text = bn.text
	label.TextColor3 = bn.color
	label.TextSize = 46 * (if p < 0.15 then 0.6 + p / 0.15 * 0.4 else 1)
	local tr = if p > 0.8 then 1 - (1 - p) / 0.2 else 0
	label.TextTransparency = tr
	label:FindFirstChildOfClass("UIStroke").Transparency = tr
end

------------------------------------------------------------ eventos da luta → efeitos

function BattleView:onEvent(ev: any, battle: any)
	Sfx.event(ev, battle)
	local kind = ev.type
	if kind == "waveStart" then
		self:clear()
		local text = if ev.of
			then (if ev.boss then "story.bossWave" else "story.waveOf")
			else (if ev.boss then "battle.bossWave" else "battle.wave")
		self:showBanner(
			t(text, { n = ev.wave, of = ev.of }),
			if ev.boss then hex("ff6a4a") else Theme.white,
			1.3
		)
		if ev.boss then
			self.shake = 0.4
		end
		return
	elseif kind == "waveWin" or kind == "storyWaveWin" then
		self:coinShower(battle)
		if ev.newRecord then
			self:showBanner(t("battle.newRecord"), Theme.gold, 1.2)
		end
		return
	elseif kind == "stageWin" then
		self:coinShower(battle)
		self:showBanner(t("story.victory"), Theme.gold, 1.6)
		return
	elseif kind == "stageLose" then
		self:showBanner(t("story.defeat"), hex("f7b97a"), 1.6)
		return
	elseif kind == "roundEnd" then
		self:showBanner(t("event.round"), hex("f7b97a"), 1.2)
		return
	elseif kind == "waveLose" then
		self:showBanner(t("battle.retreat"), hex("f7b97a"), 1.2)
		return
	end

	local u = if ev.uid then Battle.unitById(battle, ev.uid) else nil
	if not u then
		return
	end
	local v = self:visFor(u)
	if kind == "damage" then
		if self.visual.effects then
			v.flashUntil = self.real + 0.06
		end
		if u.alive and u.state == "idle" and not Battle.isStunned(battle, u) then
			self:setAnim(v, "hurt")
		end
		self:addFloater(u, if ev.crit then `{ev.amount}!` else tostring(ev.amount), if ev.crit then Theme.gold else Theme.white, if ev.crit then 27 else 19)
		local src = Battle.unitById(battle, ev.src)
		local bossHit = src ~= nil and src.isBoss
		if ev.crit then
			self.shake = math.max(self.shake, if u.isBoss or bossHit then 0.3 else 0.2)
		elseif bossHit then
			self.shake = math.max(self.shake, 0.12)
		end
		local px, py = self:bodyPoint(u, 0.55)
		if ev.crit then
			self:burst(px, py, 16, { colors = { hex("ffd23a"), hex("fff4c0"), hex("f08a2c") }, speed = 360, life = 0.5, size = 6 })
			self:ring(px, py, Theme.gold, 0.3, 70)
		else
			self:burst(px, py, 5, { colors = { Theme.white, hex("ffe9b8") }, speed = 220, life = 0.3, size = 4 })
		end
	elseif kind == "heal" or kind == "shield" then
		local isHeal = kind == "heal"
		if isHeal then
			self:addFloater(u, `+{ev.amount}`, hex("7be06a"), 19)
		end
		local px, py = self:bodyPoint(u, 0.4)
		for _ = 1, if isHeal then 4 else 5 do
			self:spawn({
				x = px + (math.random() - 0.5) * 70,
				y = py + math.random() * 40,
				vx = 0,
				vy = -65 - math.random() * 40,
				g = 0,
				life = if isHeal then 0.8 else 0.7,
				size = 4,
				color = if isHeal then hex("7be06a") else hex("7fd0f0"),
				shape = if isHeal then "plus" else nil,
			})
		end
	elseif kind == "death" then
		self:setAnim(v, "death")
		local px, py = self:bodyPoint(u, 0.35)
		local colors = if u.corrupted then { hex("8a3fb0"), hex("d9a6f0"), hex("3a1458") } else { hex("e8dcc4"), hex("bfae92"), hex("fff8ea") }
		self:burst(px, py, if u.isBoss then 40 else 14, { colors = colors, speed = if u.isBoss then 300 else 160, life = 0.9, size = if u.isBoss then 6 else 5, g = -40 })
		if u.isBoss then
			self.shake = math.max(self.shake, 0.6)
			self:ring(px, py, hex("d9a6f0"), 0.6, 220)
			self.flashFx = { color = hex("fff4dc"), start = self.real, dur = 0.4 }
		end
	elseif kind == "ult" then
		if u.isBoss then
			self.shake = math.max(self.shake, 0.35)
		end
		local px, py = self:bodyPoint(u, 0.5)
		self:ring(px, py, if u.side == "player" then Theme.gold else hex("d9a6f0"), 0.5, 150)
	elseif kind == "blast" then
		self.flashFx = { color = hex("c88af0"), start = self.real, dur = 0.35 }
		self.shake = math.max(self.shake, 0.25)
		local px, py = self:bodyPoint(u, 0.4)
		self:ring(px, py, hex("c88af0"), 0.5, 260)
		self:burst(px, py, 24, { colors = { hex("c88af0"), hex("f0d8ff"), hex("f08a2c") }, speed = 420, life = 0.6, size = 5 })
	elseif kind == "stun" then
		self:addFloater(u, t("battle.stun"), hex("ffe27a"), 17, 34)
	elseif kind == "taunt" then
		self:addFloater(u, t("battle.taunt"), hex("ff7a5a"), 17)
	end
end

------------------------------------------------------------ quadro

local function pickAnim(self: any, u: any, v: any, run: any): string
	local b = run.battle
	if not u.alive then
		return "death"
	end
	if run.phase == "intro" then
		return "summon"
	end
	if b.result then
		if u.state == "returning" then
			return "walk"
		end
		return if (b.result == "win") == (u.side == "player") then "victory" else "idle"
	end
	if Battle.isStunned(b, u) then
		return "stun"
	end
	if u.state == "moving" or u.state == "returning" then
		return "walk"
	elseif u.state == "attacking" then
		return "attack"
	elseif u.state == "casting" then
		return "ultimate"
	end
	if v.anim == "hurt" or v.anim == "summon" then
		local def = Sprite.def(u.look)
		if def and self.clock - v.start < Anim.duration(Anim.resolve(def, v.anim)) then
			return v.anim
		end
	end
	return "idle"
end

local function frac(n: number): number
	return n - math.floor(n)
end

local function hash(n: number): number
	return frac(math.sin(n * 127.1) * 43758.5453)
end

-- Aura discreta do seu time: poucas faíscas subindo devagar, conforme a raridade
function BattleView:drawAura(u: any, v: any)
	local skin = Skins.def(u.skin)
	local st = if skin then { motes = SKIN_MOTES } else AURA[u.rarity]
	if not st or not self.visual.effects or u.side ~= "player" or not u.alive then
		for _, m in ipairs(v.motes) do
			m.Visible = false
		end
		return
	end
	local time = self.real + u.slot * 1.7
	for i = 0, st.motes - 1 do
		local m = v.motes[i + 1]
		if not m then
			m = Kit.frame(v.body, 0, 0, 4, 4, Theme.white)
			v.motes[i + 1] = m
		end
		local r = hash(i + u.slot * 13 + 1)
		local p = frac(time * (0.16 + r * 0.12) + i / st.motes)
		m.Visible = true
		m.BackgroundColor3 = if skin then hex(skin.aura[i % #skin.aura + 1]) else st.color or Color3.fromHSV(r, 0.45, 1)
		m.BackgroundTransparency = 1 - 0.7 * math.sin(p * math.pi)
		m.Position = UDim2.fromOffset(
			math.floor((u.x + (hash(i * 7.7 + u.slot) - 0.5) * v.height) / 4 + 0.5) * 4,
			math.floor((u.y - p * v.height * 0.8) / 4 + 0.5) * 4
		)
	end
end

function BattleView:drawUnit(u: any, v: any)
	local def = Sprite.def(u.look)
	local tt = self.clock - v.start
	local alpha = 1
	if not u.alive then
		local deathDur = if def then Anim.duration(Anim.resolve(def, "death")) else 0.6
		alpha = math.clamp(1 - (tt - deathDur - 0.3) / 0.5, 0, 1)
	end
	v.body.Visible = alpha > 0
	v.shadow.Visible = u.alive or tt <= 1.2
	v.shadow.Position = UDim2.fromOffset(u.x, u.y)
	if alpha <= 0 then
		return
	end
	v.body.ZIndex = math.floor(u.y)
	self:drawAura(u, v)
	if v.card then
		v.card.Position = UDim2.fromOffset(u.x, u.y)
		return
	end
	-- só vira de costas quem está de fato andando de volta
	local back = u.state == "returning" and v.anim ~= "stun"
	local flip = if u.side == "enemy" then not back else back
	Sprite.draw(v.label, u.look, Anim.resolve(def, v.anim), tt, u.x, u.y, v.scale, flip, alpha)
	v.label.ImageColor3 = if self.real < v.flashUntil
		then HIT_TINT
		elseif u.corrupted then CORRUPT_TINT
		elseif u.side == "enemy" then ENEMY_TINT
		else Theme.white
	if v.sparkBox then
		v.sparkBox.Visible = u.alive
		v.sparkBox.Position = UDim2.fromOffset(u.x, u.y)
		v.sparkle(self.real)
	end
end

function BattleView:drawBar(u: any, v: any, battle: any)
	local show = u.alive and not u.isBoss -- o chefe usa a barra grande no topo
	v.bar.Visible = show
	if not show then
		return
	end
	local b = v.parts
	v.hpShown += (u.hp - v.hpShown) * 0.15
	local p = u.hp / u.maxHp
	b.box.Position = UDim2.fromOffset(math.floor(u.x - 35), math.floor(u.y - v.height - 18))
	b.ghost.Size = UDim2.fromOffset(70 * math.min(1, v.hpShown / u.maxHp), 6)
	b.fill.Size = UDim2.fromOffset(70 * p, 6)
	if u.side == "player" then
		b.fill.BackgroundColor3 = if p > 0.3 then hex("5fb04a") else Theme.tomato
	end
	b.shield.Visible = u.shield > 0
	b.shield.Size = UDim2.fromOffset(70 * math.min(1, u.shield / u.maxHp), 2)
	b.number.Visible = self.visual.numbers
	local hpText = tostring(math.ceil(u.hp))
	if b.number.Text ~= hpText then -- só escreve quando a vida muda
		b.number.Text = hpText
	end
	b.taunt.Visible = u.tauntUntil > battle.time
end

-- Projéteis: 3 quadradinhos de rastro + corpo com borda; a cura é uma cruz
function BattleView:drawProjectiles(battle: any)
	local seen: { [number]: boolean } = {}
	for _, p in ipairs(battle.projectiles) do
		seen[p.id] = true
		local box = self.projectiles[p.id]
		if not box then
			local c = PROJECTILE[p.cls] or PROJECTILE_DEFAULT
			local dir = if p.side == "player" then -1 else 1
			local big = if p.kind == "ult" then 2 else 1
			box = Kit.frame(self.shots, 0, 0, 0, 0)
			if p.kind == "heal" then
				Kit.frame(box, -7, -3, 14, 6, Theme.ink)
				Kit.frame(box, -3, -7, 6, 14, Theme.ink)
				Kit.frame(box, -5, -1, 10, 2, c[2])
				Kit.frame(box, -1, -5, 2, 10, c[2])
			else
				for i = 1, 3 do
					local s = (6 - i) * big
					Kit.frame(box, dir * i * 9 * big - s / 2, -s / 2, s, s, c[1], 0.5 + i * 0.12)
				end
				local s = 10 * big
				Kit.frame(box, -s / 2 - 2, -s / 2 - 2, s + 4, s + 4, Theme.ink)
				Kit.frame(box, -s / 2, -s / 2, s, s, c[1])
				Kit.frame(box, -s / 2 + 2, -s / 2 + 2, s / 2, s / 2, c[2])
			end
			self.projectiles[p.id] = box
		end
		box.Position = UDim2.fromOffset(math.floor(p.x + 0.5), math.floor(p.y + 0.5))
	end
	for id, box in pairs(self.projectiles) do
		if not seen[id] then
			box:Destroy()
			self.projectiles[id] = nil
		end
	end
end

function BattleView:drawBossBar(battle: any, waiting: boolean)
	local boss: any = nil
	for _, u in ipairs(battle.units) do
		if u.isBoss then
			boss = u
		end
	end
	local show = boss ~= nil and not waiting and (boss.alive or not battle.result)
	self.boss.Visible = show
	if show then
		local hp, max = boss.hp, boss.maxHp
		if self.sharedHp then -- chefe da hora: a barra é a de todos
			hp, max = self.sharedHp.hp, self.sharedHp.max
		end
		self.bossFill.Size = UDim2.fromOffset(520 * math.clamp(hp / max, 0, 1), 18)
		local shownHp = math.ceil(hp)
		if self.bossShown ~= boss or self.bossShownHp ~= shownHp or self.bossShownMax ~= max then
			self.bossShown, self.bossShownHp, self.bossShownMax = boss, shownHp, max
			self.bossName.Text = `{t("battle.boss")} · {boss.name}`
			self.bossHp.Text = `{Text.number(shownHp)} / {Text.number(max)}`
		end
	end
end

-- run = { battle, phase }. waiting: a onda espera as imagens; o time fica em pé, sem os inimigos.
function BattleView:render(run: any, simDt: number, realDt: number, waiting: boolean)
	self.clock += if waiting then realDt else simDt
	self.real += realDt
	local b = run.battle

	if not self.visual.shake then
		self.shake = 0
		self.flashFx = nil
	end
	if self.shake > 0 then
		self.shake = math.max(0, self.shake - realDt)
		local m = self.shake * 22
		-- o fundo tem 8 px de sobra para os lados e 4 em cima e embaixo
		self.world.Position = UDim2.fromOffset(math.floor((math.random() - 0.5) * m + 0.5), math.clamp(math.floor((math.random() - 0.5) * m + 0.5), -4, 4))
	else
		self.world.Position = UDim2.fromOffset(0, 0)
	end

	for _, u in ipairs(b.units) do
		if waiting and (u.side == "enemy" or not Images.heroReady(u.look, Variant.special(tintOf(u)) ~= nil)) then
			continue
		end
		local v = self:visFor(u)
		local want = if waiting then "idle" else pickAnim(self, u, v, run)
		if want ~= v.anim then
			self:setAnim(v, want)
		end
		self:drawUnit(u, v)
		self:drawBar(u, v, b)
	end
	self:drawProjectiles(b)

	self.usedSquares = 0
	self:drawParticles(realDt)
	for i = self.usedSquares + 1, #self.freeSquares do
		self.freeSquares[i].Visible = false
	end
	self:drawFloaters()

	local fl = self.flashFx
	local p = if fl then (self.real - fl.start) / fl.dur else 1
	if p >= 1 then
		self.flashFx = nil
		self.flash.BackgroundTransparency = 1
	else
		self.flash.BackgroundColor3 = fl.color
		self.flash.BackgroundTransparency = 1 - 0.35 * (1 - p)
	end
	self:drawBossBar(b, waiting)
	self:drawBanner()
end

return BattleView
