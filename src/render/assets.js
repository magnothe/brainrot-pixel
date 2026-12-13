// Carregamento de dados e imagens (lado do navegador).

export const ASSET_BASE = `${import.meta.env.BASE_URL}assets/`;

export function assetUrl(path) {
  return path ? ASSET_BASE + path : null;
}

async function fetchJson(path) {
  const res = await fetch(ASSET_BASE + path);
  if (!res.ok) throw new Error(`Falha ao carregar ${path}: ${res.status}`);
  return res.json();
}

let dataPromise = null;
/** Carrega manifest.json + roster.json uma vez só. */
export function loadGameData() {
  dataPromise ??= Promise.all([fetchJson('manifest.json'), fetchJson('roster.json')]).then(
    ([manifest, roster]) => ({ manifest, roster, manifestIds: new Set(Object.keys(manifest.characters)) }),
  );
  return dataPromise;
}

const imageCache = new Map();

function loadOne(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Imagem não encontrada: ${url}`));
    img.src = url;
  });
}

/** Carrega uma imagem com cache; tenta os caminhos em ordem (ex.: .webp e depois .png). */
export function loadImage(...paths) {
  const key = paths.join('|');
  if (!imageCache.has(key)) {
    const p = paths.reduce(
      (prev, path) => prev.catch(() => loadOne(assetUrl(path))),
      Promise.reject(new Error('start')),
    );
    imageCache.set(key, p);
  }
  return imageCache.get(key);
}

/** Folha de sprites do personagem (webp, com fallback para png). */
export function loadSheet(def) {
  const webp = def.sheet;
  const png = webp.replace(/\.webp$/i, '.png');
  return loadImage(webp, png);
}

/** Imagem opcional: resolve null se não existir (para fundos procedurais). */
export function loadOptionalImage(path) {
  return loadImage(path).catch(() => null);
}
