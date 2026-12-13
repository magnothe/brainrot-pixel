// Adaptador de nuvem: o save do jogador logado mora num documento só dele no Firestore.
//
// O jogo chama save() a cada poucos segundos. Para não gastar a cota grátis do Firestore,
// cada save vai na hora para o armazenamento local (por conta) e sobe para a nuvem no máximo
// a cada `minIntervalMs`; flush() força a subida (ao esconder a aba, sair da conta etc.).
// Ao carregar, vale o save mais novo (updatedAt) entre nuvem e cópia local.
//
// `store` é a ponte com o banco: read() → {json, updatedAt}|null, write(rec), remove().
// Fica injetável para os testes rodarem sem Firebase.

export function createCloudAdapter({ store, local, uid, saveKey, minIntervalMs = 30000, now = () => Date.now() }) {
  const localKey = (key) => `${key}.${uid}`;
  let lastCloudAt = -Infinity;
  let pending = null; // save esperando para subir
  let timer = 0;
  let claimedLegacy = false; // save de convidado (antes do login) adotado por esta conta

  async function pushNow() {
    clearTimeout(timer);
    timer = 0;
    if (!pending) return true;
    const data = pending;
    pending = null;
    lastCloudAt = now();
    try {
      await store.write({ json: JSON.stringify(data), updatedAt: data.updatedAt ?? now(), saveVersion: data.saveVersion ?? 0, level: data.player?.level ?? 1 });
      if (claimedLegacy) {
        claimedLegacy = false;
        await local.remove(saveKey);
      }
      return true;
    } catch (e) {
      console.warn('Falha ao salvar na nuvem; tenta de novo no próximo save.', e);
      if (!pending) pending = data;
      return false;
    }
  }

  return {
    async load(key) {
      if (key !== saveKey) return local.load(localKey(key));
      // erro de leitura sobe: começar um save novo por engano apagaria o progresso da nuvem
      const rec = await store.read();
      let cloud = null;
      if (rec?.json) {
        try {
          cloud = JSON.parse(rec.json);
        } catch {
          cloud = null;
        }
      }
      const mine = await local.load(localKey(key));
      let best = newest(cloud, mine);
      if (!best) {
        const legacy = await local.load(saveKey);
        if (legacy) {
          best = legacy;
          claimedLegacy = true;
        }
      }
      return best;
    },

    async save(key, data) {
      const ok = await local.save(localKey(key), data);
      if (key !== saveKey) return ok;
      pending = data;
      const wait = lastCloudAt + minIntervalMs - now();
      if (wait <= 0) await pushNow();
      else if (!timer) timer = setTimeout(pushNow, wait);
      return ok;
    },

    async remove(key) {
      await local.remove(localKey(key));
      if (key !== saveKey) return;
      pending = null;
      clearTimeout(timer);
      timer = 0;
      await store.remove();
    },

    /** Sobe o que estiver pendente agora. */
    flush: pushNow,
  };
}

function newest(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  return (b.updatedAt ?? 0) > (a.updatedAt ?? 0) ? b : a;
}
