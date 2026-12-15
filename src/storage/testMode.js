// Recursos infinitos (teste): só existem para as contas de OWNERS. Para todas as outras, e sem login,
// vale o saldo de verdade. A conta liberada pode desligar neste aparelho, em Configurações.
import balance from '../core/data/balance.json';

// SHA-256 do e-mail em minúsculas: o código do site é público e assim o endereço não aparece nele.
// Para liberar outra conta, some o resultado de:  printf 'email@exemplo.com' | sha256sum
const OWNERS = ['dcf22674e1edb0cca306ca880a33286b0e4904640653087a9b6e5663db371340'];
const KEY = 'brainrot-legends.infinito';
const ALL = ['gold', 'gems', 'brainCoins', 'scrolls'];

let owner = false;

async function sha256(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function apply(on) {
  balance.infiniteWallet = on && owner ? ALL : [];
}

/** Chamado a cada login (e ao sair, sem e-mail), antes de abrir o jogo. */
export async function setTestAccount(email) {
  owner = false;
  apply(false);
  if (!email) return;
  try {
    owner = OWNERS.includes(await sha256(email.trim().toLowerCase()));
  } catch {
    return; // navegador sem crypto.subtle (site sem https): segue como conta comum
  }
  let off = false;
  try {
    off = localStorage.getItem(KEY) === 'off';
  } catch {
    /* sem armazenamento */
  }
  apply(!off);
}

/** Esta conta tem as ferramentas de teste (recursos infinitos e compras simuladas)? */
export const isTestAccount = () => owner;

export const infiniteOn = () => balance.infiniteWallet.length > 0;

export function setInfinite(on) {
  apply(on);
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* sem armazenamento: vale só até recarregar */
  }
}
