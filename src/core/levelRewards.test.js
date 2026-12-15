import { describe, it, expect } from 'vitest';
import { claimLevelRewards, levelKind, levelReward, nextBigLevel, pendingLevels, totalReward } from './levelRewards.js';
import { createNewSave } from './save.js';
import { balance } from './testUtils.js';

const real = { ...balance, infiniteWallet: [] };

describe('prêmio por nível', () => {
  it('todo nível dá algo; de 5 em 5 melhor; de 10 em 10 o melhor', () => {
    const small = levelReward(3), mid = levelReward(5), big = levelReward(10);
    expect(small.gold).toBeGreaterThan(0);
    expect(small.gems).toBeLessThan(mid.gems);
    expect(mid.gems).toBeLessThan(big.gems);
    expect(big.freeSummons).toBeGreaterThan(mid.freeSummons);
    expect([levelKind(7), levelKind(15), levelKind(20)]).toEqual(['small', 'mid', 'big']);
    expect(nextBigLevel(11, real)).toBe(20);
    expect(nextBigLevel(95, real)).toBeNull();
  });

  it('paga os níveis esperando uma vez só, sem subir de nível', () => {
    const s = createNewSave(real, 0, 1);
    s.levelPrize = 8;
    s.player.level = 11;
    expect(pendingLevels(s)).toEqual([9, 10, 11]);
    const gems = s.wallet.gems, free = s.freeSummons;
    const got = claimLevelRewards(s, real);
    expect(got.levels).toEqual([9, 10, 11]);
    expect(s.wallet.gems).toBe(gems + totalReward([9, 10, 11]).gems);
    expect(s.freeSummons).toBe(free + 2);
    expect(s.player.level).toBe(11);
    expect(claimLevelRewards(s, real)).toBeNull();
  });

  it('save antigo sem levelPrize começa a contar do nível de agora', () => {
    const s = createNewSave(real, 0, 1);
    s.player.level = 30;
    expect(pendingLevels(s)).toEqual([]);
  });
});
