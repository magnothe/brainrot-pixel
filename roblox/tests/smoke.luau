-- Liga o servidor e o cliente num Roblox de mentira (Instances do Lune, relógio e DataStore falsos).
-- Pega erro de execução e propriedade que não existe; não substitui o teste no Studio.
-- Uso (dentro de roblox/):  .tools/lune run tests/smoke [pasta para salvar as telas]
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local serde = require("@lune/serde")
local rbx = require("@lune/roblox")

local OUT = process.args[1]
local clock = 1000
local problems = {}
local function check(name: string, ok: any, extra: any?)
	print(`{if ok then "ok  " else "ERRO"} {name}{if extra and not ok then `: {extra}` else ""}`)
	if not ok then
		table.insert(problems, name)
	end
end

------------------------------------------------------------ relógio e tarefas
local queue = {}
local function resume(co, ...)
	local ok, err = coroutine.resume(co, ...)
	if not ok then
		check("tarefa sem erro", false, tostring(err))
	end
end
local fakeTask = {}
function fakeTask.spawn(f, ...)
	local co = if type(f) == "thread" then f else coroutine.create(f)
	resume(co, ...)
	return co
end
function fakeTask.delay(s, f, ...)
	local args = table.pack(...)
	table.insert(queue, { at = clock + s, co = coroutine.create(f), args = args })
end
function fakeTask.wait(s)
	table.insert(queue, { at = clock + (s or 1 / 60), co = coroutine.running(), args = table.pack(s or 1 / 60) })
	return coroutine.yield()
end
local function runQueue()
	local due, later = {}, {}
	for _, q in ipairs(queue) do
		table.insert(if q.at <= clock then due else later, q)
	end
	queue = later
	for _, q in ipairs(due) do
		resume(q.co, table.unpack(q.args, 1, q.args.n))
	end
end

------------------------------------------------------------ sinais
local function signal()
	local s = { list = {} }
	function s:Connect(f)
		table.insert(s.list, f)
		return { Disconnect = function() end }
	end
	function s:Fire(...)
		for _, f in ipairs(table.clone(s.list)) do
			fakeTask.spawn(f, ...)
		end
	end
	return s
end
local extra = {} -- instância → sinais e valores falsos
local function slot(o, name, make)
	extra[o] = extra[o] or {}
	if extra[o][name] == nil then
		extra[o][name] = make()
	end
	return extra[o][name]
end
for _, p in ipairs({ { "GuiButton", "Activated" }, { "GuiButton", "MouseButton1Down" }, { "GuiButton", "MouseButton1Up" }, { "GuiObject", "MouseLeave" }, { "GuiObject", "InputBegan" }, { "BindableEvent", "Event" }, { "RemoteEvent", "OnClientEvent" } }) do
	rbx.implementProperty(p[1], p[2], function(o)
		return slot(o, p[2], signal)
	end)
end
rbx.implementMethod("Instance", "GetPropertyChangedSignal", function()
	return signal()
end)
rbx.implementMethod("Instance", "WaitForChild", function(o, name)
	return o:FindFirstChild(name)
end)
rbx.implementMethod("BindableEvent", "Fire", function(o, ...)
	slot(o, "Event", signal):Fire(...)
end)

-- o que passa pelos canais perde funções e metatables, como no Roblox; tabela com chaves misturadas é erro
local sent = { n = 0, bytes = 0 }
local function wire(v: any, path: string): any
	if type(v) ~= "table" then
		assert(type(v) ~= "function" and type(v) ~= "userdata", `{path}: {type(v)} não atravessa a rede`)
		return v
	end
	local out, n, strings = {}, 0, false
	for k, x in pairs(v) do
		if type(k) == "string" then
			strings = true
		else
			n += 1
		end
		out[k] = wire(x, `{path}.{k}`)
	end
	assert(not (strings and n > 0), `{path}: chaves misturadas`)
	assert(n == #v, `{path}: lista com buraco`)
	return out
end
rbx.implementMethod("RemoteEvent", "FireClient", function(o, _player, kind, data)
	local copy = wire(data, kind)
	sent.n += 1
	fakeTask.delay(0.06, function() -- atraso da internet
		slot(o, "OnClientEvent", signal):Fire(kind, copy)
	end)
end)
rbx.implementProperty("RemoteFunction", "OnServerInvoke", function(o)
	return slot(o, "invoke", function()
		return {}
	end).f
end, function(o, f)
	slot(o, "invoke", function()
		return {}
	end).f = f
end)

------------------------------------------------------------ serviços
local disk: { [string]: any } = {}
local storeDown = false
local kicked: string? = nil
local isStudio = false
local closing = {}

local function newPlayer(): any
	local p = { UserId = 42, Parent = true }
	local gui = rbx.Instance.new("Folder")
	function p:Kick(msg)
		kicked = msg
		p.Parent = nil
	end
	function p:WaitForChild()
		return gui
	end
	p.gui = gui
	return p
end

-- os arquivos são lidos antes: no Lune a leitura espera, e isso bagunçaria as tarefas falsas
local sources = {}
local function readAll(dir: string)
	for _, name in ipairs(fs.readDir(dir)) do
		local path = `{dir}/{name}`
		if fs.isDir(path) then
			readAll(path)
		else
			sources[string.match(path, "^[^%.]+") :: string] = fs.readFile(path)
		end
	end
end
readAll("src")

local imageIds = "return {"
for _, name in ipairs(fs.readDir("build/images")) do
	local id = string.match(name, "^(.+)%.png$")
	imageIds ..= `["{id}"]="img:{id}",`
end
imageIds ..= "}"

local caller: any = nil
-- Shared.Core.Save → src/shared/Core/Save
local function node(path: string): any
	return setmetatable({ path = path }, { __index = function(_, k)
		return node(`{path}/{k}`)
	end })
end
rbx.implementMethod("Folder", "WaitForChild", function(o, name)
	return if name == "Shared" then node("src/shared") else o:FindFirstChild(name)
end)
rbx.implementMethod("RemoteFunction", "InvokeServer", function(o, name, value)
	fakeTask.wait(0.06)
	local r = wire(slot(o, "invoke", function()
		return {}
	end).f(caller, name, value), "resposta")
	fakeTask.wait(0.06)
	return r
end)

local function newWorld(jobId: string, player: any): any
	local replicated = rbx.Instance.new("Folder")
	caller = player
	local W: any = { inputChanged = signal(), inputEnded = signal(), heartbeat = signal(), render = signal(), added = signal(), removing = signal(), replicated = replicated, list = {} }
	local services: { [string]: any } = {
		Players = { PlayerAdded = W.added, PlayerRemoving = W.removing, LocalPlayer = player, GetPlayers = function()
			return W.list
		end },
		RunService = { Heartbeat = W.heartbeat, RenderStepped = W.render, IsStudio = function()
			return isStudio
		end },
		GuiService = { TopbarInset = rbx.Rect.new(110, 0, 1280, 58), GetPropertyChangedSignal = signal },
		UserInputService = { InputChanged = W.inputChanged, InputEnded = W.inputEnded },
		StarterGui = { SetCoreGuiEnabled = function() end },
		ContentProvider = { PreloadAsync = function()
			fakeTask.wait(0.3)
		end },
		TweenService = { Create = function(_, o, _, goal)
			return { Play = function()
				for k, v in pairs(goal) do
					o[k] = v
				end
			end }
		end },
		DataStoreService = { GetDataStore = function()
			return { UpdateAsync = function(_, key, fn)
				fakeTask.wait(0.1)
				if storeDown then
					error("503 fora do ar")
				end
				local new = fn(if disk[key] then serde.decode("json", disk[key]) else nil)
				if new ~= nil then
					disk[key] = serde.encode("json", wire(new, "save"))
				end
			end }
		end },
	}

	local cache = {}
	local env: any
	local function load(path: string): any
		if cache[path] == nil then
			local dir = string.match(path, "^(.*)/[^/]+$")
			local scoped = table.clone(env)
			scoped.require = function(what)
				if type(what) == "string" then
					local full = `{dir}/{string.sub(what, 1, 2) == "./" and string.sub(what, 3) or what}`
					full = string.gsub(full, "[^/]+/%.%./", "")
					return load(full)
				end
				return load(what.path)
			end
			local code = assert(sources[path], path)
			if path == "src/shared/Data/ImageIds" then -- finge que todas as imagens já foram enviadas
				code = imageIds
			end
			-- o Lune não calcula o tamanho final das telas
			code = string.gsub(code, "[%w%.]+%.AbsoluteSize", "Vector2.new(1280, 720)")
			code = string.gsub(code, "[%w%.]+%.AbsolutePosition", "Vector2.new(0, 0)")
			local f = luau.load(luau.compile(code), { debugName = path, environment = scoped, injectGlobals = true })
			local r = f()
			cache[path] = if r == nil then true else r
		end
		return cache[path]
	end
	services.ReplicatedStorage = replicated
	env = {
		game = { JobId = jobId, GetService = function(_, n)
			return assert(services[n], n)
		end, BindToClose = function(_, f)
			table.insert(closing, f)
		end },
		task = fakeTask,
		workspace = { GetServerTimeNow = function()
			return 1.7e9 + clock
		end },
		os = { clock = function()
			return clock
		end, time = function()
			return math.floor(1.7e9 + clock)
		end },
		DateTime = { now = function()
			return { UnixTimestampMillis = math.floor((1.7e9 + clock) * 1000) }
		end },
		Random = { new = function()
			return { NextInteger = function(_, a, b)
				return math.floor(a + math.random() * (b - a))
			end }
		end },
		TweenInfo = { new = function() end },
		warn = function(...)
			if not storeDown then
				print("warn", ...)
			end
		end,
	}
	for _, n in ipairs({ "Instance", "UDim2", "UDim", "Vector2", "Color3", "ColorSequence", "ColorSequenceKeypoint", "Font", "Enum", "Rect" }) do
		env[n] = rbx[n]
	end
	W.load = load
	W.join = function()
		table.insert(W.list, player)
		W.added:Fire(player)
	end
	W.leave = function()
		player.Parent = nil
		W.list = {}
		W.removing:Fire(player)
	end
	return W
end

local function run(W: any, seconds: number, each: (() -> ())?)
	for _ = 1, math.floor(seconds * 60) do
		clock += 1 / 60
		runQueue()
		W.heartbeat:Fire(1 / 60)
		W.render:Fire(1 / 60)
		if each then
			each()
		end
	end
end

------------------------------------------------------------ foto da tela, desenhada depois por tools/roblox/shot.py
local function c3(c): any
	return { c.R, c.G, c.B }
end
local function dump(o: any): any
	local n: any = { class = o.ClassName, kids = {} }
	if o:IsA("GuiObject") then
		if not o.Visible then
			return nil
		end
		local p, s = o.Position, o.Size
		n.pos = { p.X.Scale, p.X.Offset, p.Y.Scale, p.Y.Offset }
		n.size = { s.X.Scale, s.X.Offset, s.Y.Scale, s.Y.Offset }
		n.anchor = { o.AnchorPoint.X, o.AnchorPoint.Y }
		n.z, n.rot, n.clip = o.ZIndex, o.Rotation, o.ClipsDescendants
		n.bg, n.bgT = c3(o.BackgroundColor3), o.BackgroundTransparency
		if o:IsA("ImageLabel") then
			n.image, n.tint, n.imgT = o.Image, c3(o.ImageColor3), o.ImageTransparency
			n.rect = { o.ImageRectOffset.X, o.ImageRectOffset.Y, o.ImageRectSize.X, o.ImageRectSize.Y }
		elseif o:IsA("TextLabel") then
			n.text, n.textSize, n.textC, n.textT = o.Text, o.TextSize, c3(o.TextColor3), o.TextTransparency
			n.align, n.wrap = o.TextXAlignment.Name, o.TextWrapped
			if o.TextYAlignment == rbx.Enum.TextYAlignment.Top then
				n.top = true
			end
		elseif o:IsA("TextBox") then
			n.text, n.textSize, n.textC, n.textT = if o.Text == "" then o.PlaceholderText else o.Text, o.TextSize, c3(o.TextColor3), 0
			n.align, n.wrap = o.TextXAlignment.Name, false
		end
		if o:IsA("ImageLabel") and o.ScaleType == rbx.Enum.ScaleType.Tile then
			n.tile = o.TileSize.X.Offset
		end
	elseif o:IsA("UIScale") then
		n.scale = o.Scale
	elseif o:IsA("UICorner") then
		n.corner = o.CornerRadius.Scale
	elseif (o:IsA("UIStroke") or o:IsA("UIGradient")) and not o.Enabled then
		return nil
	elseif o:IsA("UIStroke") then
		n.strokeT = o.Transparency
		n.thickness, n.color = o.Thickness, c3(o.Color)
	elseif o:IsA("UIGradient") then
		n.keys, n.rot = {}, o.Rotation
		for _, k in ipairs(o.Color.Keypoints) do
			table.insert(n.keys, { k.Time, c3(k.Value) })
		end
	end
	for _, k in ipairs(o:GetChildren()) do
		local d = dump(k)
		if d then
			table.insert(n.kids, d)
		end
	end
	return n
end
local function shot(player: any, name: string)
	if OUT then
		fs.writeFile(`{OUT}/{name}.json`, serde.encode("json", dump(player.gui:FindFirstChild("Jogo"):FindFirstChild("Palco"))))
	end
end

------------------------------------------------------------ roteiro
local function count(o: any): number
	return #o:GetDescendants()
end
local function saved(): any
	return serde.decode("json", disk.p_42)
end

-- 1. primeira entrada
local p1 = newPlayer()
local W = newWorld("servidor-1", p1)
W.load("src/server/Main")
W.join()
fakeTask.spawn(W.load, "src/client/Main")
run(W, 1.1)
shot(p1, "1-entrada")
run(W, 1.6)
shot(p1, "2-luta")
run(W, 100)
shot(p1, "3-depois")
local PlayerData = W.load("src/server/PlayerData")
local save = PlayerData.get(p1)
check("luta rendeu ondas e ouro", save.stats.wavesWon > 3 and save.wallet.gold > 1000, `{save.stats.wavesWon} ondas`)
local folder = W.replicated:FindFirstChild("Remotes")
local action = folder:FindFirstChild("Action")
local function ask(name, value): any
	local r
	fakeTask.spawn(function()
		r = action:InvokeServer(name, value)
	end)
	run(W, 0.5)
	return r
end

-- 2. pedidos válidos e inválidos
check("velocidade 2× sem passe é recusada", ask("speed", 2).ok == false)
for _, bad in ipairs({ 0 / 0, math.huge, -1, 1.5, "x", {}, 99 } :: { any }) do
	check(`velocidade {tostring(bad)} é recusada`, ask("speed", bad).ok == false)
	check(`especial {tostring(bad)} é recusado`, ask("ult", bad).ok == false)
end
check("pedido inexistente é recusado", ask("darGemas", 1e9).ok == false)
check("pausa", ask("pause", true).ok)
local before = save.stats.wavesWon
run(W, 30)
check("pausado não anda", save.stats.wavesWon == before)
check("continua", ask("pause", false).ok)
check("automática desliga", ask("auto", false).ok and save.settings.autoUlt == false)
local ults = 0
for _ = 1, 60 do
	for s = 0, 2 do
		if ask("ult", s).ok then
			ults += 1
			break
		end
	end
end
check("especial manual sai", ults > 0)
shot(p1, "4-manual")
save.store = nil
W.load("src/shared/Core/Store").grantRobux(save, "speed3", "recibo", 0)
local has3 = W.load("src/shared/Core/Store").maxSpeed(save) == 3
check("passe libera 3×", has3 and ask("speed", 3).ok)
ask("auto", true)

-- 3. invocação e heróis, tocando nos botões como o jogador
local palco = p1.gui:FindFirstChild("Jogo"):FindFirstChild("Palco")
local function shown(o: any): boolean
	while o and o ~= palco do
		if o:IsA("GuiObject") and not o.Visible then
			return false
		end
		o = o.Parent
	end
	return true
end
-- Todos os objetos na ordem em que aparecem na árvore (o GetDescendants do Lune não segue essa ordem)
local function walk(o: any, out: { any }): { any }
	for _, k in ipairs(o:GetChildren()) do
		table.insert(out, k)
		walk(k, out)
	end
	return out
end
-- Toca no último botão (o de cima) que tem esse texto
local function tap(text: string, wait: number?, first: boolean?): boolean
	local found: any = nil
	for _, o in ipairs(walk(palco, {})) do
		if o:IsA("TextLabel") and o.Text == text and shown(o) and not (first and found) then
			local at = o
			while at and at ~= palco do
				local b = at:FindFirstChildOfClass("TextButton")
				if b and b.Text == "" and b.ZIndex == 50 then
					found = b
					break
				end
				at = at.Parent
			end
		end
	end
	if not found then
		check(`botão "{text}" na tela`, false)
		return false
	end
	slot(found, "Activated", signal):Fire()
	run(W, wait or 0.5)
	return true
end
local function has(text: string): boolean
	for _, o in ipairs(walk(palco, {})) do
		if o:IsA("TextLabel") and o.Text == text and shown(o) then
			return true
		end
	end
	return false
end
save.wallet.gems = 100000
save.story.tutorial = "summon"
ask("pause", false)
for _, bad in ipairs({
	5, "x", {}, { banner = "x", count = 1, luck = 1 }, { banner = "featured", count = 7, luck = 1 }, { banner = "featured", count = 0 / 0, luck = 1 },
	{ banner = "featured", count = 10, luck = 3 }, { banner = "featured", count = 10, luck = 1, free = true },
} :: { any }) do
	local g0, n0 = save.wallet.gems, save.stats.summons or 0
	local r = ask("summon", bad)
	check("invocação inválida: recusada e sem cobrar", r.ok == false and save.wallet.gems >= g0 and (save.stats.summons or 0) == n0)
end
run(W, 1)
shot(p1, "a0-seta")
tap("Invocar", 1)
shot(p1, "a1-destaque")
tap("Padrão", 1)
shot(p1, "a2-padrao")
tap("Lista completa", 1)
shot(p1, "a3-lista")
tap("Destaque", 1)
tap("×5", 0.5, true)
tap("Ver chances", 1)
shot(p1, "a4-chances")
tap("X")
tap("×1", 0.5, true)
local free0 = save.freeSummons
tap("Grátis ×1", 1.2)
shot(p1, "b1-caixa")
check("invocação grátis usada", save.freeSummons == free0 - 1 and save.stats.summons == 1)
run(W, 4)
shot(p1, "b2-carta")
tap("Fechar")
local gems0 = save.wallet.gems
-- garante um Lendário e um Mítico neste ×10, para ver as cartas raras
save.gacha.pityLegendary, save.gacha.pityMythic = 48, 140
tap("×10", 5)
check("×10 cobrado uma vez", gems0 - save.wallet.gems == 950, gems0 - save.wallet.gems)
shot(p1, "b3-carta-x10")
tap("Pular >", 1)
shot(p1, "b4-resumo")
tap("Fechar")
save.gacha.pityMythic = 149
tap("Grátis ×1", 5)
shot(p1, "b5-mitico")
tap("Fechar")
tap("×50", 1)
tap("Pular >", 1)
shot(p1, "b6-x50")
tap("Fechar")
tap("Automática")
save.gacha.pityLegendary = 5
local n1 = save.stats.summons
tap("×10", 60)
shot(p1, "b7-automatica")
check("automática juntou rodadas e parou", save.stats.summons > n1 and not has("Parar"))
tap("Fechar")
tap("Automática")
save.wallet.gems = 10
run(W, 25)
tap("×50", 1)
shot(p1, "b8-sem-gemas")
tap("Agora não")
tap("X", 1)
check("tutorial avançou para o time", save.story.tutorial == "team")

-- heróis
save.wallet.gold = 1e6
save.inventory.scroll_s = 500
local gold0 = save.heroes.tralalero
gold0.variants = { normal = true, gold = true, rainbow = true, cosmic = true }
gold0.variant = "rainbow"
save.heroes.tungtung.variants = { normal = true, gold = true }
save.heroes.tungtung.variant = "gold"
run(W, 25)
shot(p1, "c0-seta-time")
tap("Heróis", 1.5)
shot(p1, "c1-herois")
check("seletor de classe abre", tap("Todas as classes"))
shot(p1, "c2-seletor")
tap("Tanque")
shot(p1, "c3-filtro")
tap("Tanque", 0.5, true)
tap("Todas as classes")
tap("Time 2", 1)
check("time 2 vazio não pode ser usado", tap("Usar este time") and save.activeTeam == 0)
tap("Pôr no time", 1)
check("herói entrou no time 2", save.teams[2].slots[1] ~= false)
tap("Usar este time", 1)
check("time 2 em uso", save.activeTeam == 1)
tap("Remover", 1)
check("time em uso não fica vazio", save.teams[2].slots[1] ~= false)
tap("Time 1", 1)
tap("Usar este time", 1)
tap("Evoluir", 1)
shot(p1, "c4-evoluir")
local function levels(): number
	local n = 0
	for _, h in pairs(save.heroes) do
		n += h.level
	end
	return n
end
local lv = levels()
tap("+5", 1)
check("evoluiu 5 níveis e cobrou", levels() == lv + 5 and save.inventory.scroll_s < 500, `{lv} {levels()} {save.inventory.scroll_s}`)
tap("X")
tap("Detalhes", 1)
shot(p1, "c5-detalhes")
tap("X")
for _, a in ipairs({ "Ataque", "Especial", "Invocação", "Queda" }) do
	tap(a, 0.4)
end
shot(p1, "c6-animacao")
check("variante que não tem é recusada", ask("variant", { id = "tralalero", variant = "diamond" }).ok == false)
check("variante trocada", ask("variant", { id = "tralalero", variant = "cosmic" }).ok and save.heroes.tralalero.variant == "cosmic")
for _, bad in ipairs({ { team = 3, slot = 0, id = "tralalero" }, { team = 0, slot = 4, id = "tralalero" }, { team = 0, slot = 0, id = "naotem" }, { team = 0.5, slot = 0, id = "tralalero" }, 7 } :: { any }) do
	check("vaga inválida é recusada", ask("assignSlot", bad).ok == false)
end
check("evolução inválida é recusada", ask("levelUp", { id = "tralalero", times = -5 }).ok == false and ask("levelUp", { id = "naotem", times = 1 }).ok == false)

-- arrastar com o mouse da vaga 1 (frente esquerda) para a 4 (trás direita), e depois para a lista
local UIT = rbx.Enum.UserInputType
local function drag(id: string, fromSlot: boolean, x: number, y: number)
	local target: any = nil
	for o, sig in pairs(extra) do
		if sig.InputBegan and #sig.InputBegan.list > 0 and o.Parent and shown(o) then
			local inList = o:FindFirstAncestorWhichIsA("ScrollingFrame") ~= nil
			for _, l in ipairs(o.Parent:GetDescendants()) do
				if l:IsA("TextLabel") and l.Text == id and inList ~= fromSlot then
					target = o
				end
			end
		end
	end
	assert(target, id)
	local function at(kind, px, py)
		return { UserInputType = kind, Position = rbx.Vector3.new(px, py, 0) }
	end
	slot(target, "InputBegan", signal):Fire(at(UIT.MouseButton1, 100, 100))
	W.inputChanged:Fire(at(UIT.MouseMovement, 140, 140))
	W.inputChanged:Fire(at(UIT.MouseMovement, x, y))
	run(W, 0.2)
	shot(p1, "c7-arrastando")
	W.inputEnded:Fire(at(UIT.MouseButton1, x, y))
	run(W, 0.5)
end
local names = {}
for _, h in ipairs(W.load("src/shared/Data/Roster")) do
	names[h.id] = h.name
end
local slots = save.teams[1].slots
local a, b = slots[1], slots[4]
drag(names[a], true, 60, 300) -- 4ª vaga = trás direita, embaixo à esquerda na tela
check("arrastar troca de vaga", slots[4] == a and slots[1] == b, `{slots[1]} {slots[4]}`)
drag(names[a], true, 300, 600)
check("arrastar para a lista tira do time", slots[4] == false)
drag(names[a], false, 400, 180)
check("arrastar da lista põe no time", slots[1] == a, `{slots[1]}`)
tap("Coleção", 1)
shot(p1, "c8-colecao")
tap("X", 1)
check("tutorial avançou para jogar", save.story.tutorial == "play")
run(W, 30)
shot(p1, "c9-luta-variantes")
local fighting = {}
for _, spec in ipairs(W.load("src/server/Session").teamSpecs(save)) do
	fighting[spec.hero.id] = true
end
check("time novo lutando", fighting[a] == true)
local least = math.huge
local function openClose()
	for _, name in ipairs({ "Invocar", "Heróis" }) do
		tap(name, 1)
		tap("X", 1)
	end
end
for _ = 1, 3 do
	openClose()
	least = math.min(least, count(p1.gui))
end
local after3 = math.huge
for _ = 1, 3 do
	openClose()
	after3 = math.min(after3, count(p1.gui))
end
check("abrir e fechar telas não acumula objetos", after3 < least + 60, `{least} → {after3}`)

-- 4. muitas ondas: sem vazar objetos e sem perder o passo
local n0, t0 = count(p1.gui), sent.n
run(W, 300)
shot(p1, "5-tres-vezes")
check("objetos na tela não crescem", count(p1.gui) < n0 + 250, `{n0} → {count(p1.gui)}`)
print(`     {save.stats.wavesWon} ondas ganhas, recorde {save.infinite.best}, {count(p1.gui)} objetos, {(sent.n - t0) / 300} mensagens/s`)

-- 5. sai, volta noutro servidor, baú do descanso
local gold = save.wallet.gold
W.leave()
run(W, 3)
check("gravou ao sair e soltou a trava", saved().data.wallet.gold >= gold and saved().lock == nil)
clock += 3600 * 3
local p2 = newPlayer()
local W2 = newWorld("servidor-2", p2)
W2.load("src/server/Main")
W2.join()
fakeTask.spawn(W2.load, "src/client/Main")
run(W2, 3)
shot(p2, "6-bau")
local data2 = W2.load("src/server/PlayerData")
check("progresso voltou", data2.get(p2).stats.wavesWon >= before)
check("baú de 3 h", data2.get(p2).idle.pending and data2.get(p2).idle.pending.minutes == 180)
W2.load("src/client/Main")
local got
fakeTask.spawn(function()
	got = W2.replicated:FindFirstChild("Remotes"):FindFirstChild("Action"):InvokeServer("collectIdle")
end)
run(W2, 0.5)
check("baú coletado uma vez", got.ok and got.gold > 0 and data2.get(p2).idle.pending == nil)

-- 6. entrar noutro servidor com o save ainda aberto: espera e não entra
local p3 = newPlayer()
local W3 = newWorld("servidor-3", p3)
W3.load("src/server/Main")
W3.join()
for _ = 1, 60 do
	run(W3, 1)
	W2.heartbeat:Fire(1 / 60)
end
check("save em uso em outro servidor: não entra", kicked ~= nil and W3.load("src/server/PlayerData").get(p3) == nil)

-- 7. servidor fechando grava todo mundo
local wins = data2.get(p2).stats.wavesWon
for _, f in ipairs(closing) do
	fakeTask.spawn(f)
end
run(W2, 3)
check("fechamento do servidor grava", saved().lock == nil and saved().data.stats.wavesWon == wins)

-- 8. DataStore fora do ar: não entra com save novo
kicked = nil
storeDown = true
local disk0 = disk.p_42
local p4 = newPlayer()
local W4 = newWorld("servidor-4", p4)
W4.load("src/server/Main")
W4.join()
run(W4, 60)
check("DataStore fora do ar: avisa e não entra", kicked ~= nil and W4.load("src/server/PlayerData").get(p4) == nil and disk.p_42 == disk0)
isStudio = true
kicked = nil
local p5 = newPlayer()
local W5 = newWorld("", p5)
W5.load("src/server/Main")
W5.join()
run(W5, 60)
check("no Studio sem DataStore: entra sem salvar", kicked == nil and W5.load("src/server/PlayerData").get(p5) ~= nil)

print(if #problems == 0 then "Tudo certo." else `{#problems} problema(s).`)
process.exit(if #problems == 0 then 0 else 1)
