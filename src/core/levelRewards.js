// Prêmio por nível de conta. Todo nível dá alguma coisa; de 5 em 5 vem um prêmio melhor e de 10 em 10 o melhor de todos.
// save.levelPrize = último nível já pago. Igual ao do Roblox (roblox/src/shared/Core/LevelRewards.luau). Puro.
import { applyReward } from './save.js';

/** O que o nível dá: { gold, gems, freeSummons?, items }. */
export function levelReward(level) {
  if (level % 10 === 0) {
    const tier = Math.floor(level / 10);
    return { gold: 4000 * tier, gems: 150 + 25 * tier, freeSummons: 2, items: { scroll_l: 1, scroll_m: 2, pizza_slice: 1 } };
  }
  if (level % 5 === 0) return { gold: 1500 + 150 * level, gems: 60, freeSummons: 1, items: { scroll_m: 2 } };
  return { gold: 300 + 60 * level, gems: 15, items: { scroll_s: 2 } }; // pequeno, mas sempre tem
}

/** 'big' (de 10 em 10), 'mid' (de 5 em 5) ou 'small'. */
export function levelKind(level) {
  return level % 10 === 0 ? 'big' : level % 5 === 0 ? 'mid' : 'small';
}

/** Níveis com prêmio esperando. Save sem levelPrize conta a partir do nível de agora. */
export function pendingLevels(save) {
  const out = [];
  for (let level = (save.levelPrize ?? save.player.level) + 1; level <= save.player.level; level++) out.push(level);
  return out;
}

/** Soma de vários prêmios, para mostrar numa janela só. */
export function totalReward(levels) {
  const sum = { gold: 0, gems: 0, freeSummons: 0, items: {} };
  for (const level of levels) {
    const r = levelReward(level);
    sum.gold += r.gold;
    sum.gems += r.gems;
    sum.freeSummons += r.freeSummons ?? 0;
    for (const [id, n] of Object.entries(r.items)) sum.items[id] = (sum.items[id] ?? 0) + n;
  }
  return sum;
}

/** Próximo nível com prêmio grande, ou null depois do máximo. */
export function nextBigLevel(level, balance) {
  const n = (Math.floor(level / 10) + 1) * 10;
  return n <= balance.account.maxLevel ? n : null;
}

/** Paga tudo o que está esperando. Devolve { levels, reward } ou null se não havia nada. */
export function claimLevelRewards(save, balance) {
  const levels = pendingLevels(save);
  if (!levels.length) return null;
  const reward = totalReward(levels);
  save.levelPrize = save.player.level;
  applyReward(save, { gold: reward.gold, gems: reward.gems, items: reward.items }, balance); // sem XP: não sobe de nível aqui
  save.freeSummons += reward.freeSummons;
  return { levels, reward };
}
