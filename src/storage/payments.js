// Pagamento da Loja Premium. Na web não existe Robux: a compra é simulada e nada é cobrado.
// No Roblox, troque por MarketplaceService:PromptProductPurchase / PromptGamePassPurchase
// e entregue o produto no servidor (ProcessReceipt → grantRobux).

export const PAYMENTS_ARE_TEST = true;

/** @returns {Promise<{ok:boolean, receiptId:string}>} */
export async function purchase(product) {
  return { ok: true, receiptId: `teste-${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` };
}
