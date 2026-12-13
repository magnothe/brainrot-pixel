// Aura discreta por raridade, em blocos (pixel art), só com código: um anel fino no chão, algumas
// faíscas e um contorno suave no sprite. Comum não tem; só muda a cor e a quantidade de faíscas.

const STYLE = {
  Raro: { color: '#5bb8e8', ring: 0.35, motes: 0 },
  Epico: { color: '#b06be0', ring: 0.4, motes: 3, glow: 'rgba(176, 107, 224, 0.75)' },
  Lendario: { color: '#ffce4a', ring: 0.5, motes: 4, glow: 'rgba(255, 190, 40, 0.8)' },
  Mitico: { rainbow: true, ring: 0.55, motes: 5, glow: 'rainbow' },
};

const PX = 4;
const snap = (v) => Math.round(v / PX) * PX;
const frac = (v) => v - Math.floor(v);
const hash = (n) => frac(Math.sin(n * 127.1) * 43758.5453);
const hue = (h, a = 1) => `hsla(${Math.round(frac(h) * 24) * 15}, 80%, 68%, ${a})`;

export function hasAura(rarity) {
  return !!STYLE[rarity];
}

/** Contorno suave do sprite (usar como shadowColor). null = sem brilho. */
export function auraGlow(rarity, time) {
  const g = STYLE[rarity]?.glow;
  return g === 'rainbow' ? hue(time * 0.12, 0.8) : g ?? null;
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
  const t = time + seed * 1.7;

  // anel fino no chão
  const rw = w * 0.5;
  const rh = rw * 0.24;
  const n = Math.round(rw / 2.4);
  ctx.globalAlpha = base * alpha * st.ring;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillStyle = st.rainbow ? hue(i / n + t * 0.1) : st.color;
    ctx.fillRect(snap(x + Math.cos(a) * rw), snap(y + Math.sin(a) * rh), PX, PX);
  }

  // poucas faíscas subindo devagar
  for (let i = 0; i < (lite ? 0 : st.motes); i++) {
    const r = hash(i + seed * 13 + 1);
    const p = frac(t * (0.16 + r * 0.12) + i / st.motes);
    ctx.fillStyle = st.rainbow ? hue(r) : st.color;
    ctx.globalAlpha = base * alpha * 0.7 * Math.sin(p * Math.PI);
    ctx.fillRect(snap(x + (hash(i * 7.7 + seed) - 0.5) * w), snap(y - p * h * 0.8), PX, PX);
  }
  ctx.globalAlpha = base;
}
