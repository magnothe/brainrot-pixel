// Camada de persistência. Adaptadores com load/save/remove (e flush opcional):
// local (sem login) ou nuvem (Firebase, por conta — veja cloudAdapter.js).
import { createNewSave, migrateSave } from '../core/save.js';
import { createCloudAdapter } from './cloudAdapter.js';
import { createLocalAdapter } from './localAdapter.js';

// chave com o nome antigo do jogo: trocar apagaria o progresso de quem já joga
export const SAVE_KEY = 'brainrot-legends.save';
const BACKUP_KEY = 'brainrot-legends.save.backup';

let adapter = createLocalAdapter();

export function setStorageAdapter(a) {
  adapter = a;
}

/** Passa a salvar na conta `uid`, usando `store` (documento do jogador no banco). */
export function setCloudStorage(uid, store) {
  adapter = createCloudAdapter({ store, local: createLocalAdapter(), uid, saveKey: SAVE_KEY });
}

/** Envia já para a nuvem o que estiver pendente (sem efeito no modo local). */
export async function flushGame() {
  return adapter.flush?.() ?? true;
}

/**
 * Carrega (ou cria) o save. Saves antigos são migrados; um save corrompido vira backup
 * e o jogo começa um novo, para nunca travar.
 */
export async function loadGame(balance, now = Date.now()) {
  const raw = await adapter.load(SAVE_KEY);
  if (raw) {
    try {
      const s = migrateSave(raw, balance, now);
      if (s) return { save: s, isNew: false };
    } catch (e) {
      console.warn('Save inválido, guardando backup e começando outro.', e);
    }
    await adapter.save(BACKUP_KEY, raw);
  }
  const seed = (now ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
  return { save: createNewSave(balance, now, seed), isNew: true };
}

export async function saveGame(save, now = Date.now()) {
  save.updatedAt = now;
  save.idle.lastSeen = now;
  return adapter.save(SAVE_KEY, save);
}

export async function deleteGame() {
  await adapter.remove(SAVE_KEY);
}
