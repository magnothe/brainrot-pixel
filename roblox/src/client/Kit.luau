--!strict
-- Peças de interface da web (painel, botão, texto com contorno, ícone, janela, avisos) em medidas do palco.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Icons = require(Shared.Data.Icons)
local Text = require(Shared.Text)
local Images = require("./Images")
local Stage = require("./Stage")
local Theme = require("./Theme")

local Kit = {}

type Props = { [string]: any }

-- Cria um objeto com as propriedades dadas. Parent por último, como manda o bom uso.
function Kit.make(class: string, props: Props): any
	local o: any = Instance.new(class :: any)
	if o:IsA("GuiObject") then
		o.BorderSizePixel = 0
	end
	local parent = props.Parent
	for k, v in pairs(props) do
		if k ~= "Parent" then
			o[k] = v
		end
	end
	o.Parent = parent
	return o
end

function Kit.frame(parent: Instance?, x: number, y: number, w: number, h: number, color: Color3?, transparency: number?): Frame
	return Kit.make("Frame", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(w, h),
		BackgroundColor3 = color or Theme.white,
		BackgroundTransparency = if color then transparency or 0 else 1,
		Parent = parent,
	})
end

-- Caixa com borda escura de b pixels. Devolve a caixa e o miolo.
function Kit.box(parent: Instance?, x: number, y: number, w: number, h: number, b: number, color: Color3, transparency: number?): (Frame, Frame)
	local outer = Kit.frame(parent, x, y, w, h, Theme.ink)
	local inner = Kit.frame(outer, b, b, w - b * 2, h - b * 2, color, transparency)
	return outer, inner
end

export type TextProps = {
	size: number?,
	color: Color3?,
	outline: number?,
	align: Enum.TextXAlignment?,
	bold: boolean?,
	wrap: boolean?,
}

function Kit.text(parent: Instance?, text: string, x: number, y: number, w: number, h: number, p: TextProps?): TextLabel
	local o = p or {} :: TextProps
	local label = Kit.make("TextLabel", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(w, h),
		BackgroundTransparency = 1,
		FontFace = if o.bold then Theme.fontBold else Theme.font,
		Text = text,
		TextSize = o.size or 16,
		TextColor3 = o.color or Theme.ink,
		TextXAlignment = o.align or Enum.TextXAlignment.Center,
		TextWrapped = o.wrap == true,
		Parent = parent,
	})
	if o.outline then
		Kit.outline(label, o.outline)
	end
	return label
end

function Kit.outline(label: Instance, thickness: number): UIStroke
	return Kit.make("UIStroke", {
		Color = Theme.ink,
		Thickness = thickness,
		LineJoinMode = Enum.LineJoinMode.Miter,
		Parent = label,
	})
end

-- Largura aproximada de um texto (a Silkscreen tem letras quase todas do mesmo tamanho)
function Kit.textWidth(text: string, size: number): number
	return math.ceil((utf8.len(text) or #text) * size * 0.66)
end

-- Maior tamanho de letra, até `size`, que cabe numa linha de largura w
function Kit.fit(text: string, size: number, w: number): number
	return math.min(size, math.floor(w / (math.max(1, utf8.len(text) or #text) * 0.66)))
end

-- Linhas que um texto com quebra ocupa numa largura w
function Kit.lines(text: string, size: number, w: number): number
	local n, cur = 1, 0
	for word in string.gmatch(text, "%S+") do
		local ww = Kit.textWidth(word, size)
		if cur > 0 and cur + size * 0.66 + ww > w then
			n += 1
			cur = ww
		else
			cur += (if cur > 0 then size * 0.66 else 0) + ww
		end
	end
	return n
end

-- Arco-íris dos Míticos. Mude o Offset para ele andar.
function Kit.rainbow(frame: GuiObject): UIGradient
	local keys = {}
	local n = #Theme.rainbow
	for i = 0, n do
		keys[i + 1] = ColorSequenceKeypoint.new(i / n, Theme.hex(Theme.rainbow[i % n + 1]))
	end
	frame.BackgroundColor3 = Theme.white
	return Kit.make("UIGradient", { Color = ColorSequence.new(keys), Parent = frame })
end

------------------------------------------------------------ ícones

local function cellOffset(i: number): Vector2
	return Vector2.new((i % Icons.cols) * Icons.cell, (i // Icons.cols) * Icons.cell)
end

function Kit.iconOffset(name: string): Vector2
	return cellOffset(Icons.names[name])
end

function Kit.icon(parent: Instance?, name: string, x: number, y: number, size: number): ImageLabel
	return Kit.make("ImageLabel", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(size, size),
		BackgroundTransparency = 1,
		Image = Images.get("ui_icons"),
		ImageRectOffset = Kit.iconOffset(name),
		ImageRectSize = Vector2.new(Icons.cell, Icons.cell),
		Parent = parent,
	})
end

-- Energia em forma de pizza (0 a 100)
function Kit.pizza(parent: Instance?, x: number, y: number, size: number): ImageLabel
	local label = Kit.make("ImageLabel", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(size, size),
		BackgroundTransparency = 1,
		Image = Images.get("ui_pizza"),
		ImageRectSize = Vector2.new(108, 108),
		Parent = parent,
	})
	Kit.setPizza(label, 0)
	return label
end

function Kit.setPizza(label: ImageLabel, energy: number)
	local q = math.floor(math.clamp(energy, 0, 100) / 2 + 0.5)
	label.ImageRectOffset = cellOffset(q) + Vector2.new(10, 10)
end

-- Estrelas da raridade (1 a 5), coloridas no Mítico. Devolve a largura.
function Kit.stars(parent: Instance?, x: number, y: number, rarity: string, size: number): number
	local n = table.find(Theme.rarityOrder, rarity) or 1
	for i = 1, n do
		Kit.icon(parent, if rarity == "Mitico" then `star{i}` else "star", x + (i - 1) * (size + 1), y, size)
	end
	return n * (size + 1)
end

-- Etiqueta com o nome da raridade. Devolve a etiqueta e a largura.
function Kit.rarityTag(parent: Instance?, x: number, y: number, rarity: string, w: number?): (Frame, number)
	local text = Text.t(`rarity.{rarity}`)
	local width = w or Kit.textWidth(text, 11) + 14
	local box, inner = Kit.box(parent, x, y, width, 20, 2, Theme.rarity[rarity])
	if rarity == "Mitico" then
		Kit.rainbow(inner)
	end
	Kit.text(inner, text, 0, 0, width - 4, 16, { size = 11, color = Theme.white, outline = 1 })
	return box, width
end

-- Barra de progresso. Devolve a função que muda o valor (0 a 1).
function Kit.bar(parent: Instance?, x: number, y: number, w: number, h: number, color: Color3): ((number) -> (), Frame)
	local outer = Kit.frame(parent, x, y, w, h, Theme.ink)
	Kit.frame(outer, 2, 2, w - 4, h - 4, Theme.hex("3b2418"))
	local fill = Kit.frame(outer, 2, 2, 0, h - 4, color)
	return function(p: number)
		fill.Size = UDim2.fromOffset((w - 4) * math.clamp(p, 0, 1), h - 4)
	end, fill
end

------------------------------------------------------------ botões

-- Área de toque por cima de qualquer desenho. Afunda 2 px enquanto está apertada.
function Kit.click(target: GuiObject, onClick: () -> ()): TextButton
	local button: TextButton = Kit.make("TextButton", {
		Size = UDim2.fromScale(1, 1),
		BackgroundTransparency = 1,
		Text = "",
		ZIndex = 50,
		Parent = target,
	})
	local home = target.Position
	local down = false
	local function set(on: boolean)
		if on == down then
			return
		end
		down = on
		if on then
			home = target.Position
		end
		target.Position = if on then home + UDim2.fromOffset(0, 2) else home
	end
	button.MouseButton1Down:Connect(function()
		set(true)
	end)
	button.MouseButton1Up:Connect(function()
		set(false)
	end)
	button.MouseLeave:Connect(function()
		set(false)
	end)
	button.Activated:Connect(onClick)
	return button
end

local VARIANTS: { [string]: { Color3 } } = {
	primary = { Theme.basil, Theme.basilDark },
	danger = { Theme.tomato, Theme.tomatoDark },
	neutral = { Theme.aqua, Theme.aquaDark },
	clay = { Theme.terracotta, Theme.hex("7c3219") },
	off = { Theme.hex("8d8377"), Theme.hex("5f574e") }, -- desligado
}

-- Botão de desenho animado: borda escura, brilho em cima e base mais escura
function Kit.button(parent: Instance?, text: string, x: number, y: number, w: number, h: number, variant: string, onClick: () -> (), icon: string?): Frame
	local c = VARIANTS[variant]
	local outer, inner = Kit.box(parent, x, y, w, h, 3, c[1])
	Kit.frame(inner, 0, h - 11, w - 6, 5, c[2])
	Kit.frame(inner, 0, 0, w - 6, 3, Theme.white, 0.65)
	if icon then
		local s = math.min(24, h - 14)
		local ix = if text == "" then (w - 6 - s) / 2 else 10
		Kit.icon(inner, icon, ix, (h - 10 - s) / 2, s)
	end
	if text ~= "" then
		local left = if icon then 34 else 0
		local size = Kit.fit(text, if h < 36 then 13 else 17, w - 12 - left)
		Kit.text(inner, text, left, 0, w - 6 - left, h - 10, { size = size, color = Theme.white, outline = 1.5 })
	end
	if variant ~= "off" then
		Kit.click(outer, onClick)
	end
	return outer
end

-- Abas lado a lado. Devolve a função que marca a ativa.
function Kit.tabs(parent: Instance?, items: { { id: string, text: string } }, x: number, y: number, w: number, h: number, size: number, onPick: (string) -> ()): (string) -> ()
	local all: { [string]: any } = {}
	for i, it in ipairs(items) do
		local outer = Kit.frame(parent, x + (i - 1) * (w + 4), y, w, h, Theme.ink)
		local inner = Kit.frame(outer, 3, 3, w - 6, h - 3, Theme.creamDark)
		local edge = Kit.frame(inner, 0, h - 7, w - 6, 4, Theme.creamDeep)
		local label = Kit.text(inner, it.text, 0, 0, w - 6, h - 5, { size = Kit.fit(it.text, size, w - 10) })
		local stroke = Kit.outline(label, 1.5)
		Kit.click(outer, function()
			onPick(it.id)
		end)
		all[it.id] = { inner = inner, edge = edge, label = label, stroke = stroke }
	end
	return function(active: string)
		for id, tab in pairs(all) do
			local on = id == active
			tab.inner.BackgroundColor3 = if on then Theme.terracotta else Theme.creamDark
			tab.edge.Visible = not on
			tab.label.TextColor3 = if on then Theme.white else Theme.inkSoft
			tab.stroke.Enabled = on
		end
	end
end

-- Área com rolagem. Devolve a área e a função que define a altura do conteúdo.
function Kit.scroll(parent: Instance?, x: number, y: number, w: number, h: number): (ScrollingFrame, (number) -> ())
	local area = Kit.make("ScrollingFrame", {
		Position = UDim2.fromOffset(x, y),
		Size = UDim2.fromOffset(w, h),
		BackgroundTransparency = 1,
		ScrollBarThickness = 8,
		ScrollBarImageColor3 = Theme.terracotta,
		ScrollingDirection = Enum.ScrollingDirection.Y,
		ElasticBehavior = Enum.ElasticBehavior.Never,
		CanvasSize = UDim2.new(),
		Parent = parent,
	})
	return area, function(content: number)
		area.CanvasSize = UDim2.fromScale(0, content / h) -- proporção da área: não depende da escala do palco
	end
end

-- Painel de pergaminho com borda terracota. Devolve o miolo, com 8 px de respiro.
function Kit.panel(parent: Instance?, x: number, y: number, w: number, h: number): Frame
	Kit.frame(parent, x, y + 4, w, h, Theme.ink, 0.45)
	local outer = Kit.frame(parent, x, y, w, h, Theme.terracotta)
	local cream = Kit.frame(outer, 3, 3, w - 6, h - 6, Theme.cream)
	Kit.frame(cream, 0, h - 9, w - 6, 3, Theme.hex("78461e"), 0.82)
	return Kit.frame(cream, 8, 8, w - 22, h - 22)
end

-- Campo de escolha: mostra a opção atual e abre a lista por cima de tudo (em `root`)
function Kit.select(root: GuiObject, parent: Instance, x: number, y: number, w: number, options: { { id: string, text: string } }, onPick: (string) -> ())
	local box, inner = Kit.box(parent, x, y, w, 34, 3, Theme.hex("fff6e0"))
	local label = Kit.text(inner, options[1].text, 6, 0, w - 28, 28, { size = 11, align = Enum.TextXAlignment.Left })
	label.TextTruncate = Enum.TextTruncate.AtEnd
	Kit.text(inner, "v", w - 24, 0, 14, 28, { size = 12, color = Theme.terracotta })
	Kit.click(box, function()
		local veil = Kit.make("TextButton", {
			Size = UDim2.fromScale(1, 1),
			BackgroundTransparency = 1,
			Text = "",
			ZIndex = 600,
			Parent = root,
		})
		local at = (box.AbsolutePosition - root.AbsolutePosition) / Stage.scale
		local list = Kit.frame(veil, at.X, at.Y + 34, w, #options * 28 + 6, Theme.ink)
		for i, o in ipairs(options) do
			local row = Kit.frame(list, 3, 3 + (i - 1) * 28, w - 6, 27, if o.text == label.Text then Theme.hex("ffd36a") else Theme.cream)
			Kit.text(row, o.text, 6, 0, w - 14, 27, { size = 11, align = Enum.TextXAlignment.Left })
			Kit.click(row, function()
				label.Text = o.text
				veil:Destroy()
				onPick(o.id)
			end)
		end
		veil.Activated:Connect(function()
			veil:Destroy()
		end)
	end)
end

------------------------------------------------------------ janela

-- Janela com a faixa tricolor. Devolve o corpo (w × h) e a função de fechar.
function Kit.modal(root: GuiObject, title: string, w: number, h: number, onClose: (() -> ())?): (Frame, () -> ())
	local veil = Kit.make("TextButton", { -- TextButton para o toque não passar para o jogo atrás
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Theme.hex("180a06"),
		BackgroundTransparency = 0.38,
		AutoButtonColor = false,
		Text = "",
		ZIndex = 500,
		Parent = root,
	})
	local band = 43
	local frameW, frameH = w + 34, h + band + 34
	local x, y = (1280 - frameW) // 2, (720 - frameH) // 2
	Kit.frame(veil, x, y + 4, frameW, frameH, Theme.ink, 0.45)
	local panel = Kit.frame(veil, x, y, frameW, frameH, Theme.terracotta)
	local body = Kit.frame(panel, 3, 3, frameW - 6, frameH - 6, Theme.cream)
	for i = 1, 3 do
		local x0 = (frameW - 6) * (i - 1) // 3
		Kit.frame(body, x0, 0, (frameW - 6) * i // 3 - x0, 40, Theme.flag[i])
	end
	Kit.frame(body, 0, 40, frameW - 6, 3, Theme.ink)
	Kit.text(body, string.upper(title), 0, 0, frameW - 6, 40, { size = 22, color = Theme.white, outline = 2, bold = true })
	local content = Kit.frame(body, 14, band + 14, w, h)

	local function close()
		veil:Destroy()
		if onClose then
			onClose()
		end
	end
	Kit.button(body, "X", frameW - 48, 5, 34, 31, "danger", close)
	return content, close
end

------------------------------------------------------------ avisos

local toastList: Frame? = nil

function Kit.initToasts(root: GuiObject)
	local list = Kit.frame(root, 0, 120, 1280, 300)
	list.ZIndex = 900
	Kit.make("UIListLayout", {
		HorizontalAlignment = Enum.HorizontalAlignment.Center,
		Padding = UDim.new(0, 6),
		Parent = list,
	})
	toastList = list
end

function Kit.toast(text: string, good: boolean?)
	local list = toastList
	if not list then
		return
	end
	local all = {}
	for _, c in ipairs(list:GetChildren()) do
		if c:IsA("CanvasGroup") then
			table.insert(all, c)
		end
	end
	if #all >= 4 then
		all[1]:Destroy()
	end
	local group = Kit.make("CanvasGroup", {
		AutomaticSize = Enum.AutomaticSize.X,
		Size = UDim2.fromOffset(0, 36),
		BackgroundColor3 = Theme.hex("1e0e08"),
		BackgroundTransparency = 0.12,
		GroupTransparency = 1,
		Parent = list,
	})
	Kit.make("UIPadding", { PaddingLeft = UDim.new(0, 16), PaddingRight = UDim.new(0, 16), Parent = group })
	local label = Kit.text(group, text, 0, 0, 0, 36, { size = 16, color = if good then Theme.gold else Theme.white })
	label.AutomaticSize = Enum.AutomaticSize.X
	TweenService:Create(group, TweenInfo.new(0.2), { GroupTransparency = 0 }):Play()
	task.delay(1.9, function()
		if group.Parent then
			TweenService:Create(group, TweenInfo.new(0.4), { GroupTransparency = 1 }):Play()
			task.wait(0.4)
			group:Destroy()
		end
	end)
end

return Kit
