import { describe, it, expect } from 'vitest';
import { createRng } from './rng.js';
import { createNewSave } from './save.js';
import { grantHero, summon } from './gacha.js';
import { heroStats } from './stats.js';
import { heroInfo } from './heroes.js';
import { VARIANT_IDS, addVariant, equipVariant, rollVariant, variantMult } from './variants.js';
import { balance, roster, manifest, hero } from './testUtils.js';

const manifestIds = new Set(Object.keys(manifest.characters));

describe('variantes', () => {
  it('multiplicadores das imagens: 1.0 / 1.3 / 1.7 / 2.2 / 3.0', () => {
    expect(VARIANT_IDS.map((v) => variantMult(v, balance))).toEqual([1, 1.3, 1.7, 2.2, 3]);
  });

  it('status multiplicados (HP, ATQ, DEF); velocidade igual', () => {
    const h = hero('tungtung');
    const n = heroStats(h, 10, 2, balance);
    const c = heroStats(h, 10, 2, balance, 'cosmic');
    expect(Math.abs(c.hp - n.hp * 3)).toBeLessThanOrEqual(3);
    expect(c.atk).toBeCloseTo(n.atk * 3, -1);
    expect(c.spd).toBe(n.spd);
  });

  it('sorteio bate com as chances do balance', () => {
    const rng = createRng(42);
    const n = 200000;
    const count = Object.fromEntries(VARIANT_IDS.map((v) => [v, 0]));
    for (let i = 0; i < n; i++) count[rollVariant(rng, balance)] += 1;
    for (const v of balance.variants.list.filter((x) => x.id !== 'normal'))
      expect(Math.abs((count[v.id] / n) * 100 - v.chance)).toBeLessThan(Math.max(0.05, v.chance * 0.15));
  });

  it('variante melhor vira a equipada; dá para trocar entre as que tem', () => {
    const save = createNewSave(balance, 0, 1);
    const id = 'tralalero';
    const r = grantHero(save, hero(id), balance.gacha, 0, 'diamond');
    expect(r).toMatchObject({ isNew: false, newVariant: true, variant: 'diamond' });
    expect(save.heroes[id].variant).toBe('diamond');
    addVariant(save.heroes[id], 'gold'); // pior: não troca
    expect(save.heroes[id].variant).toBe('diamond');
    expect(equipVariant(save, id, 'gold')).toBe(true);
    expect(equipVariant(save, id, 'cosmic')).toBe(false); // não tem
    expect(heroInfo(save, hero(id), balance).variant).toBe('gold');
  });

  it('a invocação devolve a variante de cada herói', () => {
    const save = createNewSave(balance, 0, 1);
    save.wallet.gems = 1e6;
    const res = summon(save, { count: 50 }, { roster, manifestIds, balance, now: 0 });
    for (const r of res.results) if (r.heroId) expect(VARIANT_IDS).toContain(r.variant);
  });
});
