import { describe, it, expect } from 'vitest';
import { rollRarity, summon, featuredBanner, ensureGachaState, shouldStopAuto, oddsTable, canSummon, luckyRates, pullCost } from './gacha.js';
import { createNewSave } from './save.js';
import { createRng } from './rng.js';
import { rarityIndex } from './roster.js';
import { balance, roster, manifest } from './testUtils.js';

const NOW = 1_700_000_000_000;
const realIds = new Set(Object.keys(manifest.characters));
// pool "completo" para testes: finge que todos têm sprite
const fullRoster = roster.map((h) => ({ ...h, sprites: 'pronto' }));
const allIds = new Set(fullRoster.map((h) => h.id));
const ctxFull = { roster: fullRoster, manifestIds: allIds, balance, now: NOW };
const ctxReal = { roster, manifestIds: realIds, balance, now: NOW };

function richSave(seed = 1) {
  const s = createNewSave(balance, NOW, seed);
  s.wallet.gems = 10_000_000;
  return s;
}

describe('gacha', () => {
  it('100 mil sorteios batem com as chances', () => {
    const rng = createRng(2024);
    const counts = { Comum: 0, Raro: 0, Epico: 0, Lendario: 0, Mitico: 0 };
    const N = 100_000;
    for (let i = 0; i < N; i++) counts[rollRarity(rng, balance.gacha.rates)]++;
    for (const [r, pct] of Object.entries(balance.gacha.rates)) {
      const got = (counts[r] / N) * 100;
      // tolerância de ~4 desvios-padrão
      const sd = Math.sqrt((pct / 100) * (1 - pct / 100) / N) * 100;
      expect(Math.abs(got - pct)).toBeLessThan(4 * sd + 0.01);
    }
  });

  it('custos: ×1 = 100, ×10 = 950, ×50 = 4500', () => {
    for (const [n, c] of [[1, 100], [10, 950], [50, 4500]]) {
      const s = createNewSave(balance, NOW, 1);
      s.wallet.gems = 5000;
      const r = summon(s, { count: n }, ctxFull);
      expect(r.cost).toBe(c);
      expect(s.wallet.gems).toBe(5000 - c);
      expect(r.results).toHaveLength(n);
    }
  });

  it('com ouro: ×1 = 2500 e ×10 = 24000, sem ×50; falta de ouro tem motivo próprio', () => {
    const real = { ...balance, infiniteWallet: [] }; // sem a carteira infinita de teste
    const ctx = { ...ctxFull, balance: real };
    const s = createNewSave(real, NOW, 1);
    s.wallet.gold = 30_000;
    s.wallet.gems = 0;
    const r = summon(s, { count: 10, currency: 'gold' }, ctx);
    expect(r.cost).toBe(24000);
    expect(s.wallet.gold).toBe(6000);
    expect(r.results).toHaveLength(10);
    expect(summon(s, { count: 1, currency: 'gold' }, ctx).cost).toBe(2500);
    expect(summon(s, { count: 1, currency: 'gold' }, ctx).cost).toBe(2500);
    expect(summon(s, { count: 1, currency: 'gold' }, ctx).error).toBe('noGold');
    expect(s.wallet.gold).toBe(1000);
    expect(summon(s, { count: 50, currency: 'gold' }, ctx).error).toBe('invalid');
    expect(summon(s, { count: 1, currency: 'brainCoins' }, ctx).error).toBe('invalid');
    expect(pullCost(1, balance, 2, 'gold')).toBe(5000);
  });

  it('sem gemas não invoca; invocação grátis usa o contador', () => {
    const s = createNewSave(balance, NOW, 1);
    s.wallet.gems = 50;
    s.freeSummons = 3;
    expect(summon(s, { count: 1 }, ctxFull).error).toBe('noGems');
    expect(summon(s, { count: 10, free: true }, ctxFull).error).toBe('noFree');
    expect(summon(s, { count: 1, free: true }, ctxFull).ok).toBe(true);
    expect(s.freeSummons).toBe(2);
    expect(s.wallet.gems).toBe(50);
  });

  it('×10 sempre tem pelo menos 1 Épico ou melhor', () => {
    const s = richSave(7);
    for (let i = 0; i < 2000; i++) {
      const { results } = summon(s, { count: 10 }, ctxFull);
      expect(results.some((r) => rarityIndex(r.rarity) >= rarityIndex('Epico'))).toBe(true);
    }
  });

  it('pity: Mítico nunca passa de 150 e Lendário+ nunca passa de 50', () => {
    const s = richSave(11);
    let sinceMythic = 0;
    let sinceLegend = 0;
    let maxM = 0;
    let maxL = 0;
    for (let i = 0; i < 3000; i++) {
      for (const r of summon(s, { count: 10 }, ctxFull).results) {
        sinceMythic++;
        sinceLegend++;
        if (r.rarity === 'Mitico') {
          maxM = Math.max(maxM, sinceMythic);
          sinceMythic = 0;
        }
        if (rarityIndex(r.rarity) >= rarityIndex('Lendario')) {
          maxL = Math.max(maxL, sinceLegend);
          sinceLegend = 0;
        }
      }
    }
    expect(maxM).toBeLessThanOrEqual(150);
    expect(maxL).toBeLessThanOrEqual(50);
    expect(maxM).toBe(150); // a garantia chegou a ser usada
  });

  it('contador compartilhado entre os banners', () => {
    const s = richSave(3);
    summon(s, { banner: 'standard', count: 10 }, ctxFull);
    const g = ensureGachaState(s);
    const before = g.total;
    summon(s, { banner: 'featured', count: 10 }, ctxFull);
    expect(g.total).toBe(before + 10);
  });

  it('repetido vira Selo até +5, depois Moedas de Brainrot', () => {
    const s = richSave(5);
    const only = [{ id: 'solo', name: 'Solo', class: 'Melee', rarity: 'Comum', sprites: 'pronto' }];
    const ctx = { roster: only, manifestIds: new Set(['solo']), balance, now: NOW };
    s.gacha = { pityMythic: 0, pityLegendary: 0, total: 0, rng: createRng(1) };
    // força sempre Comum
    const b2 = { ...balance, gacha: { ...balance.gacha, rates: { Comum: 100, Raro: 0, Epico: 0, Lendario: 0, Mitico: 0 }, pityMythic: 1e9, pityLegendary: 1e9, tenPullMinRarity: 'Comum' } };
    ctx.balance = b2;
    const r = summon(s, { count: 10 }, ctx).results;
    expect(r[0].isNew).toBe(true);
    expect(r.slice(1, 6).map((x) => x.seal)).toEqual([1, 2, 3, 4, 5]);
    expect(r[6].coins).toBe(balance.gacha.dupCoins.Comum);
    expect(s.heroes.solo.seals).toBe(5);
    expect(s.heroes.solo.copies).toBe(10);
  });

  it('raridade sem herói com sprite vira item de consolação', () => {
    const s = richSave(9);
    // nenhum Comum com sprite (independe de quais folhas já chegaram)
    const semComum = roster.map((e) => (e.rarity === 'Comum' ? { ...e, sprites: 'pendente' } : e));
    const { results } = summon(s, { count: 50 }, { ...ctxReal, roster: semComum });
    const comuns = results.filter((r) => r.rarity === 'Comum');
    expect(comuns.length).toBeGreaterThan(0);
    for (const r of comuns) {
      expect(r.heroId).toBeNull();
      expect(r.fallback.items).toEqual({ scroll_s: 1 });
    }
    expect(s.inventory.scroll_s).toBe(comuns.length);
    // pendentes nunca saem
    for (const r of results) if (r.heroId) expect(realIds.has(r.heroId)).toBe(true);
  });

  it('garantia de Lendário+ entrega herói mesmo sem Lendários com sprite', () => {
    const s = richSave(13);
    const res = summon(s, { count: 50 }, ctxReal).results;
    expect(res.some((r) => r.heroId && r.rarity === 'Mitico')).toBe(true);
  });

  it('destaque: 2 heróis Lendário/Mítico, trocam por período, com chance aumentada', () => {
    const pool = fullRoster;
    const a = featuredBanner(pool, NOW, balance);
    expect(a.heroes).toHaveLength(2);
    for (const h of a.heroes) expect(rarityIndex(h.rarity)).toBeGreaterThanOrEqual(rarityIndex('Lendario'));
    expect(a.endsAt).toBeGreaterThan(NOW);
    const odds = oddsTable(pool, balance, 'featured', NOW);
    const leg = odds.find((o) => o.rarity === a.heroes[0].rarity);
    const f = leg.heroes.find((h) => h.featured);
    const nf = leg.heroes.find((h) => !h.featured);
    expect(f.rate).toBeGreaterThan(nf.rate);
    const sum = odds.flatMap((o) => o.heroes).reduce((x, h) => x + h.rate, 0);
    expect(sum).toBeCloseTo(100, 5);
  });

  it('automática para em Lendário+ ou sem gemas', () => {
    const s = richSave(1);
    expect(shouldStopAuto(s, [{ rarity: 'Lendario', heroId: 'x' }], balance)).toBe('gotRare');
    expect(shouldStopAuto(s, [{ rarity: 'Epico', heroId: 'x' }], balance)).toBeNull();
    s.wallet.gems = 900;
    expect(shouldStopAuto(s, [], balance)).toBe('noGems');
    expect(canSummon(s, 10, {}, balance)).toBe('noGems');
  });

  it('determinístico: mesmo save → mesmos resultados', () => {
    const a = richSave(77);
    const b = richSave(77);
    expect(summon(a, { count: 50 }, ctxFull).results).toEqual(summon(b, { count: 50 }, ctxFull).results);
  });

  it('Sorte multiplica Lendário e Mítico, soma 100 e não mexe no Épico', () => {
    const base = balance.gacha.rates;
    expect(luckyRates(base, 1)).toEqual(base);
    for (const { mult } of balance.gacha.luck) {
      const r = luckyRates(base, mult);
      expect(r.Mitico).toBeCloseTo(base.Mitico * mult);
      expect(r.Lendario).toBeCloseTo(base.Lendario * mult);
      expect(r.Epico).toBe(base.Epico);
      expect(Object.values(r).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
      expect(Math.min(...Object.values(r))).toBeGreaterThan(0);
      const listed = oddsTable(fullRoster, balance, 'standard', NOW, mult);
      for (const o of listed) expect(o.rate).toBeCloseTo(r[o.rarity]);
    }
  });

  it('Sorte cobra mais gemas e recusa valores que não existem', () => {
    expect([1, 2, 5, 10].map((l) => pullCost(10, balance, l))).toEqual([950, 1900, 4275, 7600]);
    const s = richSave(5);
    const before = s.wallet.gems;
    expect(summon(s, { count: 10, luck: 10 }, ctxFull).cost).toBe(7600);
    expect(before - s.wallet.gems).toBe(7600);
    expect(summon(s, { count: 1, luck: 1000 }, ctxFull).ok).toBe(false);
    s.wallet.gems = 7599;
    expect(canSummon(s, 10, { luck: 10 }, balance)).toBe('noGems');
    s.freeSummons = 1;
    expect(summon(s, { count: 1, free: true, luck: 10 }, ctxFull).ok).toBe(false);
  });

  it('Sorte ×10 rende a chance anunciada de Lendário+', () => {
    const rng = createRng(99);
    const rates = luckyRates(balance.gacha.rates, 10);
    let hits = 0;
    for (let i = 0; i < 50_000; i++) if (rarityIndex(rollRarity(rng, rates)) >= rarityIndex('Lendario')) hits++;
    expect(hits / 50_000).toBeCloseTo(0.4, 1);
  });
});
