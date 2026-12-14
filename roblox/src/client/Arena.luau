--!strict
-- Fundo da arena: a pintura original, cortada em pedaços, com 8 px de sobra para a tremida de tela.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Atlas = require(ReplicatedStorage:WaitForChild("Shared").Data.Atlas)
local Images = require("./Images")
local Kit = require("./Kit")
local Theme = require("./Theme")

local Arena = {}

function Arena.new(parent: Instance): Frame
	local f = Kit.frame(parent, -8, -4.5, 1296, 729, Theme.hex("7fb3d0"))
	f.Name = "Fundo"
	return f
end

function Arena.set(frame: Frame, scene: string)
	frame:ClearAllChildren()
	Images.loadScene(scene)
	local def = Atlas.scenes[scene]
	local k = 1296 / def.w
	for i, t in ipairs(def.tiles) do
		-- cada pedaço tem 1 px a mais de cada lado, igual ao do vizinho: eles se sobrepõem e não sobra emenda
		Kit.make("ImageLabel", {
			Position = UDim2.fromOffset((t[1] - 1) * k, (t[2] - 1) * k),
			Size = UDim2.fromOffset((t[3] + 2) * k, (t[4] + 2) * k),
			BackgroundTransparency = 1,
			Image = Images.get(`bg_{scene}_{i}`),
			Parent = frame,
		})
	end
end

return Arena
