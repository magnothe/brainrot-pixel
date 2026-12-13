import { describe, expect, it } from 'vitest';
import { balance as base, manifest, roster } from './testUtils.js';
import { buyOffer } from './daily.js';
import { shouldStopAuto, summon } from './gacha.js';
import { levelUp } from './heroes.js';
import { createNewSave } from './save.js';
import { funds } from './wallet.js';

const infinite = { ...base, infiniteWallet: ['gold', 'gems'] };
const ctx = (balance) => ({ roster, manifestIds: new Set(Object.keys(manifest.characters)), balance, now: 0 });
const poor = () => {
  const s = createNewSave(base, 0, 1);
  s.wallet = { gold: 0, gems: 0, brainCoins: 0 };
  return s;
};

describe('carteira infinita', () => {
  it('invoca sem gemas e não mexe no saldo real', () => {
    const s = poor();
    expect(summon(s, { count: 10 }, ctx(infinite)).ok).toBe(true);
    expect(s.wallet.gems).toBe(0);
    expect(shouldStopAuto(s, [], infinite)).toBe(null);
  });

  it('sobe nível sem ouro, mas ainda gasta pergaminhos', () => {
    const s = poor();
    const id = Object.keys(s.heroes)[0];
    s.inventory = { scroll_l: 1 };
    expect(levelUp(s, id, infinite).levels).toBe(1);
    expect(s.wallet.gold).toBe(0);
    expect(s.inventory.scroll_l).toBe(0);
  });

  it('moeda fora da lista continua limitada', () => {
    const offer = base.shop.offers.find((o) => o.currency === 'brainCoins' && !o.seal);
    expect(buyOffer(poor(), offer.id, roster, 1, infinite).reason).toBe('noMoney');
  });

  it('moedas Brain e pergaminhos infinitos: compra e evolui sem gastar', () => {
    const all = { ...base, infiniteWallet: ['gold', 'gems', 'brainCoins', 'scrolls'] };
    const offer = base.shop.offers.find((o) => o.currency === 'brainCoins' && !o.seal);
    const s = poor();
    s.inventory = {};
    const id = Object.keys(s.heroes)[0];
    expect(levelUp(s, id, all, 99).reason).toBe('maxLevel');
    expect(s.heroes[id].level).toBe(base.level.max);
    expect(s.inventory).toEqual({});
    expect(buyOffer(s, offer.id, roster, 1, all).ok).toBe(true);
    expect(s.wallet.brainCoins).toBe(0);
  });

  it('desligada, vale o saldo do save', () => {
    const s = poor();
    expect(funds(s, 'gems', base)).toBe(0);
    expect(summon(s, { count: 10 }, ctx(base)).error).toBe('noGems');
  });
});
