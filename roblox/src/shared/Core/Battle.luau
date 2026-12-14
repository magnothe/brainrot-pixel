--!strict
-- Simulação da batalha automática. Pura: sem Instances e sem relógio. Avança com step(b, dt) em passo fixo.
-- A mesma semente e as mesmas ordens dão sempre a mesma luta: o servidor decide e o cliente repete para desenhar.
local Rng = require("./Rng")
local Stats = require("./Stats")
local Util = require("./Util")

local Battle = {}

export type Unit = any
export type Battle = any

local PLAYER, ENEMY = "player", "enemy"

local function dist(dx: number, dy: number): number
	return math.sqrt(dx * dx + dy * dy)
end

-- Vagas: 0 Frente Esq. · 1 Frente Dir. · 2 Trás Esq. · 3 Trás Dir.
function Battle.slotInfo(slot: number): (string, number)
	return if slot < 2 then "front" else "back", slot % 2
end

local function makeUnit(b: Battle, spec: any, side: string): Unit
	local cfg = b.cfg
	local s = Stats.heroStats(spec.hero, spec.level, spec.seals or 0, cfg, spec.variant)
	local row, slotLane = Battle.slotInfo(spec.slot)
	local lane = spec.lane or slotLane
	local cols = if side == PLAYER then cfg.arena.player else cfg.arena.enemy
	local y0, y1 = cfg.arena.rowsY[1], cfg.arena.rowsY[2]
	local dir = if side == PLAYER then 1 else -1
	-- a linha de baixo fica um pouco mais perto do centro (profundidade)
	local stagger = (lane - 0.5) * 2 * cfg.arena.rowStagger * dir
	local homeX = (if row == "front" then cols.frontX else cols.backX) + stagger
	local homeY = y0 + (y1 - y0) * lane
	local hp = Util.round(s.hp * (spec.hpMult or 1))
	local uid = b.nextId
	b.nextId += 1
	return {
		uid = uid,
		side = side,
		heroId = spec.hero.id,
		name = spec.hero.name,
		cls = spec.hero.class,
		rarity = spec.hero.rarity,
		level = spec.level,
		slot = spec.slot,
		row = row,
		homeX = homeX,
		homeY = homeY,
		x = homeX,
		y = homeY,
		maxHp = hp,
		hp = if spec.hp then math.max(1, math.min(hp, Util.round(spec.hp))) else hp,
		atk = Util.round(s.atk * (spec.atkMult or 1)),
		def = Util.round(s.def * (spec.defMult or 1)),
		spd = s.spd * (spec.spdMult or 1), -- arma (só no Roblox)
		crit = s.crit + (spec.critAdd or 0),
		ranged = s.range == "ranged",
		shield = 0,
		energy = math.min(cfg.combat.energyMax, spec.energy or 0),
		-- a barra de ação começa com um pouco de variação, para não agirem todos juntos
		gauge = Rng.next(b.rng) * 0.35,
		state = "idle",
		timer = 0,
		action = nil,
		targetUid = nil,
		hitDone = false,
		tauntUntil = -1,
		stunOnHit = cfg.stun.heroes[spec.hero.id],
		stunUntil = -math.huge,
		alive = true,
		isBoss = spec.isBoss == true,
		corrupted = spec.corrupted == true,
		variant = spec.variant or "normal",
		skin = spec.skin,
		look = spec.skin or spec.hero.id, -- desenho na tela
		scale = spec.scale or 1,
		ultRequested = false,
	}
end

function Battle.createBattle(o: { players: { any }, enemies: { any }, seed: number, balance: any, autoUlt: boolean? }): Battle
	local b: Battle = {
		cfg = o.balance,
		time = 0,
		rng = Rng.createRng(o.seed),
		units = {},
		projectiles = {},
		events = {},
		result = nil,
		autoUlt = o.autoUlt ~= false,
		nextId = 1,
	}
	for _, spec in ipairs(o.players) do
		table.insert(b.units, makeUnit(b, spec, PLAYER))
	end
	for _, spec in ipairs(o.enemies) do
		table.insert(b.units, makeUnit(b, spec, ENEMY))
	end
	return b
end

---------------------------------------------------------------- consultas

function Battle.unitById(b: Battle, uid: number?): Unit?
	for _, u in ipairs(b.units) do
		if u.uid == uid then
			return u
		end
	end
	return nil
end

function Battle.aliveUnits(b: Battle, side: string): { Unit }
	local out = {}
	for _, u in ipairs(b.units) do
		if u.alive and u.side == side then
			table.insert(out, u)
		end
	end
	return out
end

local function foesOf(b: Battle, u: Unit): { Unit }
	return Battle.aliveUnits(b, if u.side == PLAYER then ENEMY else PLAYER)
end

local function nearest(from: Unit, list: { Unit }): Unit?
	local best, bd = nil, math.huge
	for _, u in ipairs(list) do
		local dx, dy = from.x - u.homeX, from.y - u.homeY
		local d = dx * dx + dy * dy
		if d < bd then
			bd = d
			best = u
		end
	end
	return best
end

-- Alvo: provocação > (assassino: trás) > frente > trás; atirador: mais próximo
function Battle.selectTarget(b: Battle, u: Unit): Unit?
	local foes = foesOf(b, u)
	if #foes == 0 then
		return nil
	end
	local taunters, front, back = {}, {}, {}
	for _, f in ipairs(foes) do
		if f.tauntUntil > b.time then
			table.insert(taunters, f)
		end
		table.insert(if f.row == "front" then front else back, f)
	end
	if #taunters > 0 then
		return nearest(u, taunters)
	end
	if u.cls == "Assassin" then
		return nearest(u, if #back > 0 then back else front)
	end
	if u.cls == "Ranged" then
		return nearest(u, foes)
	end
	return nearest(u, if #front > 0 then front else back)
end

local function mostHurtAlly(b: Battle, u: Unit): Unit?
	local best, ratio = nil, 1
	for _, a in ipairs(Battle.aliveUnits(b, u.side)) do
		local r = a.hp / a.maxHp
		if r < ratio - 1e-9 then
			ratio = r
			best = a
		end
	end
	return best
end

function Battle.isStunned(b: Battle, u: Unit): boolean
	return u.alive and u.stunUntil > b.time
end

---------------------------------------------------------------- comandos

-- Ultimate manual (com a automática desligada). true = aceita.
function Battle.requestUltimate(b: Battle, uid: number): boolean
	local u = Battle.unitById(b, uid)
	if not u or not u.alive or u.energy < b.cfg.combat.energyMax or b.result then
		return false
	end
	u.ultRequested = true
	return true
end

function Battle.drainEvents(b: Battle): { any }
	local ev = b.events
	b.events = {}
	return ev
end

---------------------------------------------------------------- ações

local function emit(b: Battle, ev: any)
	table.insert(b.events, ev)
end

local function gainEnergy(u: Unit, amount: number, c: any)
	u.energy = math.min(c.energyMax, u.energy + amount)
end

local function toReturn(u: Unit)
	u.state = "returning"
	u.action = nil
end

-- true quando chegou
local function moveTowards(u: Unit, tx: number, ty: number, maxStep: number): boolean
	local dx, dy = tx - u.x, ty - u.y
	local d = dist(dx, dy)
	if d <= maxStep then
		u.x = tx
		u.y = ty
		return true
	end
	u.x += (dx / d) * maxStep
	u.y += (dy / d) * maxStep
	return false
end

local function walkHome(b: Battle, u: Unit, dt: number)
	if u.x == u.homeX and u.y == u.homeY then
		if u.state == "returning" or u.state == "moving" then
			u.state = "idle"
		end
		return
	end
	if u.state ~= "returning" and b.result then
		u.state = "returning"
	end
	if moveTowards(u, u.homeX, u.homeY, b.cfg.timing.moveSpeed * dt) then
		u.state = "idle"
	end
end

local function heal(b: Battle, target: Unit, amount: number)
	if not target.alive then
		return
	end
	target.hp += math.min(amount, target.maxHp - target.hp)
	emit(b, { type = "heal", uid = target.uid, amount = amount })
end

-- Fúria: luta comprida (um time curando o outro) tem o dano de todos crescendo, para sempre acabar.
function Battle.furyMult(b: Battle): number
	local c = b.cfg.combat
	return 1 + math.max(0, b.time - c.furyAfter) / c.furyEvery
end

-- Aplica dano com escudo, energia e morte. Devolve o dano causado.
function Battle.dealDamage(b: Battle, src: Unit, target: Unit, mult: number, kind: string?): number
	local c = b.cfg.combat
	local amount, crit = Stats.rollDamage(b.rng, src.atk, target.def, src.crit, mult * Battle.furyMult(b), b.cfg)
	local rest = amount
	if target.shield > 0 then
		local absorbed = math.min(target.shield, rest)
		target.shield -= absorbed
		rest -= absorbed
	end
	target.hp = math.max(0, target.hp - rest)
	gainEnergy(target, c.energyPerHitTaken, c)
	emit(b, { type = "damage", uid = target.uid, src = src.uid, amount = amount, crit = crit, kind = kind or "hit" })
	if target.hp <= 0 and target.alive then
		target.alive = false
		target.state = "dead"
		target.action = nil
		emit(b, { type = "death", uid = target.uid })
	end
	return amount
end

-- Atordoa: a unidade fica parada e não carrega a barra de ação. Um ataque básico em curso é perdido;
-- quem já está soltando a ultimate não é interrompido. true = pegou.
function Battle.stun(b: Battle, u: Unit, duration: number): boolean
	local c = b.cfg.stun
	if not u.alive or u.state == "casting" or b.time < u.stunUntil + c.immunity then
		return false
	end
	u.stunUntil = b.time + duration * (if u.isBoss then c.bossDurationMult else 1)
	if u.state == "attacking" then
		if u.ranged then
			u.state = "idle"
			u.action = nil
		else
			toReturn(u)
		end
	end
	emit(b, { type = "stun", uid = u.uid })
	return true
end

-- Acerto do ataque básico: dano e, se o herói atordoa, a chance de atordoar
local function basicHit(b: Battle, src: Unit, target: Unit)
	Battle.dealDamage(b, src, target, 1)
	if src.stunOnHit and Rng.chance(b.rng, src.stunOnHit.chance) then
		Battle.stun(b, target, src.stunOnHit.duration)
	end
end

local function spawnProjectile(b: Battle, u: Unit, target: Unit, kind: string)
	local dir = if u.side == PLAYER then 1 else -1
	table.insert(b.projectiles, {
		id = b.nextId,
		kind = kind,
		cls = u.cls,
		side = u.side,
		src = u.uid,
		target = target.uid,
		x = u.x + 50 * dir * u.scale,
		y = u.y - 70 * u.scale,
	})
	b.nextId += 1
end

local function startAction(b: Battle, u: Unit, wanted: string)
	local c = b.cfg.combat
	local action = wanted
	local target: Unit? = nil
	u.ultRequested = false

	if action == "attack" and u.cls == "Support" then
		local ally = mostHurtAlly(b, u)
		if ally then
			action = "heal"
			target = ally
		end
	end
	if not target and not (action == "ult" and (u.cls == "Support" or u.cls == "Caster")) then
		target = Battle.selectTarget(b, u)
		if not target then
			return
		end
	end

	u.action = action
	u.targetUid = if target then target.uid else nil
	u.timer = 0
	u.hitDone = false

	if action == "ult" then
		u.energy = 0
	end
	if u.cls == "Tank" and (action == "ult" or Rng.chance(b.rng, c.tankTauntChance)) then
		u.tauntUntil = b.time + c.tankTauntDuration
		emit(b, { type = "taunt", uid = u.uid })
	end

	if not u.ranged and action ~= "heal" then
		u.state = "moving"
	else
		u.state = if action == "ult" then "casting" else "attacking"
		if action == "ult" then
			emit(b, { type = "ult", uid = u.uid })
		end
	end
end

local function resolveHit(b: Battle, u: Unit)
	local c = b.cfg.combat
	local target = Battle.unitById(b, u.targetUid)
	local up = target ~= nil and target.alive
	if u.action == "attack" or u.action == "heal" then
		gainEnergy(u, c.energyPerAttack, c)
	end

	if u.action == "heal" then
		if up then
			spawnProjectile(b, u, target, "heal")
		end
		return
	end

	if u.action == "attack" then
		if not up then
			return
		end
		if u.ranged then
			spawnProjectile(b, u, target, "attack")
		else
			basicHit(b, u, target)
		end
		return
	end

	-- ultimate: efeito por classe
	if u.cls == "Caster" then
		for _, f in ipairs(foesOf(b, u)) do
			Battle.dealDamage(b, u, f, c.casterUltMult, "ult")
		end
		emit(b, { type = "blast", uid = u.uid, side = u.side })
	elseif u.cls == "Support" then
		for _, a in ipairs(Battle.aliveUnits(b, u.side)) do
			local shield = Util.round(u.atk * c.supportUltShieldMult)
			a.shield += shield
			emit(b, { type = "shield", uid = a.uid, amount = shield })
			heal(b, a, Util.round(u.atk * c.supportUltHealMult))
		end
	elseif u.cls == "Ranged" then
		if up then
			spawnProjectile(b, u, target, "ult")
		end
	elseif up then
		Battle.dealDamage(b, u, target, c.ultMult, "ult")
	end
end

---------------------------------------------------------------- simulação

local REACH_Y = 24 -- diferença de altura que ainda conta como ao alcance

local function updateUnit(b: Battle, u: Unit, dt: number)
	if Battle.isStunned(b, u) then
		return
	end
	local c = b.cfg.combat
	local tm = b.cfg.timing
	if u.state == "idle" then
		local ultReady = u.energy >= c.energyMax
		if ultReady and u.ultRequested then
			startAction(b, u, "ult")
			return
		end
		u.gauge += u.spd * c.gaugeRate * dt
		if u.gauge >= 1 then
			u.gauge = 0
			startAction(b, u, if ultReady and b.autoUlt then "ult" else "attack")
		end
	elseif u.state == "moving" then
		local t = Battle.unitById(b, u.targetUid)
		if not t or not t.alive then
			local nt = Battle.selectTarget(b, u)
			if nt then
				u.targetUid = nt.uid
			else
				toReturn(u)
			end
			return
		end
		local gap = tm.meleeGap * (if u.side == PLAYER then -1 else 1) * math.max(1, t.scale * 0.8)
		-- já ao alcance: bate de onde está. Dois que correm um para o outro querem distâncias diferentes
		-- (chefe é maior) e, recuando para o ponto exato, fugiam da tela sem nunca bater.
		local inReach = math.abs(t.x - u.x) <= math.abs(gap) + 0.01 and math.abs(t.y + 4 - u.y) <= REACH_Y
		if inReach or moveTowards(u, t.x + gap, t.y + 4, tm.moveSpeed * dt) then
			u.state = if u.action == "ult" then "casting" else "attacking"
			u.timer = 0
			u.hitDone = false
			if u.action == "ult" then
				emit(b, { type = "ult", uid = u.uid })
			end
		end
	elseif u.state == "attacking" or u.state == "casting" then
		local ult = u.state == "casting"
		u.timer += dt
		if not u.hitDone and u.timer >= (if ult then tm.ultHit else tm.attackHit) then
			u.hitDone = true
			resolveHit(b, u)
		end
		if u.timer >= (if ult then tm.ultDur else tm.attackDur) then
			u.action = nil
			if u.ranged then
				u.state = "idle"
			else
				toReturn(u)
			end
		end
	elseif u.state == "returning" then
		walkHome(b, u, dt)
	end
end

local function updateProjectiles(b: Battle, dt: number)
	local c = b.cfg.combat
	local speed = b.cfg.timing.projectileSpeed * dt
	local keep = {}
	for _, p in ipairs(b.projectiles) do
		local t = Battle.unitById(b, p.target)
		local src = Battle.unitById(b, p.src)
		if t and t.alive and src then -- sem alvo, some no ar
			local dx, dy = t.x - p.x, t.y - 70 * t.scale - p.y
			local d = dist(dx, dy)
			if d > speed then
				p.x += (dx / d) * speed
				p.y += (dy / d) * speed
				table.insert(keep, p)
			elseif p.kind == "heal" then
				heal(b, t, Util.round(src.atk * c.supportHealMult))
			elseif p.kind == "ult" then
				Battle.dealDamage(b, src, t, c.ultMult, "ult")
			else
				basicHit(b, src, t)
				if p.cls == "Caster" then
					-- área: acerta também o vizinho mais próximo do alvo
					local others = Util.filter(Battle.aliveUnits(b, t.side), function(o)
						return o ~= t
					end)
					local n = nearest(t, others)
					if n then
						Battle.dealDamage(b, src, n, c.casterSplash, "splash")
					end
				end
			end
		end
	end
	b.projectiles = keep
end

local function checkResult(b: Battle)
	if #Battle.aliveUnits(b, ENEMY) == 0 then
		b.result = "win"
	elseif #Battle.aliveUnits(b, PLAYER) == 0 then
		b.result = "lose"
	end
	if b.result then
		b.projectiles = {}
		emit(b, { type = "result", result = b.result })
	end
end

function Battle.step(b: Battle, dt: number)
	b.time += dt
	if b.result then
		for _, u in ipairs(b.units) do
			if u.alive then
				walkHome(b, u, dt)
			end
		end
		return
	end
	for _, u in ipairs(b.units) do
		if u.alive then
			updateUnit(b, u, dt)
		end
	end
	updateProjectiles(b, dt)
	checkResult(b)
end

return Battle
