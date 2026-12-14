--!strict
-- Entrada única do cliente: monta a tela, recebe as ondas do servidor e desenha.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Net = require(Shared.Net)
local Replay = require(Shared.Core.Replay)
local Store = require(Shared.Core.Store)
local Visual = require(Shared.Core.Visual)
local Text = require(Shared.Text)
local Arena = require("./Arena")
local BattleView = require("./BattleView")
local HeroesScreen = require("./HeroesScreen")
local Hud = require("./Hud")
local Images = require("./Images")
local Kit = require("./Kit")
local Stage = require("./Stage")
local Summon = require("./Summon")
local Theme = require("./Theme")

local t = Text.t
local STEP = Game.balance.timing.step
local TICKS = 1 / STEP -- passos por segundo em 1×
local DELAY = 0.15 -- o desenho anda um pouco atrás do servidor, para as ordens chegarem antes do passo delas
local JUMP = 2.5 -- segundos de atraso a partir dos quais a luta pula direto para o ponto certo
local MAX_WAIT = 8 -- o máximo que uma onda espera pelas imagens

local root = Stage.init()
local loading = Kit.text(root, t("common.loading"), 0, 340, 1280, 40, { size = 24, color = Theme.white, outline = 2 })
loading.ZIndex = 20
Kit.initToasts(root)

local action, feed = Net.wait()

-- opções visuais: uma tabela só, lida por todos
local visual = Visual.visualOf(nil)
local view = BattleView.new(root, visual)
Arena.set(view.arena, "piazza_arena")
Images.load("ui", { "ui_icons", "ui_pizza", "ui_cloth", "ui_glow", "ui_rays", "ui_rays_mythic" })

type Wave = {
	info: any,
	replay: any,
	tickF: number, -- passo desenhado (com fração)
	clockTick: number, -- último passo conhecido do servidor...
	clockAt: number, -- ...e quando ele chegou
	finish: any, -- resultado mandado pelo servidor, mostrado quando a luta da tela termina
	waited: number,
	started: boolean,
}

local current: Wave? = nil
local upcoming: Wave? = nil
local control = { speed = 1, paused = false, auto = true }
local save: any = nil
local hud: any

------------------------------------------------------------ pedidos ao servidor

local function ask(name: Net.ActionName, value: any): any
	local ok, result = pcall(function()
		return action:InvokeServer(name, value)
	end)
	return if ok and type(result) == "table" then result else { ok = false }
end

-- Uma tela por vez por cima da batalha (Invocação ou Heróis). done = passo do tutorial que ela conclui ao fechar.
local open: any = nil

local function openScreen(module: any, done: string)
	if open or not save then
		return
	end
	open = module.open({
		root = root,
		visual = visual,
		save = function()
			return save
		end,
		ask = ask,
		shop = function()
			Kit.toast(t("menu.soonStage", { name = t("menu.shop") }))
		end,
		onClose = function()
			open = nil
			hud.layer.Visible = true
			ask("tutorial", done)
		end,
	})
	hud.layer.Visible = module ~= HeroesScreen -- a tela de Heróis cobre tudo
end

local function refreshControls()
	hud:setControls(control.speed, control.paused, control.auto)
end

hud = Hud.new(root, visual, {
	pause = function()
		ask("pause", not control.paused)
	end,
	speed = function()
		local max = if save then Store.maxSpeed(save) else 1
		if max == 1 then
			Kit.toast(t("battle.speedLocked"))
		else
			ask("speed", control.speed % max + 1)
		end
	end,
	auto = function()
		ask("auto", not control.auto)
	end,
	ult = function(slot: number)
		ask("ult", slot)
	end,
	collectIdle = function()
		local r = ask("collectIdle", nil)
		if r.ok then
			Kit.toast(`+{Text.number(r.gold)} ouro · +{Text.number(r.xp)} XP`, true)
		end
	end,
	summon = function()
		openScreen(Summon, "summoned")
	end,
	heroes = function()
		openScreen(HeroesScreen, "teamDone")
	end,
} :: Hud.Callbacks)
hud.layer.Visible = false

------------------------------------------------------------ mensagens do servidor

local function note(text: string, good: boolean?)
	if visual.notices then
		Kit.toast(text, good)
	end
end

local function showFinish(w: Wave)
	local f = w.finish
	if not f then
		return
	end
	w.finish = nil
	view:onEvent(f, w.replay.battle)
	if f.type ~= "waveWin" then
		return
	end
	if f.levelUps > 0 then
		note(t("hud.levelUp", { n = save.player.level }), true)
	end
	if f.boss then
		note(t("hud.bossReward", { gems = f.reward.gems }), true)
	end
	for id in pairs(f.reward.items) do
		if not f.boss or id ~= Game.balance.rewards.bossItem then
			note(t("hud.item", { name = t(`item.{id}`) }))
		end
	end
end

local handlers: { [string]: (any) -> () } = {}

function handlers.state(data)
	local first = save == nil
	save = data
	for k, v in pairs(Visual.visualOf(save.settings)) do
		visual[k] = v
	end
	hud:setState(save)
	if open then
		open:refresh()
	end
	if first then
		control.auto = save.settings.autoUlt ~= false
		refreshControls()
		hud.layer.Visible = true
		loading.Visible = false
		hud:openIdle()
	end
end

function handlers.wave(info)
	for _, id in ipairs(info.nextHeroes) do
		Images.loadHero(id)
	end
	control.speed = info.speed
	control.paused = info.paused
	refreshControls()
	upcoming = {
		info = info,
		replay = Replay.new(info, Game.roster, Game.balance),
		tickF = 0,
		clockTick = 0,
		clockAt = os.clock(),
		finish = nil,
		waited = 0,
		started = false,
	}
end

-- A onda que o servidor está jogando agora (a tela pode ainda estar terminando a anterior)
local function live(): Wave?
	return upcoming or current
end

function handlers.waveEnd(data)
	local w = live()
	if w then
		w.finish = data
	end
end

function handlers.command(data)
	if data.kind == "auto" then
		control.auto = data.value
		refreshControls()
	end
	local w = live()
	if w then
		Replay.command(w.replay, data)
	end
end

function handlers.clock(data)
	control.speed = data.speed
	control.paused = data.paused
	refreshControls()
	local w = live()
	if w then
		w.clockTick = data.tick
		w.clockAt = os.clock()
	end
end

feed.OnClientEvent:Connect(function(kind: string, data: any)
	local h = handlers[kind]
	if h then
		h(data)
	end
end)

------------------------------------------------------------ quadro

-- Passo em que o servidor deve estar agora, menos o atraso do desenho
local function targetTick(w: Wave): number
	if control.paused then
		return w.clockTick
	end
	local rate = control.speed * TICKS
	return w.clockTick + (os.clock() - w.clockAt - DELAY) * rate
end

local function startUpcoming()
	local old = current
	if old then
		showFinish(old)
	end
	local w = upcoming :: Wave
	current = w
	upcoming = nil
	view:clearUnits() -- os números das unidades recomeçam a cada onda
	hud:setWave(w.info)
end

local function frame(dt: number)
	local nextWave = upcoming
	if nextWave then
		local old = current
		-- deixa a tela terminar a comemoração; se ela ficou muito para trás, troca assim mesmo
		if not old or Replay.isOver(old.replay) or os.clock() - nextWave.clockAt > 1 then
			startUpcoming()
		end
	end
	local w = current
	if not w then
		return
	end

	local r = w.replay
	local waiting = false
	if not w.started then
		w.waited += dt
		waiting = not view:isReady(r.battle) and w.waited < MAX_WAIT
		if not waiting then
			w.started = true
			view:onEvent({ type = "waveStart", wave = w.info.wave, boss = w.info.boss }, r.battle)
		end
	end

	local before = w.tickF
	if not waiting then
		local target = targetTick(w)
		local gap = target - w.tickF
		if gap > JUMP * TICKS * control.speed then
			w.tickF = target
			Replay.advance(r, math.floor(target), true)
			before = target
		else
			local rate = if control.paused then 0 else control.speed * TICKS
			-- anda no ritmo do relógio e corrige a diferença aos poucos, sem nunca voltar
			w.tickF += math.max(0, rate * dt + gap * math.min(1, dt * 3))
			Replay.advance(r, math.floor(w.tickF))
		end
		for _, ev in ipairs(Replay.drain(r)) do
			view:onEvent(ev, r.battle)
		end
		if r.phase == "outro" then
			showFinish(w)
		end
	end
	view:render(r, (w.tickF - before) * STEP, dt, waiting)
	hud:update(r.battle, view.real)
end

RunService.RenderStepped:Connect(function(dt)
	frame(math.min(dt, 0.1))
	if open then
		open:tick(math.min(dt, 0.1))
	end
end)

ask("ready", nil)
