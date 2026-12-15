// Loja Premium: pacotes em Robux, compras com gemas, passes, cartão diário e Turbo. Puro.
// No Roblox, grantRobux() é o que roda dentro do ProcessReceipt (sempre no servidor):
// o mesmo recibo nunca entrega duas vezes.
import store from './data/store.json';
import { addItems } from './save.js';
import { SKINS, canBuySkin, giveSkin, isDailySkin, ownedSkins, promoRobux, skinDef } from './skins.js';
import { addVariant } from './variants.js';
import { funds, pay } from './wallet.js';

export const STORE = store;
// cada skin tem a oferta normal e a do dia (_promo), que só vale no dia em que ela está em promoção
const SKIN_OFFERS = SKINS.flatMap((s) => [
  { id: s.id, skinId: s.id, tab: 'skins', robux: s.robux, icon: 'star', once: true, skin: true },
  { id: `${s.id}_promo`, skinId: s.id, tab: 'skins', robux: promoRobux(s), icon: 'star', once: true, skin: true, promo: true },
]);
const MAX_RECEIPTS = 200;

export function ensureStore(save) {
  save.store ??= {};
  const s = save.store;
  s.receipts ??= [];
  s.bought ??= {};
  s.passes ??= {};
  s.card ??= { daysLeft: 0, lastDay: null };
  s.turboUntil ??= 0;
  return s;
}

export function robuxOffers(save, tab) {
  const s = ensureStore(save);
  return [...STORE.robux, ...SKIN_OFFERS]
    .filter((p) => !tab || p.tab === tab)
    .map((p) => {
      let owned = !!p.once && !!s.bought[p.id];
      if (p.pass) owned = !!s.passes[p.pass] || (p.pass === 'speed3' && maxSpeed(save) >= 3); // já vem no 5× e no Passe Brainrot
      if (p.hero) owned = !!save.heroes[p.hero.id]?.variants?.[p.hero.variant];
      if (p.skin) owned = !!ownedSkins(save)[p.skinId]; // também dá para comprar com moeda do jogo
      return { ...p, owned, double: !!p.firstDouble && !s.bought[p.id] };
    });
}

export function gemOffers(save, balance, tab) {
  const have = funds(save, 'gems', balance);
  return STORE.gems.filter((p) => !tab || p.tab === tab).map((p) => ({ ...p, ok: have >= p.gems }));
}

function give(save, grant = {}, mult = 1) {
  save.wallet.gems += (grant.gems ?? 0) * mult;
  save.wallet.gold += grant.gold ?? 0;
  save.freeSummons += grant.freeSummons ?? 0;
  addItems(save, grant.items);
}

/** Herói comprado: já vem com a variante e, no mínimo, no nível do pacote. */
function giveHero(save, { id, variant, level }, now) {
  const owned = (save.heroes[id] ??= { level: 1, seals: 0, copies: 1, obtainedAt: now });
  if (owned.level < level) {
    owned.level = level;
    owned.xp = 0;
  }
  addVariant(owned, variant);
}

/** Maior velocidade de batalha liberada: até 2× grátis; 3× e 5× com passe (o Passe Brainrot inclui o 3×). */
export function maxSpeed(save) {
  const { passes } = ensureStore(save);
  return passes.speed5 ? 5 : passes.speed3 || passes.vip ? 3 : 2;
}

/**
 * Entrega um produto já pago em Robux.
 * @returns {{ok:boolean, reason?:string, duplicate?:boolean, gems?:number}}
 */
export function grantRobux(save, productId, receiptId, now = 0, day = null) {
  const s = ensureStore(save);
  if (s.receipts.includes(receiptId)) return { ok: true, duplicate: true };
  const p = robuxOffers(save).find((x) => x.id === productId);
  if (!p) return { ok: false, reason: 'missing' };
  if (p.owned) return { ok: false, reason: 'owned' };
  if (p.skin && !canBuySkin(save, p.skinId)) return { ok: false, reason: 'noHero' };
  if (p.promo && day != null && !isDailySkin(p.skinId, day)) return { ok: false, reason: 'promoOver' };
  const mult = p.double ? 2 : 1;
  give(save, p.grant, mult);
  if (p.hero) giveHero(save, p.hero, now);
  if (p.pass) s.passes[p.pass] = true;
  if (p.skin) giveSkin(save, p.skinId);
  if (p.card) s.card.daysLeft += p.card.days;
  s.bought[p.id] = (s.bought[p.id] ?? 0) + 1;
  s.receipts = [...s.receipts, receiptId].slice(-MAX_RECEIPTS);
  return { ok: true, gems: (p.grant?.gems ?? 0) * mult };
}

/**
 * Quanto o pacote valeria em Robux comprando tudo separado, pelos preços da própria loja: gemas e ouro pelo
 * pacote mais barato, invocação grátis pelo preço de uma invocação, pergaminho grande pelo preço em gemas, cartão
 * pelas gemas de todos os dias e a skin do dia pelo preço normal. null = não dá para comparar (passe, herói).
 */
export function offerWorth(p, balance) {
  if (p.promo) return skinDef(p.skinId)?.robux ?? null;
  const g = STORE.robux.find((x) => x.id === 'gems_1');
  const o = STORE.robux.find((x) => x.id === 'rgold_1');
  const sc = STORE.gems.find((x) => x.id === 'scrolls_1');
  const gemRate = g.grant.gems / g.robux;
  const goldRate = o.grant.gold / o.robux;
  const scrollGems = sc.gems / sc.grant.items.scroll_l;
  let gems = 0;
  let gold = 0;
  if (p.grant) {
    gems += (p.grant.gems ?? 0) * (p.double ? 2 : 1);
    gems += (p.grant.freeSummons ?? 0) * balance.gacha.costs['1'];
    gems += (p.grant.items?.scroll_l ?? 0) * scrollGems;
    gold += p.grant.gold ?? 0;
  }
  if (p.card) gems += p.card.days * p.card.gemsPerDay;
  const value = Math.floor(gems / gemRate + gold / goldRate);
  return value > 0 ? value : null;
}

/** Desconto de verdade em relação a offerWorth (só mostra a partir de 15%). */
export function offerSaving(p, balance) {
  const value = offerWorth(p, balance);
  if (!value || p.robux > value * 0.85) return null;
  return { value, pct: Math.floor((1 - p.robux / value) * 100) };
}

/** Compra com gemas (ouro, pergaminhos, Turbo). */
export function buyWithGems(save, id, balance, now) {
  const p = gemOffers(save, balance).find((x) => x.id === id);
  if (!p) return { ok: false, reason: 'missing' };
  if (!p.ok) return { ok: false, reason: 'noGems', missing: p.gems - funds(save, 'gems', balance) };
  pay(save, 'gems', p.gems, balance);
  give(save, p.grant);
  if (p.turboMinutes) {
    const s = ensureStore(save);
    s.turboUntil = Math.max(now, s.turboUntil) + p.turboMinutes * 60_000; // comprar de novo soma tempo
  }
  return { ok: true };
}

// ------------------------------------------------------------ cartão diário

export function cardReady(save, day) {
  const c = ensureStore(save).card;
  return c.daysLeft > 0 && c.lastDay !== day;
}

/** Gemas do dia do Cartão da Nonna. Dia sem entrar no jogo não é perdido: só conta quando coleta. */
export function claimCard(save, day) {
  if (!cardReady(save, day)) return 0;
  const gems = STORE.robux.find((p) => p.card).card.gemsPerDay;
  const c = save.store.card;
  c.daysLeft -= 1;
  c.lastDay = day;
  save.wallet.gems += gems;
  return gems;
}

// ------------------------------------------------------------ multiplicadores

export function turboLeft(save, now) {
  return Math.max(0, ensureStore(save).turboUntil - now);
}

/** Multiplicadores ativos. O Turbo vale só jogando (não no baú de quando você está fora). */
export function rewardMults(save, now, { idle = false } = {}) {
  const s = ensureStore(save);
  const m = { gold: 1, xp: 1, scroll: 1, gems: 1 };
  const apply = (b) => Object.entries(b).forEach(([k, v]) => (m[k] *= v));
  for (const [id, b] of Object.entries(STORE.passes)) if (s.passes[id]) apply(b);
  if (!idle && turboLeft(save, now) > 0) apply(STORE.turbo);
  return m;
}

/** Recompensa com os multiplicadores aplicados. */
export function boostReward(save, reward, now, opts) {
  const m = rewardMults(save, now, opts);
  const items = Object.fromEntries(
    Object.entries(reward.items ?? {}).map(([id, n]) => [id, id.startsWith('scroll_') ? n * m.scroll : n]),
  );
  const times = (k) => Math.round((reward[k] ?? 0) * m[k]);
  return { ...reward, gold: times('gold'), xp: times('xp'), gems: times('gems'), items };
}
