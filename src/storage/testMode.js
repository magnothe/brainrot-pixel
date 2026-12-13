// Recursos infinitos (teste): liga/desliga neste aparelho, sem mexer no balance.json.
import balance from '../core/data/balance.json';

const KEY = 'brainrot-legends.infinito';
const FULL = balance.infiniteWallet ?? [];
export const CAN_TOGGLE_INFINITE = FULL.length > 0;

function apply(on) {
  balance.infiniteWallet = on ? FULL : [];
}
export function infiniteOn() {
  return (balance.infiniteWallet ?? []).length > 0;
}
export function setInfinite(on) {
  apply(on);
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* sem armazenamento: vale só até recarregar */
  }
}
try {
  if (localStorage.getItem(KEY) === 'off') apply(false);
} catch {
  /* sem armazenamento */
}
