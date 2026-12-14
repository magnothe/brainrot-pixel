--!strict
-- Entrada única do servidor: monta tudo e só depois liga.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Net = require(ReplicatedStorage:WaitForChild("Shared").Net)
local Actions = require("./Actions")
local BossEvent = require("./BossEvent")
local Payments = require("./Payments")
local PlayerData = require("./PlayerData")
local Session = require("./Session")

Players.CharacterAutoLoads = false -- o jogo é todo em 2D: ninguém precisa de boneco

local action, feed = Net.create()
PlayerData.init()
Session.init(feed)
Actions.init(action)
Payments.init()

local function onPlayer(player: Player)
	if PlayerData.load(player) then
		Payments.join(player)
	end
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayer, player)
end
Players.PlayerRemoving:Connect(function(player)
	BossEvent.leave(player)
	Session.stop(player)
	PlayerData.release(player)
end)

Session.start()
task.spawn(BossEvent.start)
task.spawn(PlayerData.start)
