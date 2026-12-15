--!strict
-- Compras em Robux. Só aqui se fala com o MarketplaceService; o que cada produto entrega está em Core/Store.
-- Um produto só é dado como entregue depois que o save foi gravado: se algo falhar, o Roblox manda o recibo de novo.
local MarketplaceService = game:GetService("MarketplaceService")
local PolicyService = game:GetService("PolicyService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local RobuxIds = require(Shared.Data.RobuxIds)
local Daily = require(Shared.Core.Daily)
local Skins = require(Shared.Core.Skins)
local Store = require(Shared.Core.Store)
local Util = require(Shared.Core.Util)
local PlayerData = require("./PlayerData")
local Session = require("./Session")

local Payments = {}

local IS_STUDIO = RunService:IsStudio()
local LOAD_WAIT = 60 -- segundos esperando o save abrir para entregar uma compra
local PASS_TRIES, PASS_WAIT = 8, 3 -- a resposta "não tem o passe" fica guardada no Roblox por alguns segundos

local offerOf: { [number]: any } = {} -- id do Roblox → oferta
for _, p in ipairs(Store.ROBUX) do
	local id = RobuxIds[p.id] or 0
	if id > 0 then
		offerOf[id] = p
	end
end

-- Entrega na memória e avisa o jogador. true = entregue agora ou antes.
local function deliver(player: Player, offer: any, receiptId: string): boolean
	local save = PlayerData.get(player)
	if not save then
		return false
	end
	local r = Store.grantRobux(save, offer.id, receiptId, PlayerData.now())
	if r.ok and not r.duplicate then
		if offer.id == "vip" or string.sub(offer.id, 1, 5) == "speed" then
			Session.setSpeed(player, Store.maxSpeed(save))
		end
		Session.refreshTeam(player)
		Session.sendState(player)
		Session.notify(player, "bought", { id = offer.id })
	end
	return r.ok
end

-- Abre a janela oficial de compra. No Studio, sem os produtos criados, entrega de graça para testar.
function Payments.prompt(player: Player, offerId: string): any
	local save = PlayerData.get(player)
	local offer = Util.findId(Store.robuxOffers(save), offerId)
	if not offer or offer.owned or (PlayerData.paidRandomBlocked(player) and Store.feedsSummon(offer)) then
		return { ok = false }
	end
	if offer.skin and not Skins.canBuy(save, offer.skinId) then
		return { ok = false, reason = "noHero" }
	end
	if offer.promo and not Skins.isDaily(offer.skinId, Daily.today(PlayerData.now())) then
		return { ok = false, reason = "promoOver" } -- a oferta do dia já trocou
	end
	local id = RobuxIds[offerId] or 0
	if id == 0 then
		if IS_STUDIO then
			return { ok = deliver(player, offer, `teste_{PlayerData.now()}`) }
		end
		return { ok = false, reason = "notReady" }
	end
	if offer.type == "pass" then
		MarketplaceService:PromptGamePassPurchase(player, id)
	else
		MarketplaceService:PromptProductPurchase(player, id)
	end
	return { ok = true }
end

local function ownsPass(player: Player, id: number): boolean
	local ok, owns = pcall(function()
		return MarketplaceService:UserOwnsGamePassAsync(player.UserId, id)
	end)
	return ok and owns == true
end

-- Entrou no jogo: confere o que a lei do país do jogador permite e os passes que ele já tem
function Payments.join(player: Player)
	local ok, policy = pcall(function()
		return PolicyService:GetPolicyInfoForPlayerAsync(player)
	end)
	-- sem resposta, vale o lado seguro: não vende gemas, que podem virar sorteio
	PlayerData.setPaidRandomBlocked(player, not ok or policy.ArePaidRandomItemsRestricted == true)
	for id, offer in pairs(offerOf) do
		if offer.type == "pass" then
			local save = PlayerData.get(player)
			if save and not Store.ensureStore(save).passes[offer.pass] and ownsPass(player, id) then
				deliver(player, offer, `pass_{id}`)
			end
		end
	end
	Session.sendState(player)
end

function Payments.init()
	MarketplaceService.ProcessReceipt = function(info: any): Enum.ProductPurchaseDecision
		local later = Enum.ProductPurchaseDecision.NotProcessedYet
		local player = game:GetService("Players"):GetPlayerByUserId(info.PlayerId)
		local offer = offerOf[info.ProductId]
		if not player or not offer then
			return later
		end
		-- compra pendente chega logo que o jogador entra; recusada aqui, o Roblox só tentaria de novo na próxima visita
		local deadline = os.clock() + LOAD_WAIT
		while not PlayerData.get(player) and player.Parent and os.clock() < deadline do
			task.wait(0.5)
		end
		if not deliver(player, offer, info.PurchaseId) or not PlayerData.save(player) then
			return later
		end
		return Enum.ProductPurchaseDecision.PurchaseGranted
	end

	MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player: Player, id: number, bought: boolean)
		local offer = offerOf[id]
		if not bought or not offer then
			return
		end
		-- o aviso pode ser forjado pelo cliente: quem confirma é o Roblox
		for _ = 1, PASS_TRIES do
			if not PlayerData.get(player) then
				return
			end
			if ownsPass(player, id) then
				deliver(player, offer, `pass_{id}`)
				PlayerData.save(player)
				return
			end
			task.wait(PASS_WAIT)
		end
	end)
end

return Payments
