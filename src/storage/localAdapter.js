// Adaptador de armazenamento local. Mesma interface que um adaptador de Firebase teria:
// load(key) → objeto|null, save(key, obj) → boolean, remove(key).

export function createLocalAdapter(storage = globalThis.localStorage) {
  return {
    async load(key) {
      try {
        const raw = storage?.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    async save(key, data) {
      try {
        storage?.setItem(key, JSON.stringify(data));
        return true;
      } catch {
        return false;
      }
    },
    async remove(key) {
      try {
        storage?.removeItem(key);
      } catch {
        /* ignora */
      }
    },
  };
}

/** Adaptador em memória (testes / navegação privada sem storage). */
export function createMemoryAdapter() {
  const m = new Map();
  return {
    async load(key) {
      return m.has(key) ? JSON.parse(m.get(key)) : null;
    },
    async save(key, data) {
      m.set(key, JSON.stringify(data));
      return true;
    },
    async remove(key) {
      m.delete(key);
    },
  };
}
