import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCloudAdapter } from './cloudAdapter.js';
import { createMemoryAdapter } from './localAdapter.js';

const KEY = 'brainrot-legends.save';

function fakeStore(initial = null) {
  const s = {
    rec: initial,
    writes: 0,
    fail: false,
    async read() {
      if (s.fail) throw new Error('offline');
      return s.rec;
    },
    async write(rec) {
      if (s.fail) throw new Error('offline');
      s.writes += 1;
      s.rec = rec;
    },
    async remove() {
      s.rec = null;
    },
  };
  return s;
}

function setup({ cloud = null, clock = { t: 1000 } } = {}) {
  const store = fakeStore(cloud);
  const local = createMemoryAdapter();
  const adapter = createCloudAdapter({ store, local, uid: 'u1', saveKey: KEY, minIntervalMs: 30000, now: () => clock.t });
  return { store, local, adapter, clock };
}

const rec = (save) => ({ json: JSON.stringify(save), updatedAt: save.updatedAt });

afterEach(() => vi.useRealTimers());

describe('adaptador de nuvem', () => {
  it('carrega da nuvem quando não há cópia local', async () => {
    const { adapter } = setup({ cloud: rec({ updatedAt: 5, gold: 10 }) });
    expect(await adapter.load(KEY)).toEqual({ updatedAt: 5, gold: 10 });
  });

  it('fica com o save mais novo entre nuvem e cópia local', async () => {
    const { adapter, local } = setup({ cloud: rec({ updatedAt: 5, gold: 10 }) });
    await local.save(`${KEY}.u1`, { updatedAt: 9, gold: 99 });
    expect((await adapter.load(KEY)).gold).toBe(99);
  });

  it('adota o save de convidado (antes do login) e o apaga depois de subir', async () => {
    const { adapter, local, store } = setup();
    await local.save(KEY, { updatedAt: 3, gold: 7 });
    const s = await adapter.load(KEY);
    expect(s.gold).toBe(7);
    await adapter.save(KEY, s);
    expect(store.writes).toBe(1);
    expect(await local.load(KEY)).toBeNull();
  });

  it('erro ao ler a nuvem sobe (não começa um save novo por cima)', async () => {
    const { adapter, store } = setup();
    store.fail = true;
    await expect(adapter.load(KEY)).rejects.toThrow('offline');
  });

  it('grava local sempre, mas sobe para a nuvem no máximo a cada intervalo', async () => {
    vi.useFakeTimers();
    const { adapter, store, local, clock } = setup();
    await adapter.save(KEY, { updatedAt: 1, gold: 1 });
    expect(store.writes).toBe(1);
    clock.t += 3000;
    await adapter.save(KEY, { updatedAt: 2, gold: 2 });
    clock.t += 3000;
    await adapter.save(KEY, { updatedAt: 3, gold: 3 });
    expect(store.writes).toBe(1);
    expect((await local.load(`${KEY}.u1`)).gold).toBe(3);
    clock.t += 30000;
    await vi.runAllTimersAsync();
    expect(store.writes).toBe(2);
    expect(JSON.parse(store.rec.json).gold).toBe(3);
  });

  it('flush sobe o pendente na hora', async () => {
    const { adapter, store, clock } = setup();
    await adapter.save(KEY, { updatedAt: 1 });
    clock.t += 1000;
    await adapter.save(KEY, { updatedAt: 2, gold: 5 });
    await adapter.flush();
    expect(store.writes).toBe(2);
    expect(JSON.parse(store.rec.json).gold).toBe(5);
  });

  it('falha ao gravar mantém o pendente para a próxima tentativa', async () => {
    const { adapter, store } = setup();
    store.fail = true;
    await adapter.save(KEY, { updatedAt: 1, gold: 4 });
    store.fail = false;
    await adapter.flush();
    expect(JSON.parse(store.rec.json).gold).toBe(4);
  });

  it('backup fica só no local, e remove apaga nuvem e cópia local', async () => {
    const { adapter, store, local } = setup();
    await adapter.save('brainrot-legends.save.backup', { x: 1 });
    expect(store.writes).toBe(0);
    await adapter.save(KEY, { updatedAt: 1 });
    await adapter.remove(KEY);
    expect(store.rec).toBeNull();
    expect(await local.load(`${KEY}.u1`)).toBeNull();
  });
});
