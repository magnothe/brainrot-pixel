--!nonstrict
-- Tela cheia com toalha xadrez, título, abas e botão de fechar (Heróis, Bolsa, Loja, Missões).
local Images = require("./Images")
local Kit = require("./Kit")
local Stage = require("./Stage")
local Theme = require("./Theme")

local ScreenFrame = {}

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
	Kit.make("ImageLabel", {
		Size = UDim2.fromScale(1, 1),
		BackgroundTransparency = 1,
		Image = Images.get("ui_cloth"),
		ScaleType = Enum.ScaleType.Tile,
		TileSize = UDim2.fromOffset(64, 64),
		Parent = screen,
	})
	local head = Kit.panel(screen, 14, 12, 1188, 64)
	local left = math.max(0, Stage.topbarRight() - 25) -- os botões do Roblox ficam neste canto
	Kit.band(head, o.title, left, -8, 270, 58, 24)
	Kit.button(screen, "X", 1212, 12, 54, 64, "danger", o.onClose)
	local setTab = function(_: string) end
	if o.tabs then
		-- encolhe se não couber entre o título e as moedas
		local room = (ScreenFrame.HEAD_W - (o.right or 0) - left - 296) / #o.tabs - 4
		setTab = Kit.tabs(head, o.tabs, left + 290, 2, math.floor(math.min(o.tabWidth or 160, room)), 48, 17, o.onTab :: any)
	end
	return { screen = screen, head = head, setTab = setTab }
end

return ScreenFrame
