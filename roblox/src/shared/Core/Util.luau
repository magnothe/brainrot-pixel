--!strict
-- Pequenas funções de lista que o JavaScript já traz prontas.
local Util = {}

-- Arredonda como o Math.round do JavaScript (meio sempre para cima)
function Util.round(x: number): number
	return math.floor(x + 0.5)
end

function Util.filter(list: { any }, keep: (any) -> boolean): { any }
	local out = {}
	for _, v in ipairs(list) do
		if keep(v) then
			table.insert(out, v)
		end
	end
	return out
end

function Util.map(list: { any }, fn: (any, number) -> any): { any }
	local out = {}
	for i, v in ipairs(list) do
		out[i] = fn(v, i)
	end
	return out
end

function Util.findId(list: { any }, id: any): any
	for _, v in ipairs(list) do
		if v.id == id then
			return v
		end
	end
	return nil
end

-- Ordena sem trocar empates de lugar (o table.sort não garante isso, o sort do JavaScript sim).
-- compare(a, b) devolve número: negativo = a antes de b.
function Util.stableSort(list: { any }, compare: (any, any) -> number): { any }
	local out = table.clone(list)
	for i = 2, #out do
		local v = out[i]
		local j = i - 1
		while j >= 1 and compare(out[j], v) > 0 do
			out[j + 1] = out[j]
			j -= 1
		end
		out[j + 1] = v
	end
	return out
end

-- Cópia rasa com campos trocados: o { ...base, ...extra } do JavaScript
function Util.merge(base: any, extra: any?): any
	local out = table.clone(base)
	if extra then
		for k, v in pairs(extra) do
			out[k] = v
		end
	end
	return out
end

function Util.deepCopy(v: any): any
	if type(v) ~= "table" then
		return v
	end
	local out = {}
	for k, x in pairs(v) do
		out[k] = Util.deepCopy(x)
	end
	return out
end

return Util
