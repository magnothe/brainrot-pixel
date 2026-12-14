import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { balance, hero, roster } from './testUtils.js';
import { createBattle } from './battle.js';
import { heroInfo } from './heroes.js';
import { createRng, next } from './rng.js';
import { activeTeamSpecs, createNewSave } from './save.js';
import {
  WEAPONS, addWeapon, equipWeapon, findWeapon, rollWeapon, sellWeakWeapons, sellWeapon, sortedWeapons, tryDropWeapon, weaponBonus, weaponHolder,
  weaponLimit, weaponOf, weaponPrice,
} from './weapons.js';

const fresh = () => createNewSave(balance, 0, 1);
const heroesOf = (s) => Object.keys(s.heroes);

describe('armas', () => {
  it('toda arma tem arte e preço de venda', () => {
    for (const w of WEAPONS.list) {
      expect(existsSync(new URL(`../../public/assets/weapons/${w.id}.webp`, import.meta.url)), w.id).toBe(true);
      expect(WEAPONS.sell[w.rarity]).toBeGreaterThan(0);
    }
  });

  it('a nota aumenta o bônus e o preço', () => {
    expect(weaponBonus({ kind: 'baguete', grade: 10 })).toEqual({ atk: 0.16, hp: 0.08 });
    expect(weaponBonus({ kind: 'baguete', grade: 1 }).atk).toBeCloseTo(0.074);
    expect(weaponPrice({ kind: 'baguete', grade: 10 })).toBe(1500);
  });

  it('uma arma só fica com um herói, e o bônus entra no poder e na luta', () => {
    const s = fresh();
    s.heroes.tralalero ??= { level: 1, seals: 0, copies: 1 };
    const id = s.teams[0].slots.find(Boolean);
    const other = heroesOf(s).find((h) => h !== id);
    const before = heroInfo(s, hero(id), balance);
    const w = addWeapon(s, { kind: 'tridente', grade: 10 });
    expect(equipWeapon(s, other, w.id)).toBe(true);
    expect(equipWeapon(s, id, w.id)).toBe(true);
    expect(weaponOf(s, other)).toBe(null);
    expect(weaponHolder(s, w.id)).toBe(id);
    const after = heroInfo(s, hero(id), balance);
    expect(after.power).toBeGreaterThan(before.power);

    const unit = createBattle({ players: activeTeamSpecs(s, roster), enemies: [], seed: 1, balance }).units.find((u) => u.heroId === id);
    expect(unit.atk).toBe(after.stats.atk);
    expect(unit.maxHp).toBe(after.stats.hp);
    expect(unit.spd).toBeCloseTo(after.stats.spd);
    expect(unit.crit).toBeCloseTo(after.stats.crit);

    equipWeapon(s, id, null);
    expect(heroInfo(s, hero(id), balance).power).toBe(before.power);
    expect(equipWeapon(s, id, 'w999')).toBe(false);
  });

  it('sorteio: nunca a arma do chefe, nota de 1 a 10 e as raras saem menos', () => {
    const rng = createRng(7);
    const n = {};
    for (let i = 0; i < 5000; i++) {
      const w = rollWeapon(() => next(rng));
      expect(w.grade).toBeGreaterThanOrEqual(1);
      expect(w.grade).toBeLessThanOrEqual(10);
      n[w.kind] = (n[w.kind] ?? 0) + 1;
    }
    expect(n.martelo).toBeUndefined();
    expect(n.colher).toBeGreaterThan(n.baguete);
    expect(n.baguete).toBeGreaterThan(n.taco);
  });

  it('só cai quando a sorte ajuda', () => {
    const s = fresh();
    expect(tryDropWeapon(s, () => 0.99, 'stageBoss')).toBe(null);
    expect(tryDropWeapon(s, () => 0, 'wave')).toMatchObject({ kind: 'colher', grade: 1 });
    expect(s.weapons.bag).toHaveLength(1);
  });

  it('bolsa cheia: a mais fraca solta vira ouro; a que está em uso fica', () => {
    const s = fresh();
    const id = heroesOf(s)[0];
    const held = addWeapon(s, { kind: 'colher', grade: 1 });
    equipWeapon(s, id, held.id);
    for (let i = 1; i < weaponLimit(s); i++) addWeapon(s, { kind: 'baguete', grade: 5 });
    const gold = s.wallet.gold;
    const bad = addWeapon(s, { kind: 'colher', grade: 2 });
    expect(bad.id).toBeUndefined();
    expect(s.wallet.gold).toBe(gold + bad.gold);
    expect(addWeapon(s, { kind: 'tridente', grade: 9 }).id).toBeTruthy();
    expect(s.weapons.bag).toHaveLength(weaponLimit(s));
    expect(findWeapon(s, held.id)).toBeTruthy();
    expect(sortedWeapons(s)[0].kind).toBe('tridente');
  });

  it('venda: não vende a que está em uso', () => {
    const s = fresh();
    const a = addWeapon(s, { kind: 'colher', grade: 5 });
    const b = addWeapon(s, { kind: 'rolo', grade: 5 });
    addWeapon(s, { kind: 'moka', grade: 1 });
    equipWeapon(s, heroesOf(s)[0], a.id);
    expect(sellWeapon(s, a.id)).toBe(0);
    expect(sellWeakWeapons(s)).toEqual({ n: 1, gold: 300 });
    expect(findWeapon(s, b.id)).toBe(null);
    expect(s.weapons.bag).toHaveLength(2);
  });
});
