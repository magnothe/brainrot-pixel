--!strict
-- Fundo da arena: a pintura original, cortada em pedaços, com 8 px de sobra para a tremida de tela.
-- A pintura é uma só e nunca deforma: cresce por igual até cobrir a tela inteira, e o que passar da borda fica de fora.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Atlas = require(ReplicatedStorage:WaitForChild("Shared").Data.Atlas)
local Images = require("./Images")
local Kit = require("./Kit")
local Stage = require("./Stage")
local Theme = require("./Theme")

local Arena = {}

local W, H = 1296, 729
local GROUND = 400 -- altura em que o chão começa: ela fica parada ao ampliar, e os heróis seguem pisando no chão
-- No mapa-múndi os capítulos ficam em cima das ilhas: ampliar esconderia alguns. Ele fica inteiro, e o mar continua.
local SEA: { [string]: Color3 } = { worldmap = Theme.hex("4691b8") }

local function place(frame: Frame)
	local fx, fy = Stage.fillX, Stage.fillY
	local zoom = math.max(1, 1 + 2 * fx / Stage.WIDTH, 1 + 2 * fy / Stage.HEIGHT)
	if SEA[frame:GetAttribute("Scene") :: any] then
		zoom = 1
	end
	local ground = GROUND
	if zoom > 1 then -- em tela alta não pode faltar pintura em cima nem embaixo
		local least = fy / (zoom - 1)
		ground = math.clamp(GROUND, least, math.max(least, Stage.HEIGHT - least))
	end
	frame.Position = UDim2.fromOffset(640 - W / 2 * zoom, ground - (ground + 4.5) * zoom)
	frame.Size = UDim2.fromOffset(W * zoom, H * zoom)
end

function Arena.new(parent: Instance): Frame
	local f = Kit.frame(parent, 0, 0, W, H, Theme.hex("7fb3d0"))
	f.Name = "Fundo"
	place(f)
	return f
end

function Arena.set(frame: Frame, scene: string)
	frame:ClearAllChildren()
	frame:SetAttribute("Scene", scene)
	place(frame)
	Images.loadScene(scene)
	local sea = SEA[scene]
	if sea then
		Kit.make("Frame", { Position = UDim2.fromScale(-3, -3), Size = UDim2.fromScale(7, 7), BackgroundColor3 = sea, ZIndex = 0, Parent = frame })
	end
	local def = Atlas.scenes[scene]
	for i, t in ipairs(def.tiles) do
		-- cada pedaço tem 1 px a mais de cada lado, igual ao do vizinho: eles se sobrepõem e não sobra emenda
		Kit.make("ImageLabel", {
			Position = UDim2.fromScale((t[1] - 1) / def.w, (t[2] - 1) / def.h),
			Size = UDim2.fromScale((t[3] + 2) / def.w, (t[4] + 2) / def.h),
			BackgroundTransparency = 1,
			Image = Images.get(`bg_{scene}_{i}`),
			Parent = frame,
		})
	end
end

-- A tela mudou de tamanho: ajusta os cenários que estiverem abertos
Stage.changed.Event:Connect(function()
	local root = Stage.root
	for _, o in ipairs(if root then root:GetDescendants() else {}) do
		if o.Name == "Fundo" and o:IsA("Frame") then
			place(o)
		end
	end
end)

return Arena
