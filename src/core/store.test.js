import { describe, expect, it } from 'vitest';
import { balance, hero } from './testUtils.js';
import { createNewSave, migrateSave } from './save.js';
import { STORE, maxSpeed, boostReward, buyWithGems, cardReady, claimCard, grantRobux, offerSaving, offerWorth, robuxOffers, turboLeft } from './store.js';

const fresh = () => createNewSave(balance, 0, 1);

describe('loja premium', () => {
  it('o mesmo recibo entrega só uma vez', () => {
    const s = fresh();
    const g = s.wallet.gems;
    grantRobux(s, 'gems_2', 'r1');
    expect(s.wallet.gems).toBe(g + 10000); // primeira compra em dobro
    expect(grantRobux(s, 'gems_2', 'r1').duplicate).toBe(true);
    expect(s.wallet.gems).toBe(g + 10000);
    grantRobux(s, 'gems_2', 'r2');
    expect(s.wallet.gems).toBe(g + 10000 + 5000);
  });

  it('kit do novato e passes só podem ser comprados uma vez', () => {
    const s = fresh();
    expect(grantRobux(s, 'starter', 'a').ok).toBe(true);
    expect(s.inventory.scroll_l).toBe(5);
    expect(grantRobux(s, 'starter', 'b').reason).toBe('owned');
    grantRobux(s, 'pass_gold', 'c');
    expect(robuxOffers(s).find((p) => p.id === 'pass_gold').owned).toBe(true);
  });

  it('passe e Turbo multiplicam; o Turbo acaba e não vale no baú idle', () => {
    const s = fresh();
    const r = { gold: 100, xp: 10, gems: 5, items: { scroll_s: 1, raid_key: 1 } };
    s.wallet.gems = 80;
    expect(buyWithGems(s, 'turbo', balance, 1000).ok).toBe(true);
    expect(s.wallet.gems).toBe(0);
    expect(boostReward(s, r, 2000)).toMatchObject({ gold: 200, xp: 20, gems: 5, items: { scroll_s: 2, raid_key: 1 } });
    grantRobux(s, 'pass_gold', 'p');
    expect(boostReward(s, r, 2000).gold).toBe(400);
    expect(boostReward(s, r, 2000, { idle: true }).gold).toBe(200);
    expect(turboLeft(s, 1000 + 3_600_000)).toBe(0);
    expect(boostReward(s, r, 1000 + 3_600_000).xp).toBe(10);
  });

  it('sem gemas, diz quantas faltam e não entrega nada', () => {
    const s = fresh();
    s.wallet.gems = 30;
    const gold = s.wallet.gold;
    expect(buyWithGems(s, 'gold_1', balance, 0)).toEqual({ ok: false, reason: 'noGems', missing: 20 });
    expect(s.wallet.gold).toBe(gold);
  });

  it('cartão: uma coleta por dia e dias sem entrar não se perdem', () => {
    const s = fresh();
    expect(cardReady(s, 5)).toBe(false);
    grantRobux(s, 'card30', 'x');
    const g = s.wallet.gems;
    expect(claimCard(s, 5)).toBe(1200);
    expect(claimCard(s, 5)).toBe(0);
    expect(claimCard(s, 9)).toBe(1200);
    expect(s.wallet.gems).toBe(g + 2400);
    expect(s.store.card.daysLeft).toBe(28);
  });

  it('velocidade: 2× grátis; 3× e 5× com passe; o maior inclui o menor', () => {
    const s = fresh();
    expect(maxSpeed(s)).toBe(2);
    grantRobux(s, 'speed3', 'a');
    expect(maxSpeed(s)).toBe(3);
    grantRobux(s, 'speed5', 'b');
    expect(maxSpeed(s)).toBe(5);
    const s2 = fresh();
    grantRobux(s2, 'speed5', 'b');
    expect(grantRobux(s2, 'speed3', 'c').reason).toBe('owned');
  });

  it('Passe Brainrot: +50% de ouro, XP e gemas e o 3× incluído', () => {
    const s = fresh();
    grantRobux(s, 'vip', 'a');
    expect(boostReward(s, { gold: 101, xp: 10, gems: 25 }, 0)).toMatchObject({ gold: 152, xp: 15, gems: 38 });
    expect(maxSpeed(s)).toBe(3);
    expect(grantRobux(s, 'speed3', 'b').reason).toBe('owned');
    expect(grantRobux(s, 'speed5', 'c').ok).toBe(true);
  });

  it('herói OP: entra com variante e nível, sem rebaixar quem já tem', () => {
    const s = fresh();
    grantRobux(s, 'op_tralaleritos', 'a', 7);
    expect(s.heroes.los49).toMatchObject({ level: 30, variant: 'cosmic', obtainedAt: 7 });
    expect(grantRobux(s, 'op_tralaleritos', 'b').reason).toBe('owned');
    s.heroes.tungtung.level = 40;
    grantRobux(s, 'op_tungtung', 'c');
    expect(s.heroes.tungtung).toMatchObject({ level: 40, variant: 'rainbow' });
  });

  it('todo herói à venda existe no elenco', () => {
    for (const p of STORE.robux.filter((x) => x.hero)) expect(hero(p.hero.id)?.sprites).toBe('pronto');
  });

  it('pacotes maiores rendem mais por Robux', () => {
    for (const k of ['gems', 'gold']) {
      const rate = STORE.robux.filter((p) => p.tab === k).map((p) => p.grant[k] / p.robux);
      expect([...rate].sort((a, b) => a - b)).toEqual(rate);
    }
  });

  it('save antigo sem loja continua abrindo', () => {
    const old = fresh();
    delete old.store;
    const s = migrateSave(old, balance, 0);
    expect(boostReward(s, { gold: 1 }, 0).gold).toBe(1);
  });

  it('desconto mostrado é de verdade: valor dos itens comprados separados na própria loja', () => {
    const offers = robuxOffers(fresh());
    const combos = offers.filter((p) => p.tab === 'combos');
    expect(combos).toHaveLength(4);
    for (const p of combos) {
      const s = offerSaving(p, balance);
      expect(s.value).toBe(offerWorth(p, balance));
      expect(s.value).toBeGreaterThan(p.robux);
      expect(s.pct).toBe(Math.floor((1 - p.robux / s.value) * 100));
    }
    // pacote de gemas em preço cheio não ganha preço riscado; passe não tem como comparar
    expect(offerSaving({ ...offers.find((p) => p.id === 'gems_1'), double: false }, balance)).toBeNull();
    expect(offerWorth(offers.find((p) => p.id === 'vip'), balance)).toBeNull();
    const promo = offers.find((p) => p.id === 'skin_tungtung_promo');
    expect(offerSaving(promo, balance)).toEqual({ value: offers.find((p) => p.id === 'skin_tungtung').robux, pct: expect.any(Number) });
  });
});
