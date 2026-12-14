--!strict
-- Imagens enviadas para o Roblox: nome do arquivo → endereço, e carregamento antes de usar.
local ContentProvider = game:GetService("ContentProvider")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Atlas = require(Shared.Data.Atlas)
local ImageIds = require(Shared.Data.ImageIds)

local Images = {}

local ready: { [string]: boolean } = {} -- chave do grupo → já terminou
local loading: { [string]: boolean } = {}

function Images.has(name: string): boolean
	return ImageIds[name] ~= nil
end

function Images.get(name: string): string
	return ImageIds[name] or ""
end

-- Carrega um grupo de imagens uma vez só, sem travar quem chamou
function Images.load(key: string, names: { string })
	if ready[key] or loading[key] then
		return
	end
	loading[key] = true
	local list = {}
	for _, n in ipairs(names) do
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
		ready[key] = true
		loading[key] = nil
	end)
end

function Images.isReady(key: string): boolean
	return ready[key] == true
end

function Images.heroPage(id: string, page: number): string
	return `hero_{id}_{page}`
end

-- A versão cinza (para tingir) existe para este herói?
function Images.hasGray(id: string): boolean
	return Images.has(`gray_{Images.heroPage(id, 1)}`)
end

local function heroKey(id: string, gray: boolean?): string
	return `{if gray and Images.hasGray(id) then "gray_" else ""}hero:{id}`
end

-- Todas as folhas de um herói (gray = as da variante)
function Images.loadHero(id: string, gray: boolean?)
	local prefix = if gray and Images.hasGray(id) then "gray_" else ""
	local def = Atlas.heroes[id]
	local names = {}
	for p = 1, if def then def.pages else 0 do
		names[p] = prefix .. Images.heroPage(id, p)
	end
	Images.load(heroKey(id, gray), names)
end

function Images.heroReady(id: string, gray: boolean?): boolean
	return Images.isReady(heroKey(id, gray))
end

function Images.loadScene(name: string)
	local names = {}
	for i = 1, #Atlas.scenes[name].tiles do
		names[i] = `{if name == "logo" then "" else "bg_"}{name}_{i}`
	end
	Images.load(`scene:{name}`, names)
end

return Images
