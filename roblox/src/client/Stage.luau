--!strict
-- Palco de 1280×720, igual ao da web: tudo é desenhado nessas medidas e o palco inteiro cresce ou encolhe para
-- caber na tela.
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local StarterGui = game:GetService("StarterGui")

local Theme = require("./Theme")

local Stage = {}

Stage.WIDTH = 1280
Stage.HEIGHT = 720

Stage.root = nil :: Frame?
Stage.scale = 1
Stage.changed = Instance.new("BindableEvent")

-- Primeiro x livre (em medidas do palco) depois dos botões do próprio Roblox, no canto de cima
function Stage.topbarRight(): number
	local root = Stage.root
	if not root then
		return 0
	end
	local free = GuiService.TopbarInset
	if root.AbsolutePosition.Y >= free.Max.Y then
		return 0 -- o palco começa abaixo da barra
	end
	return math.max(0, (free.Min.X - root.AbsolutePosition.X) / Stage.scale)
end

local function screen(name: string, order: number, insets: Enum.ScreenInsets): ScreenGui
	local gui = Instance.new("ScreenGui")
	gui.Name = name
	gui.ResetOnSpawn = false
	gui.DisplayOrder = order
	gui.ScreenInsets = insets
	gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
	gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui")
	return gui
end

function Stage.init(): Frame
	local back = Instance.new("Frame")
	back.Size = UDim2.fromScale(1, 1)
	back.BorderSizePixel = 0
	back.BackgroundColor3 = Theme.back
	back.Parent = screen("Fundo", 0, Enum.ScreenInsets.None)

	local gui = screen("Jogo", 1, Enum.ScreenInsets.DeviceSafeInsets)
	local root = Instance.new("Frame")
	root.Name = "Palco"
	root.AnchorPoint = Vector2.new(0.5, 0.5)
	root.Position = UDim2.fromScale(0.5, 0.5)
	root.Size = UDim2.fromOffset(Stage.WIDTH, Stage.HEIGHT)
	root.BackgroundTransparency = 1
	root.ClipsDescendants = true
	root.Parent = gui
	local uiScale = Instance.new("UIScale")
	uiScale.Parent = root
	Stage.root = root

	local function fit()
		local size = gui.AbsoluteSize
		if size.X < 1 or size.Y < 1 then
			return
		end
		Stage.scale = math.min(size.X / Stage.WIDTH, size.Y / Stage.HEIGHT)
		uiScale.Scale = Stage.scale
		Stage.changed:Fire()
	end
	gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
	GuiService:GetPropertyChangedSignal("TopbarInset"):Connect(fit)
	fit()

	for _, kind in ipairs({ Enum.CoreGuiType.Health, Enum.CoreGuiType.Backpack, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.PlayerList }) do
		pcall(StarterGui.SetCoreGuiEnabled, StarterGui, kind, false)
	end
	GuiService.TouchControlsEnabled = false -- sem boneco: nada de direcional e botão de pulo no celular
	-- a janela do chat abriria por cima do HUD; fica fechada, e o botão dela continua na barra
	task.spawn(function()
		for _ = 1, 10 do
			if pcall(StarterGui.SetCore, StarterGui, "ChatActive", false) then
				return
			end
			task.wait(1)
		end
	end)
	return root
end

return Stage
