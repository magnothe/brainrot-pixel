--!strict
-- Carteira: quanto o jogador pode gastar e como se gasta.
-- balance.infiniteWallet lista as moedas infinitas (modo de teste); {} é o normal.
local Wallet = {}

-- Também vale para "scrolls" (pergaminhos, que ficam no inventário)
function Wallet.isInfinite(currency: string, balance: any): boolean
	return table.find(balance.infiniteWallet or {}, currency) ~= nil
end

function Wallet.funds(save: any, currency: string, balance: any): number
	return if Wallet.isInfinite(currency, balance) then math.huge else save.wallet[currency] or 0
end

function Wallet.pay(save: any, currency: string, price: number, balance: any)
	if not Wallet.isInfinite(currency, balance) then
		save.wallet[currency] -= price
	end
end

return Wallet
