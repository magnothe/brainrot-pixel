import { describe, expect, it } from 'vitest';
import { newPlayerBalance as balance, manifest, roster } from './testUtils.js';
import { activeTeamSpecs, createNewSave, migrateSave } from './save.js';
import { finishStarter, needsStarter, spinStarter, starterLeft } from './starter.js';

const ctx = { roster, manifestIds: new Set(Object.keys(manifest.characters)), balance, now: 0 };
const spinAll = (s) => {
  while (spinStarter(s, ctx));
  return s;
};

describe('conta nova', () => {
  it('começa sem nenhum herói e sem carteira infinita', () => {
    const s = createNewSave(balance, 0, 1);
    expect(s.heroes).toEqual({});
    expect(s.teams[0].slots).toEqual([null, null, null, null]);
    expect(balance.infiniteWallet).toEqual([]);
    expect(needsStarter(s)).toBe(true);
  });

  it('3 giros grátis, sempre com heróis diferentes, formam o time', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = spinAll(createNewSave(balance, 0, seed * 7919));
      expect(s.starter.results).toHaveLength(3);
      expect(Object.keys(s.heroes)).toHaveLength(3);
      expect(s.wallet.gems).toBe(balance.start.gems);
      expect(s.freeSummons).toBe(balance.start.freeSummons);
      expect(finishStarter(s, roster, balance)).toBe(true);
      expect(activeTeamSpecs(s, roster).map((x) => x.hero.id).sort()).toEqual(Object.keys(s.heroes).sort());
      expect(s.story.tutorial).toBe('play');
    }
  });

  it('segue as chances normais: quase sempre Comum ou Raro', () => {
    const seen = {};
    for (let seed = 1; seed <= 400; seed++) for (const r of spinAll(createNewSave(balance, 0, seed * 7919)).starter.results) seen[r.rarity] = (seen[r.rarity] ?? 0) + 1;
    expect((seen.Comum + seen.Raro) / 1200).toBeGreaterThan(0.8);
    expect((seen.Mitico ?? 0) / 1200).toBeLessThan(0.02);
  });

  it('fechou o jogo no meio: continua de onde parou, sem giro extra', () => {
    const s = createNewSave(balance, 0, 5);
    spinStarter(s, ctx);
    expect(finishStarter(s, roster, balance)).toBe(false);
    const back = migrateSave(JSON.parse(JSON.stringify(s)), balance, 0);
    expect(needsStarter(back)).toBe(true);
    expect(starterLeft(back, balance)).toBe(2);
    finishStarter(spinAll(back), roster, balance);
    expect(needsStarter(back)).toBe(false);
    expect(spinStarter(back, ctx)).toBe(null);
  });

  it('conta antiga não passa pelos giros e fica com os heróis que tinha', () => {
    const old = { ...createNewSave(balance, 0, 1), saveVersion: 2, heroes: { tungtung: { level: 9, seals: 0, copies: 1 } } };
    delete old.starter;
    const s = migrateSave(old, balance, 0);
    expect(needsStarter(s)).toBe(false);
    expect(s.heroes.tungtung.level).toBe(9);
  });
});
