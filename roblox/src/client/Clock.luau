--!strict
-- Hora do servidor para as telas: o relógio do aparelho pode estar errado.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Daily = require(Shared.Core.Daily)
local Text = require(Shared.Text)

local Clock = {}

function Clock.now(): number
	return workspace:GetServerTimeNow() * 1000
end

function Clock.today(): number
	return Daily.today(Clock.now())
end

-- "Renova em 5 h 12 min"
function Clock.resetIn(): string
	return Text.t("daily.resetIn", { time = Text.duration(math.floor(Daily.msToReset(Clock.now()) / 60000)) })
end

-- 3.725.000 ms → "1:02:05"
function Clock.short(ms: number): string
	local s = math.ceil(ms / 1000)
	local h = s // 3600
	local rest = string.format("%02d:%02d", s % 3600 // 60, s % 60)
	return if h > 0 then `{h}:{rest}` else rest
end

return Clock
