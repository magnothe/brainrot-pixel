--!strict
-- Imagens enviadas para o Roblox: nome do arquivo → endereço, e carregamento antes de usar.
local ContentProvider = game:GetService("ContentProvider")
local GuiService = game:GetService("GuiService")
local UserInputService = game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.Data.Atlas)
local ImageIds = require(Shared.Data.ImageIds)

local Images = {}

-- Pressa de um grupo: NOW = vai aparecer agora; LATER = adiantado (a próxima onda). Os de agora passam na frente.
Images.NOW = 1
Images.LATER = 2
Images.IDLE = 3 -- o resto do jogo, baixado aos poucos enquanto ninguém precisa

-- Grupos baixando ao mesmo tempo. Com tudo de uma vez, no celular cada um terminava mais tarde
-- e a tela esperava até pelo que só ia aparecer depois.
local MAX_ACTIVE = 3
local MAX_IDLE = 1 -- o que é só adiantado baixa um grupo por vez, para não roubar a vez de quem vai aparecer agora

type Job = { key: string, names: { string }, priority: number }

local ready: { [string]: boolean } = {} -- chave do grupo → já terminou
local active: { [string]: boolean } = {} -- baixando agora
local waiting: { Job } = {} -- na fila, ainda não começou
local running = 0

function Images.has(name: string): boolean
	return ImageIds[name] ~= nil
end

function Images.get(name: string): string
	return ImageIds[name] or ""
end

local pump: () -> ()

local function start(job: Job)
	running += 1
	active[job.key] = true
	local list = {}
	for _, n in ipairs(job.names) do
		if ImageIds[n] then
			local label = Instance.new("ImageLabel")
			label.Image = ImageIds[n]
			table.insert(list, label)
		end
	end
	task.spawn(function()
		if #list > 0 then
			pcall(function()
				ContentProvider:PreloadAsync(list)
			end)
		end
		for _, label in ipairs(list) do
			label:Destroy()
		end
		ready[job.key] = true
		active[job.key] = nil
		running -= 1
		pump()
	end)
end

-- Começa os próximos da fila: primeiro os de agora, e entre iguais quem pediu antes
function pump()
	while running < MAX_ACTIVE and #waiting > 0 do
		local best = 1
		for i = 2, #waiting do
			if waiting[i].priority < waiting[best].priority then
				best = i
			end
		end
		if waiting[best].priority >= Images.IDLE and running >= MAX_IDLE then
			return -- só sobrou o que é para depois: espera abrir uma vaga
		end
		start(table.remove(waiting, best))
	end
end

-- Carrega um grupo de imagens uma vez só, sem travar quem chamou. Pedir de novo com mais pressa
-- adianta quem ainda está na fila.
function Images.load(key: string, names: { string }, priority: number?)
	if ready[key] or active[key] then
		return
	end
	local p = priority or Images.NOW
	for _, job in ipairs(waiting) do
		if job.key == key then
			job.priority = math.min(job.priority, p)
			pump()
			return
		end
	end
	table.insert(waiting, { key = key, names = names, priority = p })
	pump()
end

function Images.isReady(key: string): boolean
	return ready[key] == true
end

-- Celular (toque sem teclado) e console usam a versão leve das animações: 1 a 3 imagens por herói em vez de 4 a 8.
-- Com a cheia, a memória de vídeo do celular não dava conta: ele jogava imagens fora no meio da luta,
-- e o herói piscava e ficava borrado. No PC continua a cheia.
Images.lite = (UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled) or GuiService:IsTenFootInterface()

-- Este herói vai usar a versão leve? Só se ela já foi enviada (senão fica a cheia, como antes).
function Images.useLite(id: string): boolean
	return Images.lite and Images.has(`lite_{id}_1`)
end

function Images.heroPage(id: string, page: number, lite: boolean?): string
	return `{if lite then "lite" else "hero"}_{id}_{page}`
end

-- A versão cinza (para tingir) existe para este herói?
function Images.hasGray(id: string): boolean
	return Images.has(`gray_{Images.heroPage(id, 1, Images.useLite(id))}`)
end

local function heroKey(id: string, gray: boolean?): string
	return `{if gray and Images.hasGray(id) then "gray_" else ""}hero:{id}`
end

-- Todas as folhas de um herói (gray = as da variante)
function Images.loadHero(id: string, gray: boolean?, priority: number?)
	local prefix = if gray and Images.hasGray(id) then "gray_" else ""
	local def = Atlas.heroes[id]
	local lite = Images.useLite(id)
	local names = {}
	for p = 1, if not def then 0 elseif lite then def.litePages else def.pages do
		names[p] = prefix .. Images.heroPage(id, p, lite)
	end
	Images.load(heroKey(id, gray), names, priority)
end

function Images.heroReady(id: string, gray: boolean?): boolean
	return Images.isReady(heroKey(id, gray))
end

function Images.loadScene(name: string, priority: number?)
	local names = {}
	for i = 1, #Atlas.scenes[name].tiles do
		names[i] = `{if name == "logo" then "" else "bg_"}{name}_{i}`
	end
	Images.load(`scene:{name}`, names, priority)
end

-- Baixa o jogo todo aos poucos, logo depois de entrar: todos os brainrots (e skins) e cenários. Assim um bicho novo
-- na invocação, na loja ou na lista já chega pronto, sem aparecer borrado. Quem vai aparecer agora sempre passa na frente.
function Images.preloadAll()
	local ids = {}
	for id in pairs(Atlas.heroes) do
		table.insert(ids, id)
	end
	table.sort(ids)
	for _, id in ipairs(ids) do
		Images.loadHero(id, nil, Images.IDLE)
	end
	local scenes = {}
	for name in pairs(Atlas.scenes) do
		table.insert(scenes, name)
	end
	table.sort(scenes)
	for _, name in ipairs(scenes) do
		Images.loadScene(name, Images.IDLE)
	end
end

return Images
