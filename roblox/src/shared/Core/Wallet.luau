--!strict
-- Carteira: quanto o jogador pode gastar e como se gasta.
-- save.endless = conta de desenvolvedor (server/Developers): para ela, as moedas de balance.infiniteWallet não acabam.
local Wallet = {}

-- Também vale para "scrolls" (pergaminhos, que ficam no inventário)
function Wallet.isInfinite(save: any, currency: string, balance: any): boolean
	return save.endless == true and table.find(balance.infiniteWallet or {}, currency) ~= nil
end

function Wallet.funds(save: any, currency: string, balance: any): number
	return if Wallet.isInfinite(save, currency, balance) then math.huge else save.wallet[currency] or 0
end

function Wallet.pay(save: any, currency: string, price: number, balance: any)
	if not Wallet.isInfinite(save, currency, balance) then
		save.wallet[currency] -= price
	end
end

return Wallet
