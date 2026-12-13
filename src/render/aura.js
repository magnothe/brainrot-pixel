// Aura por raridade, desenhada atrás do personagem em blocos (pixel art), só com código:
// Comum não tem; Raro = anel e faíscas; Épico = chamas roxas; Lendário = fogo dourado e raios de luz;
// Mítico = fogo arco-íris, raios e estrelas em órbita.

const STYLE = {
  Raro: { ring: ['#3fa9e0'], motes: 6, colors: ['#8fdcff', '#3fa9e0'] },
  Epico: { ring: ['#a24fd6'], flame: 1.0, alpha: 0.6, glow: '#b45cff', motes: 9, colors: ['#e2b0ff', '#a24fd6', '#6a2a9a'] },
  Lendario: { ring: ['#ffc629', '#fff0a8'], flame: 1.3, alpha: 0.72, glow: '#ffb400', rays: 8, motes: 14, colors: ['#fff6c4', '#ffc629', '#f0821e'] },
  Mitico: { ring: ['#ff5a5a', '#ffd23a', '#59e07a', '#4fc3ff', '#c86bff'], rainbow: true, flame: 1.42, alpha: 0.7, glow: 'rainbow', rays: 12, motes: 20, orbit: 5 },
};

const PX = 4;
const snap = (v) => Math.round(v / PX) * PX;
const frac = (v) => v - Math.floor(v);
const hash = (n) => frac(Math.sin(n * 127.1) * 43758.5453);
const hue = (h, l = 60) => `hsl(${Math.round(frac(h) * 24) * 15}, 95%, ${l}%)`;

/** Contorno luminoso do sprite (usar como shadowColor). null = sem brilho. */
export function auraGlow(rarity, time) {
  const g = STYLE[rarity]?.glow;
  return g === 'rainbow' ? hue(time * 0.35, 60) : g ?? null;
}

export function hasAura(rarity) {
  return !!STYLE[rarity];
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} o
 * @param {string} o.rarity @param {number} o.x @param {number} o.y pé do personagem
 * @param {number} o.h altura do desenho na tela @param {number} [o.w] largura da aura
 * @param {number} o.time segundos @param {number} [o.alpha] @param {number} [o.seed] @param {boolean} [o.lite] qualidade leve
 */
export function drawAura(ctx, { rarity, x, y, h, w = h * 0.95, time, alpha = 1, seed = 0, lite = false }) {
  const st = STYLE[rarity];
  if (!st || alpha <= 0) return;
  const base = ctx.globalAlpha;
  const set = (a) => (ctx.globalAlpha = base * alpha * Math.max(0, Math.min(1, a)));
  const t = time + seed * 1.7;
  const color = (k, i) => (st.rainbow ? hue(k + t * 0.25) : st.colors[i % st.colors.length]);
  ctx.save();

  // raios de luz girando atrás
  if (st.rays && !lite) {
    const cy = y - h * 0.5;
    for (let i = 0; i < st.rays; i++) {
      const a = (i / st.rays) * Math.PI * 2 + t * 0.35;
      const len = h * (0.78 + 0.12 * Math.sin(t * 2 + i * 1.9));
      const half = (Math.PI / st.rays) * 0.42;
      ctx.fillStyle = color(i / st.rays, 1);
      set(0.34);
      ctx.beginPath();
      ctx.moveTo(x, cy);
      ctx.lineTo(x + Math.cos(a - half) * len, cy + Math.sin(a - half) * len);
      ctx.lineTo(x + Math.cos(a + half) * len, cy + Math.sin(a + half) * len);
      ctx.fill();
    }
  }

  // anel no chão
  const pulse = 1 + 0.06 * Math.sin(t * 4);
  const rw = w * 0.56 * pulse;
  const rh = rw * 0.26;
  const n = Math.round(rw / 2.2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillStyle = st.rainbow ? hue(i / n + t * 0.4) : st.ring[Math.floor((i / n) * 8 + t * 3) % st.ring.length];
    set(0.85);
    ctx.fillRect(snap(x + Math.cos(a) * rw), snap(y + Math.sin(a) * rh), PX + 2, PX);
  }

  // chamas: colunas de blocos com altura ondulando
  if (st.flame) {
    const half = w * 0.56;
    const step = PX * 2;
    for (let cx = -half; cx <= half; cx += step) {
      const k = cx / half;
      const env = Math.sqrt(Math.max(0, 1 - k * k));
      const wob = 0.82 + 0.13 * Math.sin(t * 7 + cx * 0.16) + 0.1 * Math.sin(t * 11.3 - cx * 0.31);
      const top = h * st.flame * env * wob;
      const bottom = rh * env * 0.8;
      for (const [f0, f1, i, a] of [[0, 0.45, 2, 0.55], [0.45, 0.78, 1, 0.8], [0.78, 1, 0, 1]]) {
        const y0 = snap(y + bottom - (top + bottom) * f1);
        const y1 = snap(y + bottom - (top + bottom) * f0);
        ctx.fillStyle = st.rainbow ? hue(k * 0.35 + f0 * 0.4 + t * 0.3, 55 + (2 - i) * 8) : color(0, i);
        set(st.alpha * a);
        ctx.fillRect(snap(x + cx), y0, step, y1 - y0);
      }
    }
  }

  // faíscas subindo
  for (let i = 0; i < (lite ? Math.ceil(st.motes / 3) : st.motes); i++) {
    const r = hash(i + seed * 13);
    const p = frac(t * (0.35 + r * 0.4) + hash(i * 3.3));
    const sx = x + (hash(i * 7.7) - 0.5) * w * 1.25 + Math.sin(t * 3 + i) * 5;
    const size = p > 0.7 ? PX : PX + 2;
    ctx.fillStyle = color(r, i);
    set(1 - p);
    ctx.fillRect(snap(sx), snap(y - p * h * 1.25), size, size);
  }
  ctx.restore();
  ctx.globalAlpha = base;
}

/** Parte da aura que passa na frente: estrelas em órbita (só Mítico). */
export function drawAuraFront(ctx, { rarity, x, y, h, w = h * 0.95, time, alpha = 1, seed = 0 }) {
  const st = STYLE[rarity];
  if (!st?.orbit || alpha <= 0) return;
  const base = ctx.globalAlpha;
  for (let i = 0; i < st.orbit; i++) {
    const a = time * 1.8 + seed + (i / st.orbit) * Math.PI * 2;
    const depth = Math.sin(a);
    const px = snap(x + Math.cos(a) * w * 0.66);
    const py = snap(y - h * 0.45 + depth * h * 0.14);
    ctx.globalAlpha = base * alpha * (depth > 0 ? 1 : 0.35);
    ctx.fillStyle = hue(i / st.orbit + time * 0.2, 70);
    ctx.fillRect(px - 6, py - 2, 12, 4);
    ctx.fillRect(px - 2, py - 6, 4, 12);
    ctx.fillStyle = '#fff';
    ctx.fillRect(px - 2, py - 2, 4, 4);
  }
  ctx.globalAlpha = base;
}
