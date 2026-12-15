import { describe, it, expect } from 'vitest';
import {
  SAVE_VERSION, createNewSave, migrateSave, applyReward, addAccountXp, xpToNext,
  computeIdleReward, accrueIdle, collectIdle, activeTeamSpecs, recordWave,
} from './save.js';
import { balance, roster } from './testUtils.js';
import { createMemoryAdapter } from '../storage/localAdapter.js';
import { loadGame, saveGame, setStorageAdapter, SAVE_KEY } from '../storage/index.js';

const NOW = 1_700_000_000_000;
const MIN = 60_000;

describe('save', () => {
  it('save de quem já tem time: economia inicial e vagas', () => {
    const s = createNewSave(balance, NOW, 1);
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(s.wallet).toEqual({ gold: 1000, gems: 500, brainCoins: 0 });
    expect(s.freeSummons).toBe(0);
    expect(s.heroes.tungtung).toBeTruthy();
    expect(s.teams).toHaveLength(3);
    expect(s.teams[0].slots).toHaveLength(4);
  });

  it('migração preenche campos que faltam e rejeita lixo', () => {
    const old = createNewSave(balance, NOW, 1);
    delete old.settings;
    delete old.stats;
    old.wallet.gold = 42;
    const m = migrateSave(old, balance, NOW);
    expect(m.settings.quality).toBe('high');
    expect(m.wallet.gold).toBe(42);
    expect(m.idle.pending).toBeNull();
    expect(migrateSave({ foo: 1 }, balance, NOW)).toBeNull();
    expect(migrateSave(null, balance, NOW)).toBeNull();
  });

  it('XP da conta sobe de nível', () => {
    const s = createNewSave(balance, NOW, 1);
    const need = xpToNext(1, balance) + xpToNext(2, balance);
    expect(addAccountXp(s, need + 5, balance)).toBe(2);
    expect(s.player).toEqual({ level: 3, xp: 5 });
  });

  it('recompensa vai para a carteira e o inventário', () => {
    const s = createNewSave(balance, NOW, 1);
    applyReward(s, { gold: 60, gems: 30, xp: 10, items: { scroll_m: 1 } }, balance);
    applyReward(s, { gold: 1, items: { scroll_m: 2 } }, balance);
    expect(s.wallet.gold).toBe(1061);
    expect(s.wallet.gems).toBe(530);
    expect(s.inventory.scroll_m).toBe(3);
  });

  it('recorde e onda atual', () => {
    const s = createNewSave(balance, NOW, 1);
    recordWave(s, { wave: 7, nextWave: 8, best: 7, won: true });
    recordWave(s, { wave: 8, nextWave: 6, best: 7, won: false });
    expect(s.infinite).toMatchObject({ wave: 6, best: 7, wins: 1 });
  });

  it('time ativo vira specs de batalha', () => {
    const s = createNewSave(balance, NOW, 1);
    s.heroes.tungtung.level = 12;
    const specs = activeTeamSpecs(s, roster);
    expect(specs.map((x) => x.hero.id)).toEqual(['tralalero', 'tungtung', 'bombardiro']);
    expect(specs.find((x) => x.hero.id === 'tungtung').level).toBe(12);
  });

  it('idle: 3 × melhor onda por minuto, limite de 8 h', () => {
    expect(computeIdleReward(NOW, NOW + 30 * MIN, 10, balance)).toMatchObject({ minutes: 30, gold: 900, xp: 300 });
    const capped = computeIdleReward(NOW, NOW + 20 * 60 * MIN, 10, balance);
    expect(capped).toMatchObject({ minutes: 480, gold: 480 * 30, capped: true });
    expect(computeIdleReward(NOW, NOW + 20_000, 10, balance)).toBeNull();
    expect(computeIdleReward(NOW, NOW + 60 * MIN, 0, balance)).toBeNull();
  });

  it('idle acumula entre visitas sem passar do limite, e coleta uma vez', () => {
    const s = createNewSave(balance, NOW, 1);
    s.infinite.best = 10;
    accrueIdle(s, NOW + 7 * 60 * MIN, balance);
    accrueIdle(s, NOW + 14 * 60 * MIN, balance);
    expect(s.idle.pending).toMatchObject({ minutes: 480, gold: 480 * 30, capped: true });
    const gold = s.wallet.gold;
    expect(collectIdle(s, balance).gold).toBe(480 * 30);
    expect(s.wallet.gold).toBe(gold + 480 * 30);
    expect(collectIdle(s, balance)).toBeNull();
  });

  it('storage: salva, carrega e recupera de save corrompido', async () => {
    const mem = createMemoryAdapter();
    setStorageAdapter(mem);
    const first = await loadGame(balance, NOW);
    expect(first.isNew).toBe(true);
    first.save.wallet.gold = 777;
    await saveGame(first.save, NOW + 1000);
    const again = await loadGame(balance, NOW + 2000);
    expect(again.isNew).toBe(false);
    expect(again.save.wallet.gold).toBe(777);
    await mem.save(SAVE_KEY, { lixo: true });
    const broken = await loadGame(balance, NOW);
    expect(broken.isNew).toBe(true);
  });
});
