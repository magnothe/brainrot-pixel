-- Converte o jogo montado (.rbxlx, texto) para o formato binario (.rbxl): o Roblox recusa o de texto
-- ao publicar pela chave ("Place Content Corrupted"). Uso: lune run tools/roblox/to_rbxl.luau entrada.rbxlx saida.rbxl
local fs = require("@lune/fs")
local roblox = require("@lune/roblox")
local process = require("@lune/process")
local src, dst = process.args[1], process.args[2]
local game = roblox.deserializePlace(fs.readFile(src))
local n = 0
for _, d in game:GetDescendants() do
	if d:IsA("LuaSourceContainer") then n += 1 end
end
fs.writeFile(dst, roblox.serializePlace(game, false))
print("scripts:", n)
