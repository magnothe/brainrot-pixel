import { afterEach, describe, expect, it } from 'vitest';
import balance from '../core/data/balance.json';
import { purchase } from './payments.js';
import { infiniteOn, isTestAccount, setInfinite, setTestAccount } from './testMode.js';

afterEach(() => setTestAccount(null));

describe('recursos infinitos por conta', () => {
  it('só a conta liberada tem (maiúsculas e espaços não importam)', async () => {
    await setTestAccount(' MagnoTheFilho@gmail.com ');
    expect(isTestAccount()).toBe(true);
    expect(infiniteOn()).toBe(true);
    expect((await purchase({ id: 'gems_1' })).ok).toBe(true);
  });

  it('as outras contas e o jogo sem login usam o saldo de verdade', async () => {
    for (const email of ['outra@gmail.com', 'magnothefilho@gmail.com.br', '', null, undefined]) {
      await setTestAccount(email);
      setInfinite(true); // nem forçando
      expect(balance.infiniteWallet).toEqual([]);
      expect((await purchase({ id: 'gems_1' })).ok).toBe(false);
    }
  });

  it('sair da conta liberada desliga na hora', async () => {
    await setTestAccount('magnothefilho@gmail.com');
    await setTestAccount(undefined);
    expect(infiniteOn()).toBe(false);
  });
});
