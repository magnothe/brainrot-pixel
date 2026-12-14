--!strict
-- Sorteio com semente (mulberry32), idêntico ao src/core/rng.js da web. O estado é uma tabela simples { s }.
local Rng = {}

export type Rng = { s: number }

local TWO32 = 4294967296

-- Multiplicação de 32 bits sem perder precisão (equivale ao Math.imul, sem sinal)
local function imul(a: number, b: number): number
	local ah, al = bit32.rshift(a, 16), bit32.band(a, 0xffff)
	local bh, bl = bit32.rshift(b, 16), bit32.band(b, 0xffff)
	return (((ah * bl + al * bh) % 65536) * 65536 + al * bl) % TWO32
end

function Rng.createRng(seed: number?): Rng
	local s = (seed or 1) % TWO32
	return { s = if s == 0 then 1 else s }
end

-- Número em [0, 1). Avança o estado.
function Rng.next(rng: Rng): number
	rng.s = (rng.s + 0x6d2b79f5) % TWO32
	local t = rng.s
	t = imul(bit32.bxor(t, bit32.rshift(t, 15)), bit32.bor(t, 1))
	t = bit32.bxor(t, (t + imul(bit32.bxor(t, bit32.rshift(t, 7)), bit32.bor(t, 61))) % TWO32)
	return bit32.bxor(t, bit32.rshift(t, 14)) / TWO32
end

function Rng.range(rng: Rng, min: number, max: number): number
	return min + (max - min) * Rng.next(rng)
end

function Rng.chance(rng: Rng, p: number): boolean
	return Rng.next(rng) < p
end

function Rng.pick(rng: Rng, list: { any }): any
	return list[math.floor(Rng.next(rng) * #list) + 1]
end

-- Semente derivada (para sub-sistemas independentes)
function Rng.deriveSeed(seed: number, salt: string | number): number
	local h = bit32.bxor(seed, 0x9e3779b9)
	local text = tostring(salt)
	for i = 1, #text do
		h = imul(bit32.bxor(h, string.byte(text, i)), 0x01000193)
	end
	return if h == 0 then 1 else h
end

return Rng
