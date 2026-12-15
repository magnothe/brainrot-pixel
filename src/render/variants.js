// Acabamento visual das variantes (Dourado, Diamante, Arco-íris, Cósmico), feito por código em cima
// do sprite normal: qualquer brainrot novo já ganha as 5 versões sem arte extra.
// Cada quadro é recolorido uma vez e guardado em cache; o brilho e as estrelinhas são desenhados por quadro.

export const VARIANT_STYLE = {
  gold: { color: '#ffbf1f', screen: 'rgba(255, 236, 170, 0.18)', glow: 'rgba(255, 196, 40, 0.95)', sparkle: '#fffbe0', sparkles: 7 },
  diamond: { color: '#59c8ff', screen: 'rgba(225, 248, 255, 0.42)', glow: 'rgba(110, 215, 255, 0.95)', stripes: true, sparkle: '#ffffff', sparkles: 6 },
  rainbow: { rainbow: true, screen: 'rgba(255, 255, 255, 0.12)', glow: 'rgba(255, 80, 200, 0.9)', sparkle: '#ffffff', sparkles: 11 },
  cosmic: { color: '#9a3ee0', multiply: '#6c4cb0', screen: 'rgba(120, 60, 200, 0.12)', glow: 'rgba(150, 70, 255, 0.95)', stars: true, sparkle: '#ffffff', sparkles: 16 },
};

/** Cores de moldura/selo da variante na interface. */
export const VARIANT_UI = {
  normal: { border: '#8f8a80', text: '#3a2a20' },
  gold: { border: '#e8b628', text: '#7a5200' },
  diamond: { border: '#5ec8f0', text: '#0e5a7a' },
  rainbow: { border: '#ff4fa0', text: '#a0105a' },
  cosmic: { border: '#8a3fe0', text: '#4a1a90' },
};

const cache = new WeakMap(); // imagem → Map(chave → {canvas, sparkles})

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function prng(seed) {
  let s = seed || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Recorte (sx, sy, w, h) de `img` recolorido na variante. Fica em cache.
 * @returns {{canvas:HTMLCanvasElement, sparkles:number[][]}|null} sparkles = [x, y, fase, tamanho]
 */
export function variantFrame(img, sx, sy, w, h, variant) {
  const st = VARIANT_STYLE[variant];
  if (!st || !img) return null;
  let m = cache.get(img);
  if (!m) cache.set(img, (m = new Map()));
  const key = `${variant}|${sx}|${sy}|${w}|${h}`;
  const hit = m.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingEnabled = false;
  c.drawImage(img, sx, sy, w, h, 0, 0, w, h);
  const rnd = prng(hashStr(key));

  // 1) troca a cor mantendo a luz/sombra do desenho
  c.globalCompositeOperation = 'color';
  if (st.rainbow) {
    const g = c.createLinearGradient(0, 0, w, h);
    ['#ff3b3b', '#ff9a1f', '#ffe92e', '#3ee05a', '#2ec5ff', '#5a5bff', '#d23cff'].forEach((col, i, a) => g.addColorStop(i / (a.length - 1), col));
    c.fillStyle = g;
  } else c.fillStyle = st.color;
  c.fillRect(0, 0, w, h);
  if (st.multiply) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = st.multiply;
    c.fillRect(0, 0, w, h);
  }
  if (st.screen) {
    c.globalCompositeOperation = 'screen';
    c.fillStyle = st.screen;
    c.fillRect(0, 0, w, h);
  }
  // 2) recorta de volta no formato do personagem
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(img, sx, sy, w, h, 0, 0, w, h);

  // 3) detalhes por cima, só onde há desenho
  c.globalCompositeOperation = 'source-atop';
  if (st.stripes) {
    // faixas de reflexo na diagonal
    c.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (const [k, bw] of [[0.3, 0.07], [0.42, 0.03], [0.68, 0.05]]) {
      const x = w * k;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + w * bw, 0);
      c.lineTo(x + w * bw - h * 0.6, h);
      c.lineTo(x - h * 0.6, h);
      c.closePath();
      c.fill();
    }
  }
  if (st.stars) {
    // céu estrelado dentro do corpo
    const n = Math.round((w * h) / 900);
    for (let i = 0; i < n; i++) {
      c.fillStyle = rnd() < 0.7 ? 'rgba(255,255,255,0.85)' : 'rgba(255,170,240,0.9)';
      const s = rnd() < 0.85 ? 1 : 2;
      c.fillRect(Math.floor(rnd() * w), Math.floor(rnd() * h), s * 2, s * 2);
    }
  }
  c.globalCompositeOperation = 'source-over';

  // posições das estrelinhas (sempre em cima de um pixel do desenho)
  const sparkles = [];
  try {
    const data = c.getImageData(0, 0, w, h).data;
    for (let tries = 0; sparkles.length < st.sparkles && tries < 400; tries++) {
      const x = Math.floor(rnd() * w);
      const y = Math.floor(rnd() * h);
      if (data[(y * w + x) * 4 + 3] > 200) sparkles.push([x, y, rnd() * Math.PI * 2, rnd() < 0.35 ? 2 : 1]);
    }
  } catch {
    /* canvas contaminado: sem estrelinhas */
  }
  const out = { canvas, sparkles };
  m.set(key, out);
  return out;
}

/**
 * Brilho em volta (sombra colorida) antes de desenhar o sprite. Chamar com ctx.save()/restore() em volta.
 * @param {number} pxScale escala em pixels de tela (para o raio do brilho acompanhar o tamanho)
 */
export function applyVariantGlow(ctx, variant, pxScale, time) {
  const st = VARIANT_STYLE[variant];
  if (!st) return;
  ctx.shadowColor = st.glow;
  const m = ctx.getTransform(); // a sombra não acompanha a escala do canvas
  ctx.shadowBlur = Math.max(4, 22 * pxScale) * Math.hypot(m.a, m.b) * (0.8 + 0.2 * Math.sin(time * 3));
}

/**
 * Estrelinhas "+" piscando, em coordenadas da célula já transformadas (origem no canto do desenho).
 * @param {number} ox canto esquerdo do desenho @param {number} oy topo do desenho
 */
export function drawVariantSparkles(ctx, variant, sparkles, ox, oy, scale, time) {
  const st = VARIANT_STYLE[variant];
  if (!st || !sparkles?.length) return;
  ctx.fillStyle = st.sparkle;
  const base = ctx.globalAlpha;
  const unit = Math.max(1, Math.round(2.5 * scale * 2)) / 2;
  for (const [x, y, ph, size] of sparkles) {
    const k = Math.sin(time * 2.6 + ph);
    if (k < 0.15) continue;
    const s = Math.max(1, Math.round(unit * size * (0.6 + 0.4 * k)));
    const px = Math.round(ox + x * scale);
    const py = Math.round(oy + y * scale);
    ctx.globalAlpha = base * Math.min(1, k * 1.4);
    ctx.fillRect(px - s * 2, py - Math.floor(s / 2), s * 4 + 1, s);
    ctx.fillRect(px - Math.floor(s / 2), py - s * 2, s, s * 4 + 1);
  }
  ctx.globalAlpha = base;
}
