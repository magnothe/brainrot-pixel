--!nonstrict
-- Caminho da História no cliente: qual tela, diálogo ou resultado aparece, e os pedidos ao servidor.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Story = require(Shared.Core.Story)
local Text = require(Shared.Text)
local Dialogue = require("./Dialogue")
local Kit = require("./Kit")
local StoryScreens = require("./StoryScreens")

local t = Text.t
local RESULT_DELAY = 1.5 -- comemoração antes do resultado

local StoryFlow = {}
StoryFlow.__index = StoryFlow

-- ctx = { root, visual, save = () → save, ask, openTeam, onCover(um mapa cobre a tela?) }
function StoryFlow.new(ctx: any): any
	local self: any = setmetatable({}, StoryFlow)
	self.ctx = ctx
	self.time = 0
	self.screen = nil -- mapa ou janela aberta
	self.dialog = nil
	self.over = nil -- janela de resultado
	self.token = 0 -- muda a cada fase iniciada ou deixada: cancela o resultado atrasado da anterior
	return self
end

function StoryFlow:isOpen(): boolean
	return self.screen ~= nil or self.dialog ~= nil or self.over ~= nil
end

-- Troca o mapa aberto (nil = volta para a batalha)
function StoryFlow:show(screen: any)
	local old = self.screen
	self.screen = screen
	self.time = 0
	if old then
		old.close()
	end
	self.ctx.onCover(screen ~= nil)
end

------------------------------------------------------------ telas

function StoryFlow:openPlay()
	if self:isOpen() then
		return
	end
	local function closed()
		self.screen = nil
	end
	self.time = 0
	self.screen = StoryScreens.play(self.ctx.root, self.ctx.save(), {
		infinite = closed,
		close = closed,
		story = function()
			closed()
			self:openWorld()
		end,
	})
end

function StoryFlow:openWorld(cycle: number?)
	self:show(StoryScreens.world(self.ctx.root, self.ctx.save(), cycle, {
		pick = function(id: number)
			self:openChapter(id)
		end,
		back = function()
			self:show(nil)
		end,
	}))
end

function StoryFlow:openChapter(id: number)
	self:show(StoryScreens.chapter(self.ctx.root, self.ctx.save, id, {
		back = function()
			self:openWorld(Story.chapterCycle(Game.story, id))
		end,
		team = self.ctx.openTeam,
		home = function()
			self:home()
		end,
		fight = function(stage: number)
			self:start(id, stage)
		end,
	}))
end

------------------------------------------------------------ fases

-- Mostra o diálogo (se houver um não visto) e depois segue
function StoryFlow:talk(chapterId: number, stage: number, when: string, after: () -> ())
	local key = Story.dialogFor(self.ctx.save(), Story.chapterById(Game.story, chapterId), stage, when)
	if not key then
		after()
		return
	end
	self.dialog = Dialogue.open(self.ctx.root, key, function()
		self.dialog = nil
		task.spawn(self.ctx.ask, "dialogSeen", key)
		after()
	end)
end

function StoryFlow:start(chapterId: number, stage: number)
	if self.busy then
		return
	end
	self.busy = true
	self:talk(chapterId, stage, "before", function()
		local r = self.ctx.ask("startStage", { chapter = chapterId, stage = stage })
		self.busy = false
		if r.ok then
			self.token += 1
			self:show(nil)
		elseif not self.screen then -- falhou a partir do resultado: não deixa o jogador preso
			self:leave(chapterId)
		end
	end)
end

-- Sai da fase e abre o mapa do capítulo; a luta do Infinito continua de onde parou
function StoryFlow:leave(chapterId: number)
	self.token += 1
	self:openChapter(chapterId)
	self.ctx.ask("leaveStory", nil)
end

-- Sai da História de vez (fase, mapa ou resultado) e volta para a luta do Infinito
function StoryFlow:home()
	self.token += 1
	self:show(nil)
	self.ctx.ask("leaveStory", nil)
end

function StoryFlow:confirmLeave(chapterId: number)
	if self:isOpen() then
		return
	end
	local body, close = Kit.modal(self.ctx.root, t("story.leave"), 460, 110, function()
		self.screen = nil
	end)
	self.screen = { tick = function() end, close = close }
	Kit.text(body, t("story.leaveConfirm"), 0, 0, 460, 44, { size = 15, wrap = true })
	Kit.button(body, t("common.cancel"), 0, 62, 140, 46, "neutral", close)
	Kit.button(body, t("story.toMap"), 150, 62, 140, 46, "danger", function()
		close()
		self:leave(chapterId)
	end)
	Kit.button(body, t("story.toInfinite"), 300, 62, 160, 46, "danger", function()
		close()
		self:home()
	end)
end

function StoryFlow:showResult(data: any)
	local chapter, stage, win = data.chapter, data.stage, data.type == "stageWin"
	local function act(fn: () -> ()): () -> ()
		return function()
			self.over = nil
			fn()
		end
	end
	local function onNext()
		if stage < Story.STAGES_PER_CHAPTER then
			self:start(chapter, stage + 1)
		else
			self:leave(chapter + 1)
		end
	end
	self.time = 0
	self.over = StoryScreens.result(self.ctx.root, { win = win, chapter = chapter, stage = stage, reward = data.reward }, {
		home = act(function()
			self:home()
		end),
		map = act(function()
			self:leave(chapter)
		end),
		retry = act(function()
			self:start(chapter, stage)
		end),
		next = if win then act(onNext) else nil,
		autoNext = {
			get = function(): boolean
				if self.autoPref ~= nil then
					return self.autoPref
				end
				return self.ctx.save().settings.storyAuto ~= false
			end,
			set = function(on: boolean)
				self.autoPref = on
				task.spawn(self.ctx.ask, "storyAuto", on)
			end,
		},
	})
end

-- A fase acabou na tela: espera a comemoração, conta a história e abre o resultado
function StoryFlow:finished(data: any)
	local token = self.token
	task.delay(RESULT_DELAY, function()
		if token ~= self.token then
			return
		end
		if self.screen then
			self.screen.close() -- a pergunta de sair ainda estava aberta
		end
		if data.type == "stageWin" then
			self:talk(data.chapter, data.stage, "after", function()
				self:showResult(data)
			end)
		else
			self:showResult(data)
		end
	end)
end

------------------------------------------------------------ quadro

function StoryFlow:refresh()
	if self.screen and self.screen.refresh then
		self.screen.refresh()
	end
end

function StoryFlow:tick(dt: number)
	local motion = self.ctx.visual.motion
	self.time += dt
	if self.dialog then
		self.dialog.tick(dt, motion)
	end
	if self.over then
		self.over.tick(self.time)
	elseif self.screen then
		self.screen.tick(self.time, motion)
	end
end

return StoryFlow
