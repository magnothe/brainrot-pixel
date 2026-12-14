-- Gerado de src/core/data/items.json. Não edite à mão: rode node tools/roblox/gen_data.mjs
local Items: any = {
	items = {
		{
			id = "scroll_s",
			type = "consumable",
			rarity = "Comum",
			icon = "scroll",
			palette = {},
			use = "heroes",
			sources = { "waves", "boss", "summon", "shop" },
		},
		{
			id = "scroll_m",
			type = "consumable",
			rarity = "Raro",
			icon = "scroll",
			palette = { P = "#cfe7f2", p = "#7fb3d0" },
			use = "heroes",
			sources = { "boss", "story", "summon", "shop" },
		},
		{
			id = "scroll_l",
			type = "consumable",
			rarity = "Epico",
			icon = "scroll",
			palette = { P = "#f3d9f7", p = "#b77fd0", l = "#6a2a9a" },
			use = "heroes",
			sources = { "storyBoss", "summon", "shop" },
		},
		{
			id = "pizza_slice",
			type = "consumable",
			rarity = "Comum",
			icon = "slice",
			palette = {},
			use = "eat",
			sources = { "shop", "missions" },
		},
		{ id = "raid_key", type = "material", rarity = "Epico", icon = "key", palette = {}, sources = { "missions" } },
	},
}

return Items
