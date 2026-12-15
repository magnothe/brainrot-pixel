--!strict
-- Saves dos jogadores no DataStore. Só este módulo fala com o DataStore; o resto do jogo mexe na tabela em memória.
-- Um servidor por vez é o dono do save (trava com JobId), para ninguém duplicar itens trocando de servidor.
-- Se a leitura falhar, o jogador NÃO entra com um save novo: ele sairia por cima do progresso de verdade.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Daily = require(Shared.Core.Daily)
local Save = require(Shared.Core.Save)
local Skins = require(Shared.Core.Skins)
local Store = require(Shared.Core.Store)
local Story = require(Shared.Core.Story)
local Util = require(Shared.Core.Util)
local Brindes = require("./Brindes")
local Developers = require("./Developers")
local Gravacao = require("./Gravacao")

local STORE_NAME = "BrainrotPixel_v1"
local AUTOSAVE = 60 -- segundos
local LOCK_STALE = AUTOSAVE * 3 -- trava mais velha que isso é de um servidor que caiu
local LOCK_TRIES = 8
local LOCK_WAIT = 5
local MAX_TRIES = 5

local JOB = if game.JobId == "" then "studio" else game.JobId

local IS_STUDIO = RunService:IsStudio()

local PlayerData = {}

type Profile = {
	save: any,
	memoryOnly: boolean,
	saving: boolean,
	again: boolean,
	saved: boolean, -- a última gravação deu certo?
	released: boolean,
	paidRandomBlocked: boolean,
}
local profiles: { [Player]: Profile } = {}
local store: DataStore? = nil

local function keyOf(player: Player): string
	local recording = Gravacao[player.UserId] -- modo gravação: outro progresso, o de verdade fica intacto
	return if recording then `p_{player.UserId}_{recording}` else `p_{player.UserId}`
end

function PlayerData.now(): number
	return DateTime.now().UnixTimestampMillis
end

local function withRetry(tries: number, fn: () -> ()): (boolean, string?)
	local pause = 1
	local message = ""
	for i = 1, tries do
		local ok, err = pcall(fn)
		if ok then
			return true, nil
		end
		message = tostring(err)
		warn(`[PlayerData] tentativa {i}/{tries}: {message}`)
		if i < tries then
			task.wait(pause)
			pause = math.min(pause * 2, 16)
		end
	end
	return false, message
end

-- Dinheiro infinito é só de quem está em server/Developers. Vale o que está lá agora, não o que foi gravado.
local function markDeveloper(player: Player, save: any)
	save.endless = if Developers[player.UserId] and not Gravacao[player.UserId] then true else nil
	local gift = Brindes[player.UserId] -- passes e skins de teste (server/Brindes)
	if gift then
		local passes = Store.ensureStore(save).passes
		for _, id in ipairs(gift.passes) do
			passes[id] = true
		end
		if gift.skins then
			for _, def in ipairs(Skins.LIST) do
				if Skins.ready(def.id) then
					Skins.owned(save)[def.id] = true
				end
			end
		end
	end
end

local function newSave(player: Player): any
	local seed = Random.new():NextInteger(1, 4294967295)
	return Save.createNewSave(Game.balance, PlayerData.now(), seed)
end

-- Lê e trava o save. Devolve o registro, ou nil e o motivo.
local function claim(player: Player): (any?, string?)
	if not store then
		return nil, "store"
	end
	local ds = store
	for try = 1, LOCK_TRIES do
		local record: any = nil
		local busy = false
		local ok = withRetry(MAX_TRIES, function()
			record = nil
			busy = false
			ds:UpdateAsync(keyOf(player), function(old: any)
				local cur = old or {}
				local lock = cur.lock
				if lock and lock.job ~= JOB and os.time() - lock.time < LOCK_STALE then
					busy = true
					return nil -- outro servidor ainda está com o save: não grava nada
				end
				cur.lock = { job = JOB, time = os.time() }
				record = cur
				return cur
			end)
		end)
		if not ok then
			return nil, "store"
		end
		if not busy then
			return record, nil
		end
		if not player.Parent or try == LOCK_TRIES then
			break
		end
		task.wait(LOCK_WAIT)
	end
	return nil, "busy"
end

-- Grava. release = última gravação (solta a trava).
local function write(player: Player, profile: Profile, release: boolean): boolean
	if profile.memoryOnly or not store then
		return true
	end
	local ds = store
	local lost = false
	local ok = withRetry(if release then MAX_TRIES else 3, function()
		ds:UpdateAsync(keyOf(player), function(old: any)
			lost = false
			local lock = old and old.lock
			if lock and lock.job ~= JOB then
				lost = true
				return nil -- o save já é de outro servidor: gravar aqui apagaria o que foi feito lá
			end
			local save = profile.save
			save.idle.lastSeen = PlayerData.now()
			save.updatedAt = save.idle.lastSeen
			return { data = Util.deepCopy(save), lock = if release then nil else { job = JOB, time = os.time() } }
		end)
	end)
	if lost then
		profile.released = true
		profiles[player] = nil
		if player.Parent then
			player:Kick("Seu jogo foi aberto em outro servidor.")
		end
		return false
	end
	return ok
end

-- Grava agora e devolve se deu certo. Nunca há duas gravações ao mesmo tempo: um pedido no meio de outra
-- gravação espera e vai junto na seguinte.
function PlayerData.save(player: Player): boolean
	local p = profiles[player]
	if not p or p.released then
		return false
	end
	if p.saving then
		p.again = true
		while p.saving do
			task.wait()
		end
		return p.saved
	end
	p.saving = true
	repeat
		p.again = false
		p.saved = write(player, p, false)
	until not p.again or p.released
	p.saving = false
	return p.saved
end

function PlayerData.get(player: Player): any
	local p = profiles[player]
	return if p and not p.released then p.save else nil
end

-- Carrega o save do jogador. nil = não deu (o jogador já foi avisado e tirado do jogo).
function PlayerData.load(player: Player): any
	local record, reason = claim(player)
	local memoryOnly = false
	if not record then
		if IS_STUDIO and reason == "store" then
			warn("[PlayerData] Sem acesso ao DataStore no Studio: o progresso deste teste não será salvo.")
			record = {}
			memoryOnly = true
		else
			player:Kick(
				if reason == "busy"
					then "Seu progresso ainda está sendo salvo em outro servidor. Entre de novo em um minuto."
					else "Não foi possível carregar seu progresso. Tente entrar de novo."
			)
			return nil
		end
	end

	local save: any
	local data = (record :: any).data
	if data == nil then
		save = newSave(player)
	else
		local ok, result = pcall(Save.migrateSave, data, Game.balance, PlayerData.now())
		if not ok or not result or result.saveVersion > Save.SAVE_VERSION then
			-- save estragado ou de uma versão mais nova do jogo: não mexe nele
			warn(`[PlayerData] save de {player.UserId} não pôde ser aberto: {tostring(result)}`)
			player:Kick("Não foi possível abrir seu progresso. Tente entrar de novo mais tarde.")
			return nil
		end
		save = result
	end

	local profile: Profile = { save = save, memoryOnly = memoryOnly, saving = false, again = false, saved = false, released = false, paidRandomBlocked = true }
	if not player.Parent then -- saiu enquanto carregava
		if data ~= nil then
			profile.save = data
		end
		write(player, profile, true)
		return nil
	end
	markDeveloper(player, save)
	if save.levelPrize == nil then -- prêmio por nível chegou depois: quem já jogava conta a partir do nível de agora
		save.levelPrize = save.player.level
	end
	Save.accrueIdle(save, PlayerData.now(), Game.balance)
	profiles[player] = profile
	return save
end

-- Última gravação do jogador neste servidor
function PlayerData.release(player: Player)
	local p = profiles[player]
	if not p then
		return
	end
	if p.released then -- a saída do jogador e o fechamento do servidor chegam juntos: quem vem depois espera
		while profiles[player] == p do
			task.wait()
		end
		return
	end
	p.released = true
	while p.saving do
		task.wait()
	end
	write(player, p, true)
	profiles[player] = nil
end

-- Em alguns países não se pode vender nada que vire sorteio pago (Payments.join confere)
function PlayerData.paidRandomBlocked(player: Player): boolean
	local p = profiles[player]
	return p == nil or p.paidRandomBlocked
end

function PlayerData.setPaidRandomBlocked(player: Player, on: boolean)
	local p = profiles[player]
	if p then
		p.paidRandomBlocked = on
		p.save.paidRandomBlocked = on -- as contas do Core/Store também olham
	end
end

-- Apaga o progresso. O que foi comprado em Robux continua: passes, cartão e heróis pagos.
function PlayerData.reset(player: Player)
	local save = PlayerData.get(player)
	local store, event, gift = save.store, save.event, save.gift
	local fresh = newSave(player)
	table.clear(save)
	for k, v in pairs(fresh) do
		save[k] = v
	end
	save.store = store
	save.paidRandomBlocked = PlayerData.paidRandomBlocked(player)
	save.event = event -- recomeçar não dá outra chance no chefe desta hora
	save.gift = gift -- nem outro prêmio diário
	markDeveloper(player, save)
	Store.restoreHeroes(save, PlayerData.now())
end

-- O que o cliente pode ver. A semente e o estado do sorteio ficam de fora: com eles daria para prever a invocação.
function PlayerData.public(player: Player): any
	local save = PlayerData.get(player)
	local today = Daily.today(PlayerData.now())
	if Story.featureUnlocked(save, "missions", Game.story) then
		Daily.ensureMissions(save, today, Game.balance)
	end
	local seal = Daily.featuredSealHero(save, Game.roster, today, Game.balance)
	local gacha = table.clone(save.gacha)
	gacha.rng = nil
	local out = table.clone(save)
	out.seed = nil
	out.dailySeal = if seal then seal.id else "" -- o cliente não tem a semente para sortear
	out.paidRandomBlocked = PlayerData.paidRandomBlocked(player)
	out.gacha = gacha
	if save.store then
		out.store = table.clone(save.store)
		out.store.receipts = nil
	end
	return out
end

function PlayerData.init()
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore(STORE_NAME)
	end)
	if ok then
		store = result
	else
		warn(`[PlayerData] DataStore indisponível: {tostring(result)}`)
	end
end

function PlayerData.start()
	game:BindToClose(function()
		local left = 0
		for player in pairs(profiles) do
			left += 1
			task.spawn(function()
				PlayerData.release(player)
				left -= 1
			end)
		end
		local deadline = os.clock() + 25
		while left > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)

	-- cada jogador tem a sua hora de gravar, para não gravarem todos juntos
	local clock = 0
	while true do
		task.wait(1)
		clock += 1
		for _, player in ipairs(Players:GetPlayers()) do
			if profiles[player] and (clock + player.UserId) % AUTOSAVE == 0 then
				task.spawn(PlayerData.save, player)
			end
		end
	end
end

return PlayerData
