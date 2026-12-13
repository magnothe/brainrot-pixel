import { describe, it, expect } from 'vitest';
import { heroStats, power, rollDamage, levelUpGoldCost } from './stats.js';
import { createRng } from './rng.js';
import { balance, hero, fake } from './testUtils.js';

describe('status', () => {
  it('classe × raridade × nível × selos', () => {
    const s = heroStats(hero('tralalero'), 1, 0, balance); // Assassino Mítico
    expect(s).toMatchObject({ hp: 1875, atk: 338, def: 75, spd: 125 });
    const s10 = heroStats(fake('Tank'), 11, 0, balance); // +60%
    expect(s10.hp).toBe(Math.round(1400 * 1.6));
    const sealed = heroStats(fake('Tank'), 1, 5, balance); // +30% HP/ATK, DEF não muda
    expect(sealed).toMatchObject({ hp: 1820, atk: 78, def: 90 });
  });

  it('poder = HP/10 + ATK×2 + DEF + VEL', () => {
    expect(power({ hp: 1400, atk: 60, def: 90, spd: 80 }, balance)).toBe(140 + 120 + 90 + 80);
  });

  it('custo de nível = 100 × nível^1.6', () => {
    expect(levelUpGoldCost(1, balance)).toBe(100);
    expect(levelUpGoldCost(10, balance)).toBe(Math.round(100 * 10 ** 1.6));
  });

  it('dano dentro da variação e crítico ×1.5', () => {
    const rng = createRng(7);
    let crits = 0;
    for (let i = 0; i < 5000; i++) {
      const { amount, crit } = rollDamage(rng, 200, 100, 0.25, 1, balance);
      const base = 200 * (100 / 200);
      if (crit) {
        crits++;
        expect(amount).toBeGreaterThanOrEqual(Math.floor(base * 0.9 * 1.5));
        expect(amount).toBeLessThanOrEqual(Math.ceil(base * 1.1 * 1.5));
      } else {
        expect(amount).toBeGreaterThanOrEqual(Math.floor(base * 0.9));
        expect(amount).toBeLessThanOrEqual(Math.ceil(base * 1.1));
      }
    }
    expect(crits / 5000).toBeGreaterThan(0.22);
    expect(crits / 5000).toBeLessThan(0.28);
  });
});
