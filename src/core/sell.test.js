import { describe, expect, it } from 'vitest';
import { balance, hero, roster } from './testUtils.js';
import { grantHero } from './gacha.js';
import { migrateSave, createNewSave } from './save.js';
import { sellBlock, sellHero, sellPrice } from './sell.js';
import { giveSkin } from './skins.js';
import { grantRobux } from './store.js';
import { ensureWeapons, equipWeapon, weaponHolder } from './weapons.js';

// time: tralalero, tungtung, bombardiro; fora do time: 2 heróis a mais
const withBench = () => {
  const s = createNewSave(balance, 0, 1);
  s.heroes.ballerina07 = { level: 9, seals: 2, copies: 3, obtainedAt: 0 };
  s.heroes.cappuccino08 = { level: 1, seals: 0, copies: 1, obtainedAt: 0 };
  return s;
};

describe('vender herói por gemas', () => {
  it('todo herói tem preço, e raridade maior vale mais', () => {
    for (const h of roster) expect(sellPrice(h, balance), h.id).toBeGreaterThan(0);
    const p = ['Comum', 'Raro', 'Epico', 'Lendario', 'Mitico'].map((r) => balance.sell.gems[r]);
    expect([...p].sort((a, b) => a - b)).toEqual(p);
  });

  it('variante aumenta o preço: vale a melhor que o jogador tem', () => {
    const h = hero('ballerina07');
    const base = balance.sell.gems[h.rarity];
    expect(sellPrice(h, balance, { variant: 'normal' })).toBe(base);
    expect(sellPrice(h, balance, { variant: 'gold' })).toBe(base * 2);
    expect(sellPrice(h, balance, { variant: 'diamond' })).toBe(base * 4);
    expect(sellPrice(h, balance, { variant: 'rainbow' })).toBe(base * 8);
    expect(sellPrice(h, balance, { variant: 'cosmic' })).toBe(base * 15);
    const s = withBench();
    s.heroes.ballerina07.variant = 'rainbow';
    s.heroes.ballerina07.variants = { normal: true, gold: true, rainbow: true };
    const gems = s.wallet.gems;
    expect(sellHero(s, h, balance)).toEqual({ ok: true, gems: base * 8 });
    expect(s.wallet.gems).toBe(gems + base * 8);
  });

  it('vende: tira o herói, dá as gemas e marca como vendido', () => {
    const s = withBench();
    const gems = s.wallet.gems;
    const h = hero('ballerina07');
    const r = sellHero(s, h, balance);
    expect(r).toEqual({ ok: true, gems: sellPrice(h, balance) });
    expect(s.heroes.ballerina07).toBeUndefined();
    expect(s.wallet.gems).toBe(gems + sellPrice(h, balance));
    expect(s.sold.ballerina07).toBe(true);
  });

  it('cada herói só vende uma vez: se voltar na invocação, fica, mas não vende de novo', () => {
    const s = withBench();
    sellHero(s, hero('ballerina07'), balance);
    const back = grantHero(s, hero('ballerina07'), balance.gacha, 1);
    expect(back.isNew).toBe(true);
    expect(sellBlock(s, 'ballerina07', balance)).toBe('soldBefore');
    const gems = s.wallet.gems;
    expect(sellHero(s, hero('ballerina07'), balance).ok).toBe(false);
    expect(s.wallet.gems).toBe(gems);
    expect(s.heroes.ballerina07).toBeTruthy();
  });

  it('não vende quem está em qualquer time salvo', () => {
    const s = withBench();
    expect(sellBlock(s, 'tralalero', balance)).toBe('inTeam');
    s.teams[2].slots[0] = 'ballerina07';
    expect(sellBlock(s, 'ballerina07', balance)).toBe('inTeam');
  });

  it('sempre sobram pelo menos minKeep heróis', () => {
    const s = withBench();
    s.teams[0].slots = ['tralalero', null, null, null];
    expect(sellHero(s, hero('ballerina07'), balance).ok).toBe(true);
    expect(sellHero(s, hero('cappuccino08'), balance).ok).toBe(true);
    expect(Object.keys(s.heroes)).toHaveLength(balance.sell.minKeep);
    expect(sellBlock(s, 'tungtung', balance)).toBe('minHeroes');
  });

  it('não vende quem tem skin comprada nem herói comprado com Robux', () => {
    const s = withBench();
    giveSkin(s, 'skin_ballerina');
    expect(sellBlock(s, 'ballerina07', balance)).toBe('skin');
    expect(grantRobux(s, 'op_cappuccino', 'r1', 0).ok).toBe(true);
    expect(sellBlock(s, 'cappuccino08', balance)).toBe('paid');
  });

  it('a arma que ele usava volta para a Bolsa', () => {
    const s = withBench();
    const w = ensureWeapons(s);
    w.bag.push({ id: 7, kind: 'colher', grade: 5 });
    equipWeapon(s, 'ballerina07', 7);
    sellHero(s, hero('ballerina07'), balance);
    expect(w.bag.some((x) => x.id === 7)).toBe(true);
    expect(weaponHolder(s, 7)).toBeNull();
  });

  it('save antigo ganha a lista de vendidos vazia', () => {
    const old = createNewSave(balance, 0, 1);
    delete old.sold;
    expect(migrateSave(old, balance, 0).sold).toEqual({});
  });
});
