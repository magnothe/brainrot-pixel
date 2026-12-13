import pt from './pt.json';

const dictionaries = { pt };
let current = dictionaries.pt;

export function setLanguage(lang) {
  current = dictionaries[lang] ?? dictionaries.pt;
}

/** t('common.level', { n: 8 }) → "Nv 8". Chave ausente volta a própria chave. */
export function t(key, vars) {
  let s = current[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function formatNumber(n) {
  return Math.floor(n).toLocaleString('pt-BR');
}
