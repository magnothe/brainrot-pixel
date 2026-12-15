--!nonstrict
-- Tela cheia com toalha xadrez, título, abas e botão de fechar (Heróis, Bolsa, Loja, Missões).
local Images = require("./Images")
local Kit = require("./Kit")
local Stage = require("./Stage")
local Theme = require("./Theme")

local ScreenFrame = {}
local hex = Theme.hex

ScreenFrame.TOP = 86 -- começo do conteúdo
ScreenFrame.HEAD_W = 1166 -- largura útil do topo

export type Options = {
	title: string,
	tabs: { { id: string, text: string } }?,
	tabWidth: number?,
	right: number?, -- largura ocupada no canto direito (moedas)
	onTab: ((string) -> ())?,
	onClose: () -> (),
}

-- Devolve { screen, head, setTab }
function ScreenFrame.new(root: Instance, o: Options): any
	local screen = Kit.veil(root, 400, Theme.back, 0)
	Stage.fill(Kit.make("ImageLabel", {
		BackgroundTransparency = 1,
		ZIndex = -9,
		Image = Images.get("ui_cloth"),
		ScaleType = Enum.ScaleType.Tile,
		TileSize = UDim2.fromOffset(64, 64),
		Parent = screen,
	}))
	-- a toalha escurece nas bordas, para o papel saltar
	local dark = Stage.fill(Kit.frame(screen, 0, 0, 1280, 720, hex("16060c"), 0))
	dark.ZIndex = -8
	Kit.make("UIGradient", {
		Rotation = 90,
		Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.25), NumberSequenceKeypoint.new(0.5, 0.8), NumberSequenceKeypoint.new(1, 0.25) }),
		Parent = dark,
	})
	local head = Kit.panel(screen, 14, 12, 1188, 64)
	local left = math.max(0, Stage.topbarRight() - 25) -- os botões do Roblox ficam neste canto
	Kit.band(head, o.title, left - 14, -14, 296, 68, 24)
	Kit.button(screen, "X", 1208, 12, 60, 64, "danger", o.onClose)
	local setTab = function(_: string) end
	if o.tabs then
		-- encolhe se não couber entre o título e as moedas
		local room = (ScreenFrame.HEAD_W - (o.right or 0) - left - 296) / #o.tabs - 4
		setTab = Kit.tabs(head, o.tabs, left + 290, 2, math.floor(math.min(o.tabWidth or 160, room)), 48, 17, o.onTab :: any)
	end
	return { screen = screen, head = head, setTab = setTab }
end

return ScreenFrame
