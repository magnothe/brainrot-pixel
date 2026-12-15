import { describe, it, expect } from 'vitest';
import { createNewSave, collectIdle } from './save.js';
import {
  dayKey, msToNextDay, shopOffers, buyOffer, claimFreeGems, featuredSealHero, missionList, claimMission,
  allMissionsState, claimAllBonus, missionsBadge, shopBadge,
} from './daily.js';
import { bagList, eatItem, itemDef } from './items.js';
import { balance, roster } from './testUtils.js';

const DAY = 86_400_000;
const fresh = () => createNewSave(balance, 0, 7);

describe('dia', () => {
  it('muda à meia-noite local', () => {
    const tz = 180; // UTC-3
    const midnight = 20000 * DAY + tz * 60_000; // 00:00 local
    expect(dayKey(midnight - 1, tz)).toBe(19999);
    expect(dayKey(midnight, tz)).toBe(20000);
    expect(msToNextDay(midnight + 1000, tz)).toBe(DAY - 1000);
  });
});

describe('loja', () => {
  it('gemas grátis 1× por dia', () => {
    const s = fresh();
    const g = s.wallet.gems;
    expect(shopBadge(s, 1)).toBe(1);
    expect(claimFreeGems(s, 1, balance)).toBe(balance.shop.freeGems);
    expect(claimFreeGems(s, 1, balance)).toBe(0);
    expect(shopBadge(s, 1)).toBe(0);
    expect(claimFreeGems(s, 2, balance)).toBe(balance.shop.freeGems);
    expect(s.wallet.gems).toBe(g + 2 * balance.shop.freeGems);
  });

  it('compra com Moedas de Brainrot, respeita limite e saldo; zera no dia seguinte', () => {
    const s = fresh();
    s.wallet.brainCoins = 1000;
    const offer = balance.shop.offers.find((o) => o.id === 'scroll_l');
    for (let i = 0; i < offer.limit; i++) expect(buyOffer(s, 'scroll_l', roster, 1, balance).ok).toBe(true);
    expect(buyOffer(s, 'scroll_l', roster, 1, balance)).toMatchObject({ ok: false, reason: 'soldOut' });
    expect(s.inventory.scroll_l).toBe(offer.limit);
    expect(s.wallet.brainCoins).toBe(1000 - offer.limit * offer.price);
    expect(buyOffer(s, 'scroll_l', roster, 2, balance).ok).toBe(true);
    s.wallet.brainCoins = 0;
    expect(buyOffer(s, 'scroll_m', roster, 2, balance)).toMatchObject({ ok: false, reason: 'noMoney' });
  });

  it('Selo do herói em destaque: muda por dia, só heróis seus abaixo do +5', () => {
    const s = fresh();
    s.wallet.brainCoins = 999;
    const days = new Set();
    for (let d = 0; d < 30; d++) days.add(featuredSealHero(s, roster, d, balance).id);
    expect(days.size).toBeGreaterThan(1);
    for (const id of days) expect(s.heroes[id]).toBeTruthy();
    const hero = featuredSealHero(s, roster, 5, balance);
    const r = buyOffer(s, 'seal', roster, 5, balance);
    expect(r).toMatchObject({ ok: true, got: { heroId: hero.id, seal: 1 } });
    for (const h of Object.values(s.heroes)) h.seals = 5;
    expect(featuredSealHero(s, roster, 6, balance)).toBe(null);
    expect(shopOffers(s, roster, 6, balance).some((o) => o.id === 'seal')).toBe(false);
  });
});

describe('missões', () => {
  it('progresso conta a partir do começo do dia e dá ~245 gemas', () => {
    const s = fresh();
    s.stats.wavesWon = 100; // antes do dia
    let list = missionList(s, 10, balance);
    expect(list.find((m) => m.id === 'waves').progress).toBe(0);
    s.stats.wavesWon += 25;
    s.stats.summons += 1;
    s.stats.levelUps += 2;
    s.stats.storyWins = 3;
    s.idle.pending = { minutes: 5, gold: 10, xp: 1 };
    collectIdle(s, balance);
    list = missionList(s, 10, balance);
    expect(list.every((m) => m.done)).toBe(true);
    expect(missionsBadge(s, 10, balance)).toBe(5);
    const g0 = s.wallet.gems;
    let total = 0;
    for (const m of list) total += claimMission(s, m.id, 10, balance);
    expect(claimMission(s, 'waves', 10, balance)).toBe(0);
    expect(allMissionsState(s, 10, balance).ready).toBe(true);
    total += claimAllBonus(s, 10, balance).gems;
    expect(claimAllBonus(s, 10, balance)).toBe(null);
    expect(total).toBe(245);
    expect(s.wallet.gems).toBe(g0 + 245);
    expect(s.inventory.raid_key).toBe(1);
    // dia novo: tudo zera
    list = missionList(s, 11, balance);
    expect(list.every((m) => !m.done && !m.claimed)).toBe(true);
  });
});

describe('bolsa', () => {
  it('lista o catálogo com quantidades e filtra por aba', () => {
    const s = fresh();
    s.inventory = { scroll_m: 3, raid_key: 1, misterio: 2 };
    const all = bagList(s, 'all');
    expect(all.find((x) => x.def.id === 'scroll_m').qty).toBe(3);
    expect(all.find((x) => x.def.id === 'scroll_s').qty).toBe(0);
    expect(all.some((x) => x.def.id === 'misterio')).toBe(true);
    expect(bagList(s, 'material').every((x) => x.def.type === 'material')).toBe(true);
    expect(bagList(s, 'consumable').some((x) => x.def.id === 'raid_key')).toBe(false);
  });

  it('comer Fatia de Pizza gasta 1', () => {
    const s = fresh();
    expect(eatItem(s, 'pizza_slice')).toBe(false);
    s.inventory.pizza_slice = 2;
    expect(eatItem(s, 'pizza_slice')).toBe(true);
    expect(s.inventory.pizza_slice).toBe(1);
    expect(eatItem(s, 'scroll_s')).toBe(false);
    expect(itemDef('raid_key').type).toBe('material');
  });
});
