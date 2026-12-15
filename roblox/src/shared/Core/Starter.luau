--!strict
-- Conta nova: em vez de receber heróis prontos, o jogador gira N vezes de graça e o que sair é o time inicial.
-- save.starter = { done, results = o que já saiu } (guardado, para continuar se o jogo for fechado no meio)
local Gacha = require("./Gacha")
local Infinite = require("./Infinite")
local Roster = require("./Roster")
local Save = require("./Save")

local Starter = {}

-- Ainda falta girar (ou confirmar) o time inicial?
function Starter.needed(save: any): boolean
	return save.starter ~= nil and save.starter.done == false
end

-- Giros que faltam
function Starter.left(save: any, balance: any): number
	return math.max(0, balance.start.starterSpins - #save.starter.results)
end

-- Um giro grátis, com as chances da invocação normal. Nunca repete herói, para o time sair completo.
-- ctx = { roster, manifestIds, balance, now }. Devolve o resultado, ou nil se acabaram os giros.
function Starter.spin(save: any, ctx: any): any
	if not Starter.needed(save) or Starter.left(save, ctx.balance) == 0 then
		return nil
	end
	local fresh: { [string]: boolean } = {}
	for id in pairs(ctx.manifestIds) do
		if not save.heroes[id] then
			fresh[id] = true
		end
	end
	save.freeSummons += 1 -- estes giros são à parte das invocações grátis da conta
	local r = Gacha.summon(save, { count = 1, free = true }, { roster = ctx.roster, manifestIds = fresh, balance = ctx.balance, now = ctx.now })
	table.insert(save.starter.results, r.results[1])
	return r.results[1]
end

-- Monta o time com o que saiu (corpo a corpo na frente, quem ataca de longe atrás) e libera o jogo
function Starter.finish(save: any, roster: { any }, balance: any): boolean
	if not Starter.needed(save) or Starter.left(save, balance) > 0 then
		return false
	end
	local heroes = {}
	for _, r in ipairs(save.starter.results) do
		local hero = if r.heroId then Roster.findHero(roster, r.heroId) else nil
		if hero then
			table.insert(heroes, hero)
		end
	end
	local slots: { any } = table.create(Save.TEAM_SLOTS, false)
	for _, spec in ipairs(Infinite.formation(heroes, {})) do
		slots[spec.slot + 1] = spec.hero.id
	end
	save.teams[save.activeTeam + 1].slots = slots
	save.starter.done = true
	if save.story.tutorial == "summon" then
		save.story.tutorial = "play" -- já invocou e já tem time
	end
	return true
end

return Starter
