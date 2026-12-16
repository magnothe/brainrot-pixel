import { describe, it, expect } from 'vitest';
import {
  heroXpToNext, planScrolls, levelUpQuote, levelUp, assignSlot, clearSlot, setActiveTeam, bestTeam,
  teamPowerOf, listOwned, heroInfo, scrollXpAvailable,
} from './heroes.js';
import { createNewSave } from './save.js';
import { levelUpGoldCost } from './stats.js';
import { balance, roster } from './testUtils.js';

const NOW = 1_700_000_000_000;
const newSave = () => createNewSave(balance, NOW, 1);

describe('heróis', () => {
  it('pergaminhos: cobre o necessário com pouco desperdício', () => {
    const inv = { scroll_s: 10, scroll_m: 3, scroll_l: 1 };
    expect(planScrolls(inv, 40, balance)).toEqual({ use: { scroll_s: 2 }, xp: 40 });
    expect(planScrolls(inv, 90, balance).xp).toBeGreaterThanOrEqual(90);
    expect(planScrolls(inv, 90, balance).xp).toBeLessThanOrEqual(100);
    expect(planScrolls({ scroll_s: 1 }, 40, balance)).toBeNull();
    expect(planScrolls({}, 0, balance)).toEqual({ use: {}, xp: 0 });
    expect(scrollXpAvailable(inv, balance)).toBe(200 + 300 + 500);
  });

  it('subir de nível gasta ouro (100 × nível^1.6) e pergaminhos', () => {
    const s = newSave();
    s.inventory = { scroll_m: 5 };
    const gold = s.wallet.gold;
    const q = levelUpQuote(s, 'tungtung', balance);
    expect(q).toMatchObject({ ok: true, gold: levelUpGoldCost(1, balance), xpNeed: heroXpToNext(1, balance) });
    const r = levelUp(s, 'tungtung', balance);
    expect(r.levels).toBe(1);
    expect(s.heroes.tungtung.level).toBe(2);
    expect(s.wallet.gold).toBe(gold - 100);
    expect(s.inventory.scroll_m).toBe(4);
    // a sobra (100 - 40 = 60 XP) fica guardada
    expect(s.heroes.tungtung.xp).toBe(100 - heroXpToNext(1, balance));
    expect(s.stats.levelUps).toBe(1);
  });

  it('para quando acaba ouro ou pergaminho, e no nível 60', () => {
    const s = newSave();
    s.inventory = { scroll_l: 1000 };
    s.wallet.gold = 1e9;
    const r = levelUp(s, 'tungtung', balance, 999);
    expect(s.heroes.tungtung.level).toBe(60);
    expect(r.reason).toBe('maxLevel');
    expect(levelUpQuote(s, 'tungtung', balance).reason).toBe('maxLevel');

    const s2 = newSave();
    s2.inventory = {};
    expect(levelUpQuote(s2, 'tungtung', balance).reason).toBe('noScrolls');
    s2.inventory = { scroll_l: 1 };
    s2.wallet.gold = 0;
    expect(levelUpQuote(s2, 'tungtung', balance).reason).toBe('noGold');
    expect(levelUpQuote(s2, 'ta04', balance).reason).toBe('notOwned');
  });

  it('nível aumenta status e poder', () => {
    const s = newSave();
    const hero = roster.find((h) => h.id === 'tungtung');
    const before = heroInfo(s, hero, balance);
    s.heroes.tungtung.level = 11;
    const after = heroInfo(s, hero, balance);
    expect(after.stats.hp).toBe(Math.round(before.stats.hp * 1.6));
    expect(after.power).toBeGreaterThan(before.power);
  });

  it('time: mover troca de lugar, remover não esvazia o time ativo', () => {
    const s = newSave();
    const slots = () => s.teams[0].slots;
    expect(slots()).toEqual(['tralalero', 'tungtung', 'bombardiro', null]);
    assignSlot(s, 0, 3, 'tralalero');
    expect(slots()).toEqual([null, 'tungtung', 'bombardiro', 'tralalero']);
    assignSlot(s, 0, 1, 'bombardiro');
    expect(slots()).toEqual([null, 'bombardiro', 'tungtung', 'tralalero']);
    expect(assignSlot(s, 0, 0, 'ta04')).toBe(false); // não possui
    expect(clearSlot(s, 0, 1)).toBe(true);
    expect(clearSlot(s, 0, 2)).toBe(true);
    expect(clearSlot(s, 0, 3)).toBe(false); // último do time ativo
    // outro time pode ficar vazio, mas não pode virar o ativo
    expect(setActiveTeam(s, 1)).toBe(false);
    assignSlot(s, 1, 0, 'tungtung');
    expect(setActiveTeam(s, 1)).toBe(true);
  });

  it('melhor time: os 4 de mais poder, perto na frente e longe atrás', () => {
    const s = newSave();
    for (const id of ['ta04', 'lirili05', 'brr06', 'ballerina07']) s.heroes[id] = { level: 1, seals: 0, copies: 1, obtainedAt: 0 };
    s.heroes.ballerina07.level = 40;
    s.heroes.brr06.level = 30;
    const top4 = listOwned(s, roster, balance, { sort: 'power' }).slice(0, 4).map((x) => x.hero);
    expect(bestTeam(s, roster, 1, balance)).toBe(true);
    const slots = s.teams[1].slots;
    expect([...slots].sort()).toEqual(top4.map((h) => h.id).sort());
    // quem ataca de longe nunca fica na frente de quem luta de perto
    const back = (id) => ['Ranged', 'Caster', 'Support'].includes(roster.find((h) => h.id === id).class);
    const firstBack = slots.findIndex(back);
    if (firstBack >= 0) expect(slots.slice(firstBack).every(back)).toBe(true);
    expect(teamPowerOf(s, roster, 1, balance)).toBe(top4.reduce((a, h) => a + heroInfo(s, h, balance).power, 0));
    expect(bestTeam(s, roster, 1, balance)).toBe(false); // já é o melhor
    expect(bestTeam(s, roster, 7, balance)).toBe(false);
  });

  it('poder do time soma os heróis', () => {
    const s = newSave();
    const p = teamPowerOf(s, roster, 0, balance);
    const sum = ['tralalero', 'tungtung', 'bombardiro'].reduce((a, id) => a + heroInfo(s, roster.find((h) => h.id === id), balance).power, 0);
    expect(p).toBe(sum);
  });

  it('lista: busca, filtro e ordenação', () => {
    const s = newSave();
    s.heroes.bombardiro.level = 30;
    expect(listOwned(s, roster, balance, { sort: 'level' })[0].hero.id).toBe('bombardiro');
    expect(listOwned(s, roster, balance, { search: 'tung' }).map((x) => x.hero.id)).toEqual(['tungtung']);
    expect(listOwned(s, roster, balance, { cls: 'Ranged' }).map((x) => x.hero.id)).toEqual(['bombardiro']);
    expect(listOwned(s, roster, balance, { rarity: 'Comum' })).toEqual([]);
    expect(listOwned(s, roster, balance, { sort: 'name' }).map((x) => x.hero.id)).toEqual(['bombardiro', 'tralalero', 'tungtung']);
  });
});
