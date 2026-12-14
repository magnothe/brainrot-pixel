--!strict
-- Pedidos do jogador. Tudo o que chega aqui é conferido antes de mexer em qualquer coisa:
-- o cliente só pede, quem decide preço, recompensa e resultado é o servidor.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Game = require(Shared.Game)
local Gacha = require(Shared.Core.Gacha)
local Heroes = require(Shared.Core.Heroes)
local Roster = require(Shared.Core.Roster)
local Save = require(Shared.Core.Save)
local Store = require(Shared.Core.Store)
local Story = require(Shared.Core.Story)
local Variants = require(Shared.Core.Variants)
local PlayerData = require("./PlayerData")
local Session = require("./Session")

local Actions = {}

local RATE, BURST = 8, 16 -- pedidos por segundo e folga
local buckets: { [Player]: { tokens: number, last: number } } = {}

local function allow(player: Player): boolean
	local now = os.clock()
	local b = buckets[player]
	if not b then
		b = { tokens = BURST, last = now }
		buckets[player] = b
	end
	b.tokens = math.min(BURST, b.tokens + (now - b.last) * RATE)
	b.last = now
	if b.tokens < 1 then
		return false
	end
	b.tokens -= 1
	return true
end

-- Inteiro entre min e max, ou nil (recusa texto, NaN, infinito e quebrados)
local function int(v: unknown, min: number, max: number): number?
	if type(v) ~= "number" or v ~= v or v < min or v > max or v ~= math.floor(v) then
		return nil
	end
	return v
end

-- Tabela vinda do cliente, ou uma vazia (os campos são conferidos um a um)
local function fields(v: unknown): { [string]: unknown }
	return if type(v) == "table" then v :: any else {}
end

-- Id de um herói ligado que o jogador possui
local function ownedHero(save: any, id: unknown): string?
	if type(id) ~= "string" or not save.heroes[id] or not Roster.findHero(Game.roster, id) then
		return nil
	end
	return id
end

-- Mudou algo do save que a tela mostra (e talvez o time)
local function changed(player: Player)
	Session.refreshTeam(player)
	Session.sendState(player)
end

local handlers: { [string]: (Player, unknown) -> any } = {}

function handlers.ready(player)
	Session.begin(player)
	return { ok = true }
end

function handlers.pause(player, value)
	return { ok = type(value) == "boolean" and Session.setPaused(player, value :: boolean) }
end

function handlers.speed(player, value)
	local n = int(value, 1, 3)
	return { ok = n ~= nil and Session.setSpeed(player, n) }
end

function handlers.auto(player, value)
	return { ok = type(value) == "boolean" and Session.setAuto(player, value :: boolean) }
end

function handlers.ult(player, value)
	local slot = int(value, 0, Save.TEAM_SLOTS - 1)
	return { ok = slot ~= nil and Session.ult(player, slot) }
end

-- Baú de quando o jogador esteve fora. Os passes valem; o Turbo, não.
function handlers.collectIdle(player)
	local save = PlayerData.get(player)
	local pending = save.idle.pending
	if not pending then
		return { ok = false }
	end
	local r = Store.boostReward(save, pending, PlayerData.now(), true)
	pending.gold = r.gold
	pending.xp = r.xp
	local got = Save.collectIdle(save, Game.balance)
	Session.sendState(player)
	task.spawn(PlayerData.save, player)
	return { ok = true, gold = got.gold, xp = got.xp }
end

-- { banner, count, free, luck }: o sorteio e o preço são daqui
function handlers.summon(player, value)
	local v = fields(value)
	local banner = v.banner
	local count, luck = int(v.count, 1, 50), int(v.luck, 1, 100)
	if type(banner) ~= "string" or not table.find(Gacha.BANNERS, banner) or not count or not luck then
		return { ok = false }
	end
	local save = PlayerData.get(player)
	local r = Gacha.summon(save, { banner = banner, count = count, free = v.free == true, luck = luck }, {
		roster = Game.roster,
		manifestIds = Game.manifestIds,
		balance = Game.balance,
		now = PlayerData.now(),
	})
	if not r.ok then
		return { ok = false, reason = r.error }
	end
	changed(player)
	return { ok = true, results = r.results, stop = Gacha.shouldStopAuto(save, r.results, Game.balance, luck) }
end

-- { id, times }: gasta ouro e pergaminhos
function handlers.levelUp(player, value)
	local v = fields(value)
	local save = PlayerData.get(player)
	local id, times = ownedHero(save, v.id), int(v.times, 1, 1000)
	if not id or not times then
		return { ok = false }
	end
	local r = Heroes.levelUp(save, id, Game.balance, times)
	if r.levels > 0 then
		changed(player)
	end
	return { ok = r.levels > 0, level = save.heroes[id].level, reason = r.reason }
end

-- { team, slot, id }
function handlers.assignSlot(player, value)
	local v = fields(value)
	local save = PlayerData.get(player)
	local team, slot, id = int(v.team, 0, Save.TEAM_COUNT - 1), int(v.slot, 0, Save.TEAM_SLOTS - 1), ownedHero(save, v.id)
	if not team or not slot or not id or not Heroes.assignSlot(save, team, slot, id) then
		return { ok = false }
	end
	changed(player)
	return { ok = true }
end

-- { team, slot }
function handlers.clearSlot(player, value)
	local v = fields(value)
	local team, slot = int(v.team, 0, Save.TEAM_COUNT - 1), int(v.slot, 0, Save.TEAM_SLOTS - 1)
	if not team or not slot or not Heroes.clearSlot(PlayerData.get(player), team, slot) then
		return { ok = false }
	end
	changed(player)
	return { ok = true }
end

function handlers.useTeam(player, value)
	local team = int(value, 0, Save.TEAM_COUNT - 1)
	if not team or not Heroes.setActiveTeam(PlayerData.get(player), team) then
		return { ok = false }
	end
	changed(player)
	return { ok = true }
end

-- { id, variant }
function handlers.variant(player, value)
	local v = fields(value)
	local save = PlayerData.get(player)
	local id, variant = ownedHero(save, v.id), v.variant
	if not id or type(variant) ~= "string" or not Variants.equipVariant(save, id, variant) then
		return { ok = false }
	end
	changed(player)
	return { ok = true }
end

-- Fechou a invocação ("summoned") ou a tela de Heróis ("teamDone")
function handlers.tutorial(player, value)
	local save = PlayerData.get(player)
	if value ~= "teamDone" and (value ~= "summoned" or (save.stats.summons or 0) == 0) then
		return { ok = false }
	end
	local ok = Story.advanceTutorial(save, value :: string)
	if ok then
		Session.sendState(player)
	end
	return { ok = ok }
end

function Actions.init(action: RemoteFunction)
	action.OnServerInvoke = function(player: Player, name: unknown, value: unknown): any
		if not allow(player) then
			return { ok = false, reason = "rate" }
		end
		local handler = if type(name) == "string" then handlers[name] else nil
		if not handler then
			return { ok = false }
		end
		-- "ready" pode chegar antes de o save terminar de carregar
		local deadline = os.clock() + 60
		while not PlayerData.get(player) do
			if name ~= "ready" or not player.Parent or os.clock() > deadline then
				return { ok = false, reason = "loading" }
			end
			task.wait(0.2)
		end
		return handler(player, value)
	end
	Players.PlayerRemoving:Connect(function(player)
		buckets[player] = nil
	end)
end

return Actions
