// Pagamento da Loja Premium. Na web não existe Robux: a compra é simulada, de graça, e por isso só vale
// para a conta de teste (testMode.js); os outros jogadores veem um aviso.
// No Roblox, troque por MarketplaceService:PromptProductPurchase / PromptGamePassPurchase
// e entregue o produto no servidor (ProcessReceipt → grantRobux).
import { isTestAccount } from './testMode.js';

/** Dá para comprar com Robux nesta conta? */
export const canPurchase = () => isTestAccount();

/** @returns {Promise<{ok:boolean, receiptId?:string}>} */
export async function purchase(product) {
  if (!canPurchase()) return { ok: false };
  return { ok: true, receiptId: `teste-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
}
