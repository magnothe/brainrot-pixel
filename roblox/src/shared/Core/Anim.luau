--!strict
-- Resolução e tempo das animações de sprite. Puro, igual ao src/render/anim.js da web.
local Anim = {}

export type Anim = {
	name: string,
	source: string, -- animação da folha que fornece os quadros
	frames: number,
	fps: number,
	loop: boolean,
	effect: string?,
	fallback: boolean,
	durationFrames: number?,
}

-- Animações que faltam viram a "idle" com um efeito feito em código
local FALLBACKS: { [string]: any } = {
	summon = { frames = 6, fps = 10, loop = false, effect = "fadeRise" },
	stun = { frames = 4, fps = 8, loop = true, effect = "sway" },
	hurt = { frames = 3, fps = 12, loop = false, effect = "shake" },
	death = { frames = 6, fps = 10, loop = false, effect = "fadeFall" },
	victory = { frames = 4, fps = 6, loop = true, effect = "hop" },
}

function Anim.resolve(def: any, name: string): Anim
	local own = def.anims[name]
	if own and not table.find(def.missing, name) then
		return { name = name, source = name, frames = #own.frames, fps = own.fps, loop = own.loop, fallback = false }
	end
	local base = def.anims.idle
	local fb = FALLBACKS[name]
	return {
		name = name,
		source = "idle",
		frames = #base.frames,
		fps = if fb then fb.fps else base.fps,
		loop = if fb then fb.loop else true,
		effect = if fb then fb.effect else nil,
		fallback = true,
		durationFrames = if fb then fb.frames else #base.frames,
	}
end

-- Duração em segundos (infinita se for em loop)
function Anim.duration(anim: Anim): number
	return if anim.loop then math.huge else (anim.durationFrames or anim.frames) / anim.fps
end

-- Quadro (a partir de 0) no tempo t
function Anim.frameAt(anim: Anim, t: number): number
	local raw = math.floor(math.max(0, t) * anim.fps)
	if anim.loop or anim.fallback then
		return raw % anim.frames
	end
	return math.min(raw, anim.frames - 1)
end

-- Efeito de quem não tem a animação: alpha, dx, dy (em pixels da célula), rotação (radianos)
function Anim.transform(anim: Anim, t: number, cellH: number): (number, number, number, number)
	if not anim.effect then
		return 1, 0, 0, 0
	end
	local dur = Anim.duration(anim)
	local p = if dur < math.huge then math.min(1, t / dur) else 0
	if anim.effect == "fadeRise" then
		local e = 1 - (1 - p) ^ 3
		return e, 0, (1 - e) * cellH * 0.25, 0
	elseif anim.effect == "sway" then
		return 1, math.sin(t * 9) * cellH * 0.04, 0, math.sin(t * 9) * 0.06
	elseif anim.effect == "shake" then
		return 1, math.sin(t * 60) * cellH * 0.02 * (1 - p), 0, 0
	elseif anim.effect == "fadeFall" then
		return 1 - p, 0, p * cellH * 0.1, p * 0.5
	end
	return 1, 0, -math.abs(math.sin(t * 6)) * cellH * 0.08, 0 -- hop
end

-- Altura do desenho parado dentro da célula, dos pés ao topo
function Anim.contentHeight(def: any): number
	for _, f in ipairs(def.anims.idle.frames) do
		if f then
			return def.cellH - f[7]
		end
	end
	return def.cellH * 0.8
end

return Anim
