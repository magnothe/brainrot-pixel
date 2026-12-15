--!strict
-- Catálogo de itens e inventário (Bolsa).
local ItemsData = require("../Data/Items")
local Util = require("./Util")
local Wallet = require("./Wallet")

local Items = {}

Items.ITEMS = ItemsData.items
Items.ITEM_TABS = { "all", "consumable", "material" }

function Items.itemDef(id: string): any
	return Util.findId(Items.ITEMS, id)
end

-- Todo o catálogo (o que você não tem aparece com 0) e qualquer item desconhecido do inventário
function Items.bagList(save: any, tab: string?, balance: any): { any }
	local inv = save.inventory
	local list = {}
	for _, def in ipairs(Items.ITEMS) do
		local endless = string.sub(def.id, 1, 7) == "scroll_" and Wallet.isInfinite(save, "scrolls", balance)
		table.insert(list, { def = def, qty = if endless then math.huge else inv[def.id] or 0 })
	end
	local extra = {}
	for id, n in pairs(inv) do
		if n > 0 and not Items.itemDef(id) then
			table.insert(extra, id)
		end
	end
	table.sort(extra)
	for _, id in ipairs(extra) do
		local def = { id = id, type = "material", rarity = "Comum", icon = "chest", palette = {}, sources = {} }
		table.insert(list, { def = def, qty = inv[id] })
	end
	return Util.filter(list, function(x)
		return tab == nil or tab == "all" or x.def.type == tab
	end)
end

-- Usa um consumível "comível" (Fatia de Pizza)
function Items.eatItem(save: any, id: string): boolean
	local def = Items.itemDef(id)
	if not def or def.use ~= "eat" or (save.inventory[id] or 0) <= 0 then
		return false
	end
	save.inventory[id] -= 1
	save.stats.slicesEaten = (save.stats.slicesEaten or 0) + 1
	return true
end

return Items
