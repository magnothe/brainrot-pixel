--!strict
-- Sons e música, os mesmos da web. Os efeitos moram num arquivo só: cada um toca o seu pedaço e para.
-- Sem os áudios enviados (Data/AudioIds vazio) tudo aqui fica em silêncio.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Battle = require(Shared.Core.Battle)
local AudioIds = require(Shared.Data.AudioIds)
local Sounds = require(Shared.Data.Sounds)

local Sfx = {}

local VOICES = 12 -- efeitos ao mesmo tempo
local TAIL = 0.1 -- sobra depois do fim do efeito; no arquivo há silêncio ali

-- Intervalo mínimo entre repetições do mesmo som (evita barulheira com muitos golpes)
local THROTTLE = { hit = 0.045, crit = 0.06, heal = 0.08, coin = 0.05, blip = 0.03, click = 0.03, death = 0.05 }

local EVENTS = {
	heal = "heal",
	shield = "shield",
	stun = "stun",
	taunt = "taunt",
	ult = "ult",
	blast = "blast",
	waveWin = "coin",
	storyWaveWin = "coin",
	stageWin = "win",
	stageLose = "lose",
	waveLose = "lose",
}

type Voice = { sound: Sound, busyUntil: number }

local volume, musicVolume = 0.8, 0.6
local lastPlayed: { [string]: number } = {}
local voices: { Voice } = {}
local song: Sound? = nil
local theme = ""

local function newSound(id: string, looped: boolean): Sound
	local s = Instance.new("Sound")
	s.SoundId = id
	s.Looped = looped
	s.Parent = SoundService
	return s
end

if AudioIds.sfx then
	for i = 1, VOICES do
		voices[i] = { sound = newSound(AudioIds.sfx, false), busyUntil = 0 }
	end
end

-- Toca um efeito pelo nome
function Sfx.play(name: string)
	local clip = Sounds.sfx[name]
	local now = os.clock()
	if #voices == 0 or not clip or volume <= 0 or now - (lastPlayed[name] or -1) < ((THROTTLE :: any)[name] or 0) then
		return
	end
	lastPlayed[name] = now
	local v = voices[1] -- a primeira livre, ou a que termina antes
	for _, x in ipairs(voices) do
		if x.busyUntil < v.busyUntil then
			v = x
		end
	end
	local length = clip[2] + TAIL
	local busyUntil = now + length
	v.busyUntil = busyUntil
	v.sound:Stop()
	v.sound.Volume = volume * Sounds.sfxGain
	v.sound.TimePosition = clip[1]
	v.sound:Play()
	task.delay(length, function()
		if v.busyUntil == busyUntil then -- ninguém reaproveitou esta voz
			v.sound:Stop()
		end
	end)
end

-- Abertura da caixa de pizza: mais notas quanto mais rara
function Sfx.open(rarity: string)
	Sfx.play(`open{rarity}`)
end

-- Som de um evento da batalha
function Sfx.event(ev: any, battle: any)
	local kind = ev.type
	if kind == "damage" then
		Sfx.play(if ev.crit then "crit" else "hit")
	elseif kind == "death" then
		local u = Battle.unitById(battle, ev.uid)
		Sfx.play(if u and u.isBoss then "bossDown" else "death")
	elseif kind == "waveStart" then
		Sfx.play(if ev.boss then "boss" else "wave")
	elseif (EVENTS :: any)[kind] then
		Sfx.play((EVENTS :: any)[kind])
	end
end

-- Música de fundo. Todos os cenários tocam a mesma ("Na Gruta do Rei da Montanha", em 8-bit), então trocar de
-- cenário não recomeça a música. As músicas antigas de cada cenário só tocam se a nova não tiver sido enviada.
function Sfx.music(id: string)
	local asset = AudioIds.music_rei or AudioIds[`music_{id}`]
	if asset == theme then
		return
	end
	theme = asset or ""
	if song then
		song:Destroy()
		song = nil
	end
	if asset then
		local s = newSound(asset, true)
		s.Volume = volume * musicVolume * Sounds.musicGain
		s:Play()
		song = s
	end
end

-- Controles de volume das Configurações (0 a 1). O primeiro vale para tudo, como na web.
function Sfx.volumes(all: number, music: number)
	volume, musicVolume = all, music
	if song then
		song.Volume = all * music * Sounds.musicGain
	end
end

return Sfx
