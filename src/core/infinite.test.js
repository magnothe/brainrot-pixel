import { describe, it, expect } from 'vitest';
import { createInfiniteRun, stepRun, drainRunEvents, makeWave, isBossWave, waveReward, enemyCount } from './infinite.js';
import { createRng } from './rng.js';
import { summonablePool } from './roster.js';
import { balance, roster, manifest, starterTeam } from './testUtils.js';

const pool = summonablePool(roster, new Set(Object.keys(manifest.characters)));
const DT = balance.timing.step;

function runFor(run, seconds) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    stepRun(run, DT);
    events.push(...drainRunEvents(run));
  }
  return events;
}

describe('modo infinito', () => {
  it('a próxima onda já fica sorteada e é ela mesma que entra, ganhando ou perdendo', () => {
    for (const run of [
      createInfiniteRun({ team: starterTeam(20), pool, seed: 42, balance }),
      createInfiniteRun({ team: starterTeam(1), pool, seed: 1, balance, wave: 60, best: 60 }),
    ]) {
      let seen = 0;
      let next = run.upcoming;
      for (let i = 0; i < 60 * 400 && seen < 3; i++) {
        const before = run.battleCount;
        stepRun(run, DT);
        if (run.battleCount > before) {
          expect(run.wave).toBe(next.wave);
          const ids = run.battle.units.filter((u) => u.side === 'enemy').map((u) => u.id);
          expect(ids).toEqual(next.enemies.map((e) => e.id));
          seen += 1;
        }
        next = run.upcoming;
      }
      expect(seen).toBe(3);
    }
  });

  it('chefe a cada 5 ondas, 1.5× maior', () => {
    expect([1, 4, 5, 10, 15].map((n) => isBossWave(n, balance))).toEqual([false, false, true, true, true]);
    const wave = makeWave(5, pool, createRng(1), balance);
    expect(wave[0]).toMatchObject({ isBoss: true, scale: 1.5 });
    expect(wave).toHaveLength(1 + balance.waves.bossMinions);
  });

  it('a quantidade de inimigos cresce até 4', () => {
    expect(enemyCount(1, balance)).toBe(2);
    expect(enemyCount(100 * 5 + 1, balance)).toBe(4);
  });

  it('inimigos só saem do pool com sprite', () => {
    const ids = new Set(pool.map((h) => h.id));
    for (let n = 1; n < 30; n++) for (const e of makeWave(n, pool, createRng(n), balance)) expect(ids.has(e.hero.id)).toBe(true);
  });

  it('recompensas da seção 8', () => {
    const quiet = { ...balance, rewards: { ...balance.rewards, itemChance: 0, luckyChance: 0, jackpotChance: 0 } };
    const r = waveReward(10, { isBoss: true, newRecord: true }, createRng(1), quiet);
    expect(r).toEqual({ gold: 60, xp: 44, gems: 162, items: { scroll_l: 1 } });
    // invocação grátis de 12 em 12 ondas, tenha chefe ou não
    expect(waveReward(12, {}, createRng(1), quiet).freeSummons).toBe(1);
    expect(waveReward(24, {}, createRng(1), quiet).freeSummons).toBe(1);
    expect(waveReward(15, { isBoss: true }, createRng(1), quiet).freeSummons).toBeUndefined();
    expect(waveReward(13, {}, createRng(1), quiet).freeSummons).toBeUndefined();
  });

  it('sorte nas ondas: ~6% ganham gemas a mais e o jackpot raro dá invocações grátis', () => {
    const rng = createRng(5);
    let lucky = 0;
    let jackpot = 0;
    for (let i = 0; i < 40_000; i++) {
      const r = waveReward(3, {}, rng, balance);
      if (r.lucky === 'lucky') lucky++;
      if (r.lucky === 'jackpot') {
        jackpot++;
        expect(r.gems).toBe(balance.rewards.jackpotGems);
        expect(r.freeSummons).toBe(balance.rewards.jackpotFreeSummons);
      }
    }
    expect(lucky / 40_000).toBeCloseTo(0.06, 1);
    expect(jackpot / 40_000).toBeGreaterThan(0.002);
    expect(jackpot / 40_000).toBeLessThan(0.009);
  });

  it('vence ondas, avança e guarda o recorde', () => {
    const run = createInfiniteRun({ team: starterTeam(20), pool, seed: 42, balance });
    const events = runFor(run, 120);
    const wins = events.filter((e) => e.type === 'waveWin');
    expect(wins.length).toBeGreaterThan(3);
    expect(run.best).toBeGreaterThanOrEqual(wins.length);
    expect(run.totals.gold).toBeGreaterThan(0);
  });

  it('ao perder, volta 2 ondas', () => {
    const run = createInfiniteRun({ team: starterTeam(1), pool, seed: 1, balance, wave: 60, best: 60 });
    const events = runFor(run, 200);
    const lose = events.find((e) => e.type === 'waveLose');
    expect(lose.wave).toBe(60);
    const nextStart = events.filter((e) => e.type === 'waveStart')[1];
    expect(nextStart.wave).toBe(58);
  });

  it('determinístico com a mesma seed', () => {
    const a = createInfiniteRun({ team: starterTeam(5), pool, seed: 9, balance });
    const b = createInfiniteRun({ team: starterTeam(5), pool, seed: 9, balance });
    runFor(a, 60);
    runFor(b, 60);
    expect(a.wave).toBe(b.wave);
    expect(a.totals).toEqual(b.totals);
  });
});
