import { describe, it, expect } from 'vitest';
import story from './data/story.json';
import { SAVE_VERSION, createNewSave, migrateSave } from './save.js';
import { createInfiniteRun, stepRun, drainRunEvents } from './infinite.js';
import {
  STAGES_PER_CHAPTER, chapterBoss, chapterById, chapterPool, completeStage, createStoryRun, dialogFor,
  featureUnlocked, infiniteMaxWave, isStageUnlocked, maxUnlockedCycle, makeStoryWave, nextStage, stageInfo, starsFor,
  stepStoryRun, advanceTutorial, stageRewardPreview, markDialogSeen,
} from './story.js';
import { createRng } from './rng.js';
import { balance, roster, manifest, starterTeam } from './testUtils.js';

const manifestIds = new Set(Object.keys(manifest.characters));
const ctx = { roster, manifestIds, balance, now: 1000 };
const ch = (id) => chapterById(story, id);

function playStage(chapter, stage, team, seed = 1) {
  const run = createStoryRun({ team, chapter, stage, roster, manifestIds, seed, balance });
  const events = [];
  for (let i = 0; i < 60 * 60 * 20 && run.phase !== 'done'; i++) {
    stepStoryRun(run, balance.timing.step);
    events.push(...run.events.splice(0));
  }
  return { run, events };
}

describe('story.json', () => {
  it('5 capítulos × 10 fases, 2 a 5 ondas, chefes e diálogos válidos', () => {
    expect(story.chapters).toHaveLength(5);
    const ids = new Set(roster.map((h) => h.id));
    for (const c of story.chapters) {
      expect(c.stageWaves).toHaveLength(STAGES_PER_CHAPTER);
      for (const w of c.stageWaves) expect(w).toBeGreaterThanOrEqual(2);
      for (const w of c.stageWaves) expect(w).toBeLessThanOrEqual(5);
      expect(ids.has(c.boss)).toBe(true);
      for (const id of [...c.enemies, ...c.bossFallbacks]) expect(ids.has(id), id).toBe(true);
      for (const key of Object.values(c.dialogs)) {
        const lines = story.dialogs[key];
        expect(lines.length).toBeGreaterThanOrEqual(3);
        expect(lines.length).toBeLessThanOrEqual(6);
      }
    }
  });

  it('chefe sem sprite é trocado por um que tenha; pool só com sprites', () => {
    const boss3 = chapterBoss(ch(3), roster, manifestIds); // Cappuccino ainda sem sprite
    expect(manifestIds.has(boss3.id)).toBe(true);
    expect(chapterBoss(ch(1), roster, manifestIds).id).toBe('tralalero');
    for (const c of story.chapters) for (const h of chapterPool(c, roster, manifestIds)) expect(manifestIds.has(h.id)).toBe(true);
  });

  it('dificuldade sobe de fase em fase e de capítulo em capítulo', () => {
    let prev = 0;
    for (const c of story.chapters)
      for (let s = 1; s <= STAGES_PER_CHAPTER; s++) {
        const info = stageInfo(c, s, balance);
        expect(info.eq).toBeGreaterThan(prev);
        prev = info.eq;
      }
  });
});

describe('fase da História', () => {
  it('a última onda da fase 10 tem o chefe corrompido; as outras não', () => {
    const rng = createRng(3);
    const c = ch(1);
    const pool = chapterPool(c, roster, manifestIds);
    const boss = chapterBoss(c, roster, manifestIds);
    const last = makeStoryWave(c, 10, c.stageWaves[9] - 1, pool, boss, rng, balance);
    expect(last[0]).toMatchObject({ isBoss: true, corrupted: true });
    expect(last[0].hero.id).toBe('tralalero');
    const first = makeStoryWave(c, 10, 0, pool, boss, rng, balance);
    expect(first.some((e) => e.isBoss)).toBe(false);
    expect(first.every((e) => e.corrupted)).toBe(true);
  });

  it('time forte vence 1-1 com 3 estrelas, passando por todas as ondas', () => {
    const { run, events } = playStage(ch(1), 1, starterTeam(30));
    expect(run.result).toMatchObject({ win: true, stars: 3 });
    expect(events.filter((e) => e.type === 'waveStart')).toHaveLength(ch(1).stageWaves[0]);
    expect(events.at(-1)?.type === 'stageWin' || events.some((e) => e.type === 'stageWin')).toBe(true);
  });

  it('time fraco perde uma fase difícil', () => {
    const { run, events } = playStage(ch(5), 10, starterTeam(1));
    expect(run.result.win).toBe(false);
    expect(events.some((e) => e.type === 'stageLose')).toBe(true);
  });

  it('HP passa de uma onda para a outra e quem cai fica fora', () => {
    const c = ch(2);
    const run = createStoryRun({ team: starterTeam(22), chapter: c, stage: 9, roster, manifestIds, seed: 5, balance });
    let checked = false;
    for (let i = 0; i < 60 * 60 * 20 && run.phase !== 'done'; i++) {
      const before = run.battleCount;
      stepStoryRun(run, balance.timing.step);
      run.events.length = 0;
      if (run.battleCount > before) {
        const players = run.battle.units.filter((u) => u.side === 'player');
        for (const slot of run.fallen) expect(players.some((u) => u.slot === slot)).toBe(false);
        for (const u of players) expect(u.hp).toBeLessThanOrEqual(u.maxHp);
        checked = true;
      }
    }
    expect(checked).toBe(true);
  });

  it('mesma seed → mesmo resultado', () => {
    const a = playStage(ch(1), 4, starterTeam(3), 77).run.result;
    const b = playStage(ch(1), 4, starterTeam(3), 77).run.result;
    expect(a).toEqual(b);
  });

  it('estrelas: 3 sem baixas, 2 com até 1, 1 com mais', () => {
    expect(starsFor(0, balance)).toBe(3);
    expect(starsFor(1, balance)).toBe(2);
    expect(starsFor(2, balance)).toBe(1);
  });
});

describe('História sem fim', () => {
  it('depois do Capítulo 5 os capítulos continuam em ciclos, cada vez mais difíceis', () => {
    const n = story.chapters.length;
    const c6 = chapterById(story, n + 1);
    expect(c6).toMatchObject({ id: n + 1, cycle: 2, bg: story.chapters[0].bg, key: story.chapters[0].key, unlocks: [] });
    expect(c6.waveStart).toBeGreaterThan(story.chapters[n - 1].waveEnd);
    expect(chapterById(story, n + 1)).toBe(c6); // mesma referência
    expect(chapterById(story, 2 * n).unlocks).toEqual(['nextCycle']);
    const far = chapterById(story, 57);
    expect(far.waveStart).toBeGreaterThan(c6.waveStart * 5);
    expect(stageInfo(far, 1, balance).recommendedPower).toBeGreaterThan(stageInfo(c6, 10, balance).recommendedPower);
    expect(chapterById(story, 0)).toBe(null);
  });

  it('o 5-10 libera o 6-1, e sempre existe uma próxima fase', () => {
    const save = createNewSave(balance, 0, 1);
    for (let c = 1; c <= 5; c++) for (let s = 1; s <= 10; s++) completeStage(save, chapterById(story, c), s, 3, ctx);
    expect(isStageUnlocked(save, 6, 1)).toBe(true);
    expect(nextStage(save, story)).toEqual({ chapter: 6, stage: 1 });
    expect(maxUnlockedCycle(save, story)).toBe(2);
    const r = completeStage(save, chapterById(story, 6), 1, 3, ctx);
    expect(r.first).toBe(true);
  });

  it('uma fase do ciclo 2 roda até o fim', () => {
    const run = createStoryRun({ team: starterTeam(90), chapter: chapterById(story, 6), stage: 1, roster, manifestIds, seed: 3, balance });
    for (let i = 0; i < 60 * 600 && run.phase !== 'done'; i++) stepStoryRun(run, 1 / 60);
    expect(run.phase).toBe('done');
  });
});

describe('próxima onda da fase', () => {
  it('fica sorteada antes e é ela mesma que entra', () => {
    const run = createStoryRun({ team: starterTeam(60), chapter: ch(1), stage: 9, roster, manifestIds, seed: 5, balance });
    let next = run.upcoming;
    let seen = 0;
    for (let i = 0; i < 60 * 600 && run.phase !== 'done'; i++) {
      const before = run.battleCount;
      stepStoryRun(run, balance.timing.step);
      if (run.battleCount > before) {
        const ids = run.battle.units.filter((u) => u.side === 'enemy').map((u) => u.id);
        expect(ids).toEqual(next.enemies.map((e) => e.id));
        seen += 1;
      }
      next = run.upcoming;
    }
    expect(seen).toBe(run.waves - 1);
    expect(run.upcoming).toBe(null);
  });
});

describe('progresso e recompensas', () => {
  it('libera fase por fase e capítulo por capítulo', () => {
    const save = createNewSave(balance, 0, 1);
    expect(isStageUnlocked(save, 1, 1)).toBe(true);
    expect(isStageUnlocked(save, 1, 2)).toBe(false);
    completeStage(save, ch(1), 1, 3, ctx);
    expect(isStageUnlocked(save, 1, 2)).toBe(true);
    expect(isStageUnlocked(save, 2, 1)).toBe(false);
    for (let s = 2; s <= 10; s++) completeStage(save, ch(1), s, 2, ctx);
    expect(isStageUnlocked(save, 2, 1)).toBe(true);
    expect(nextStage(save, story)).toEqual({ chapter: 2, stage: 1 });
  });

  it('primeira vitória dá 30 gemas; chefe 150 + invocação grátis; repetição só ouro e XP', () => {
    const save = createNewSave(balance, 0, 1);
    const gems0 = save.wallet.gems;
    const r1 = completeStage(save, ch(1), 1, 3, ctx);
    expect(r1).toMatchObject({ first: true, gems: 30 });
    expect(save.wallet.gems).toBe(gems0 + 30);
    const again = completeStage(save, ch(1), 1, 1, ctx);
    expect(again).toMatchObject({ first: false, gems: 0, freeSummons: 0 });
    expect(again.gold).toBeGreaterThan(0);
    expect(again.bestStars).toBe(3); // estrelas guardam o melhor
    for (let s = 2; s <= 9; s++) completeStage(save, ch(1), s, 3, ctx);
    const free0 = save.freeSummons;
    const boss = completeStage(save, ch(1), 10, 3, ctx);
    expect(boss).toMatchObject({ first: true, gems: 150, freeSummons: 1, unlocked: [] });
    expect(save.freeSummons).toBe(free0 + 1);
    // Tralalero já era do jogador → vira selo
    expect(boss.rescue).toMatchObject({ heroId: 'tralalero', isNew: false, seal: 1 });
  });

  it('prévia bate com o que é entregue', () => {
    const save = createNewSave(balance, 0, 1);
    const p = stageRewardPreview(save, ch(1), 1, balance);
    const r = completeStage(save, ch(1), 1, 3, ctx);
    expect(r).toMatchObject({ gold: p.gold, xp: p.xp, gems: p.gems });
  });

  it('Infinito não tem teto desde o começo; Loja aberta desde o início; Missões no Capítulo 3', () => {
    const save = createNewSave(balance, 0, 1);
    expect(infiniteMaxWave(save, story, balance)).toBe(Infinity);
    expect(featureUnlocked(save, 'shop', story)).toBe(true);
    expect(featureUnlocked(save, 'missions', story)).toBe(false);
    for (const c of [1, 2, 3]) for (let s = 1; s <= 10; s++) completeStage(save, ch(c), s, 3, ctx);
    expect(featureUnlocked(save, 'missions', story)).toBe(true);
    expect(featureUnlocked(save, 'pets', story)).toBe(true); // fora da tabela
  });

  it('Infinito não passa do teto: vence e repete a mesma onda', () => {
    const run = createInfiniteRun({ team: starterTeam(60), pool: roster.filter((h) => manifestIds.has(h.id)), seed: 2, balance, wave: 3, maxWave: 3 });
    let cap = 0;
    for (let i = 0; i < 60 * 60 * 3; i++) {
      stepRun(run, balance.timing.step);
      for (const e of drainRunEvents(run)) if (e.type === 'waveCap') cap++;
    }
    expect(cap).toBeGreaterThan(0);
    expect(run.wave).toBe(3);
  });

  it('diálogos aparecem uma vez: antes da 1, depois da 5 e depois da 10', () => {
    const save = createNewSave(balance, 0, 1);
    expect(dialogFor(save, ch(1), 1, 'before')).toBe('c1_intro');
    expect(dialogFor(save, ch(1), 2, 'before')).toBe(null);
    expect(dialogFor(save, ch(1), 5, 'after')).toBe('c1_mid');
    expect(dialogFor(save, ch(1), 10, 'after')).toBe('c1_end');
    markDialogSeen(save, 'c1_intro');
    expect(dialogFor(save, ch(1), 1, 'before')).toBe(null);
  });

  it('tutorial: invocar → time → jogar → 1-1 vencida', () => {
    const save = createNewSave(balance, 0, 1);
    expect(save.story.tutorial).toBe('summon');
    advanceTutorial(save, 'teamDone');
    expect(save.story.tutorial).toBe('summon'); // fora de ordem não avança
    advanceTutorial(save, 'summoned');
    advanceTutorial(save, 'teamDone');
    expect(save.story.tutorial).toBe('play');
    completeStage(save, ch(1), 1, 3, ctx);
    expect(save.story.tutorial).toBe('done');
  });

  it('migração v1 → v2: quem já jogou pula o tutorial', () => {
    const v1 = { ...createNewSave(balance, 0, 1), saveVersion: 1, stats: { wavesWon: 9, summons: 2 } };
    delete v1.story;
    const s = migrateSave(v1, balance, 0);
    expect(s.saveVersion).toBe(SAVE_VERSION);
    expect(s.story.tutorial).toBe('done');
    const fresh = { ...createNewSave(balance, 0, 1), saveVersion: 1 };
    delete fresh.story;
    expect(migrateSave(fresh, balance, 0).story.tutorial).toBe('summon');
  });
});
