--!strict
-- Prêmio diário: um carimbo por dia, e com 7 o cartão recomeça. Pular um dia não perde nada: o cartão espera.
-- save.gift = { day = dia do último carimbo, count = carimbos desde sempre }
local Gifts = require("../Data/DailyGift")
local Save = require("./Save")

local DailyGift = {}

DailyGift.LIST = Gifts
DailyGift.DAYS = #Gifts

-- ready: dá para pegar hoje? next: qual carimbo é o de hoje (nil se já pegou). stamps: carimbos no cartão atual.
function DailyGift.state(save: any, day: number): { ready: boolean, next: number?, stamps: number }
	local gift = save.gift
	local count = if gift then gift.count else 0
	if not gift or day > gift.day then
		local stamps = count % DailyGift.DAYS
		return { ready = true, next = stamps + 1, stamps = stamps }
	end
	return { ready = false, next = nil, stamps = (count - 1) % DailyGift.DAYS + 1 }
end

-- Carimba o dia e entrega. Devolve o número do carimbo e o prêmio, ou nil se hoje já foi.
function DailyGift.claim(save: any, day: number, balance: any): (number?, any)
	local n = DailyGift.state(save, day).next
	if not n then
		return nil, nil
	end
	local reward = Gifts[n]
	save.gift = { day = day, count = (if save.gift then save.gift.count else 0) + 1 }
	save.freeSummons += reward.freeSummons or 0
	Save.applyReward(save, reward, balance)
	return n, reward
end

return DailyGift
