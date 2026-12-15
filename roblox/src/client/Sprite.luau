--!strict
-- Desenha um quadro de um herói num ImageLabel, apoiado nos pés (x, y).
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Anim = require(Shared.Core.Anim)
local Atlas = require(Shared.Data.Atlas)
local Images = require("./Images")
local Kit = require("./Kit")
local Variant = require("./Variant")

local Sprite = {}

function Sprite.def(heroId: string): any
	return Atlas.heroes[heroId]
end

-- O herói tem folha enviada? Sem isso, entra o cartão provisório.
function Sprite.available(heroId: string): boolean
	return Atlas.heroes[heroId] ~= nil and Images.has(Images.heroPage(heroId, 1))
end

local gray: { [ImageLabel]: boolean } = setmetatable({}, { __mode = "k" }) :: any -- quais usam a folha cinza
local drawn: { [ImageLabel]: any } = setmetatable({}, { __mode = "k" }) :: any -- último quadro posto em cada um

function Sprite.new(parent: Instance, heroId: string, variant: string?): ImageLabel
	local label: ImageLabel = Kit.make("ImageLabel", {
		BackgroundTransparency = 1,
		AnchorPoint = Vector2.new(0.5, 0.5),
		Parent = parent,
	})
	if Variant.tint(label, variant) then
		gray[label] = Images.hasGray(heroId)
	end
	return label
end

function Sprite.draw(label: ImageLabel, heroId: string, anim: any, t: number, x: number, y: number, scale: number, flip: boolean, alpha: number)
	local def = Atlas.heroes[heroId]
	local f = def.anims[anim.source].frames[Anim.frameAt(anim, t) + 1]
	if not f then
		label.Visible = false
		return
	end
	label.Visible = true
	local a, dx, dy, rot = Anim.transform(anim, t, def.cellH)
	local dir = if flip then -1 else 1
	local w, h = f[4], f[5]
	-- centro do quadro em relação aos pés (meio de baixo da célula)
	local cx = (f[6] + w / 2 - def.cellW / 2) * scale * dir
	local cy = (f[7] + h / 2 - def.cellH) * scale
	local r = rot * dir
	if r ~= 0 then -- o Roblox gira pelo centro da imagem; o jogo gira pelos pés
		local s, c = math.sin(r), math.cos(r)
		cx, cy = cx * c - cy * s, cx * s + cy * c
	end
	-- a animação troca de quadro umas 10 vezes por segundo e a tela desenha 60: só mexe no que mudou
	local last = drawn[label]
	if not last or last.f ~= f or last.flip ~= flip or last.scale ~= scale or last.hero ~= heroId then
		-- na versão leve o quadro está menor na imagem: o tamanho na tela continua o da cheia
		local lite = Images.useLite(heroId)
		local src = if lite then def.anims[anim.source].lite[Anim.frameAt(anim, t) + 1] else f
		local page = Images.heroPage(heroId, src[1], lite)
		local sw, sh = src[4], src[5]
		label.Image = Images.get(if gray[label] then `gray_{page}` else page)
		label.ImageRectOffset = Vector2.new(if flip then src[2] + sw else src[2], src[3])
		label.ImageRectSize = Vector2.new(if flip then -sw else sw, sh)
		label.Size = UDim2.fromOffset(w * scale, h * scale)
		drawn[label] = { f = f, flip = flip, scale = scale, hero = heroId }
	end
	label.Position = UDim2.fromOffset(x + dx * scale * dir + cx, y + dy * scale + cy)
	label.Rotation = math.deg(r)
	label.ImageTransparency = 1 - alpha * a
end

export type ViewOptions = { anim: string?, next: string?, variant: string?, loopAfter: number?, pad: number?, flip: boolean?, tint: Color3? }

-- Herói tocando uma animação dentro de uma caixa w × h, sem passar das bordas. next = animação que entra quando
-- a primeira acaba; loopAfter = repete depois de X segundos. Devolve a função que anda o tempo (a partir de 0).
function Sprite.view(parent: Instance, heroId: string, w: number, h: number, o: ViewOptions?): (number) -> ()
	local def = Atlas.heroes[heroId]
	if not def or not Sprite.available(heroId) then
		return function() end
	end
	local opt: ViewOptions = o or {}
	local label = Sprite.new(parent, heroId, opt.variant)
	if opt.tint then
		label.ImageColor3 = opt.tint
	end
	-- As folhas da animação são grandes e no celular demoram: até elas chegarem, fica o retrato
	-- (uma imagem só, a mesma arte), em vez de um quadro vazio.
	local special = Variant.special(opt.variant) ~= nil
	Images.loadHero(heroId, special)
	local still: ImageLabel? = nil
	if not Images.heroReady(heroId, special) then
		local pic: ImageLabel = Kit.make("ImageLabel", { BackgroundTransparency = 1, Parent = parent })
		local aw, ah = Sprite.still(pic, heroId, opt.variant)
		if aw and ah then
			local room = h - (opt.pad or 0)
			local k = math.min(room * 0.96 / ah, w * 0.96 / aw)
			pic.Size = UDim2.fromOffset(aw * k, ah * k)
			pic.Position = UDim2.fromOffset((w - aw * k) / 2, room - ah * k)
			if opt.flip then
				pic.ImageRectOffset = Vector2.new(pic.ImageRectOffset.X + aw, pic.ImageRectOffset.Y)
				pic.ImageRectSize = Vector2.new(-aw, ah)
			end
			Variant.tint(pic, opt.variant)
			if opt.tint then
				pic.ImageColor3 = opt.tint
			end
			label.Visible = false
			still = pic
		else
			pic:Destroy()
		end
	end
	local anim = Anim.resolve(def, opt.anim or "idle")
	local after = if opt.next then Anim.resolve(def, opt.next) else nil
	local halfW, top = 1, 1
	for _, a in ipairs({ anim, after or anim }) do
		for _, f in ipairs(def.anims[a.source].frames) do
			if f then
				halfW = math.max(halfW, def.cellW / 2 - f[6], f[6] + f[4] - def.cellW / 2)
				top = math.max(top, def.cellH - f[7])
			end
		end
	end
	local pad = opt.pad or 0
	local scale = math.min((h - pad) * 0.96 / top, w * 0.48 / halfW)
	local dur = Anim.duration(anim)
	local sparkle: ((number) -> ())? = nil
	if Variant.special(opt.variant) then -- estrelinhas em cima do corpo, não da caixa toda
		local bw, bh = math.min(w, halfW * 1.6 * scale), math.min(h - pad, Anim.contentHeight(def) * scale)
		local zone = Kit.frame(parent, (w - bw) / 2, h - pad - bh, bw, bh)
		zone.ZIndex = 5
		sparkle = Variant.sparkles(zone, opt.variant, bw, bh, math.max(1, h / 90))
	end
	local t0 = 0 -- a animação começa do início quando aparece, mesmo que tenha chegado depois
	return function(time: number)
		if still then
			if not Images.heroReady(heroId, special) then
				return
			end
			still:Destroy() -- chegou a animação: troca o retrato por ela
			still = nil
			label.Visible = true
			t0 = time
		end
		local t = time - t0
		local a, tt = anim, t
		if t > dur then
			if after then
				a, tt = after, t - dur
			elseif opt.loopAfter then
				tt = math.min(dur, t % (dur + opt.loopAfter))
			end
		end
		Sprite.draw(label, heroId, a, tt, w / 2, h - pad, scale, opt.flip == true, 1)
		if sparkle then
			sparkle(t)
		end
	end
end

-- Põe num ImageLabel o retrato do herói ou, se ele não tem, o primeiro quadro parado.
-- Devolve largura e altura da arte (nil = herói sem imagem).
function Sprite.still(label: ImageLabel, heroId: string, variant: string?): (number?, number?)
	local def = Atlas.heroes[heroId]
	if not def then
		return nil, nil
	end
	local name = `portrait_{heroId}`
	if def.portrait and Images.has(name) then
		label.Image = Images.get(Variant.image(name, variant))
		label.ImageRectOffset = Vector2.zero
		label.ImageRectSize = Vector2.zero
		return def.portrait[1], def.portrait[2]
	end
	local f = def.anims.idle.frames[1]
	local lite = Images.useLite(heroId)
	local src = if lite then def.anims.idle.lite[1] else f
	label.Image = Images.get(Variant.image(Images.heroPage(heroId, src[1], lite), variant))
	label.ImageRectOffset = Vector2.new(src[2], src[3])
	label.ImageRectSize = Vector2.new(src[4], src[5])
	return f[4], f[5]
end

-- Retrato parado apoiado embaixo da caixa (cards)
function Sprite.portrait(parent: Instance, heroId: string, w: number, h: number, variant: string?): ImageLabel
	local label = Kit.make("ImageLabel", { BackgroundTransparency = 1, Parent = parent })
	local aw, ah = Sprite.still(label, heroId, variant)
	if aw and ah then
		local k = math.min(h * 1.1 / ah, w * 1.3 / aw)
		label.Size = UDim2.fromOffset(aw * k, ah * k)
		label.Position = UDim2.fromOffset((w - aw * k) / 2, h + 4 - ah * k)
	end
	Variant.tint(label, variant)
	return label
end

return Sprite
