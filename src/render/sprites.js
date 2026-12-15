// Desenho de personagens no canvas. Sempre sem suavização (pixels nítidos).
import { frameAt, fallbackTransform } from './anim.js';

import { applyVariantGlow, drawVariantSparkles, variantFrame } from './variants.js';

let scratch = null;
function getScratch(w, h) {
  scratch ??= document.createElement('canvas');
  if (scratch.width < w) scratch.width = w;
  if (scratch.height < h) scratch.height = h;
  const c = scratch.getContext('2d');
  c.imageSmoothingEnabled = false;
  return { canvas: scratch, ctx: c };
}

export function setupCanvas(ctx) {
  ctx.imageSmoothingEnabled = false;
  return ctx;
}

/** Pixels nítidos para todos, menos as skins (def.smooth): o detalhe fino delas vira chiado sem suavização. */
function setSmoothing(ctx, def) {
  ctx.imageSmoothingEnabled = !!def.smooth;
  if (def.smooth) ctx.imageSmoothingQuality = 'high';
}

/**
 * Desenho grande da skin parada (def.art), respirando de leve, apoiado em (x, y) = pés.
 * @param {number} o.height altura do desenho na tela
 */
export function drawStillArt(ctx, { img, def, t, x, y, height, flip = false }) {
  const h = height * (1 + 0.0125 * (1 - Math.cos(t * Math.PI * 2)));
  const w = (height * img.naturalWidth) / img.naturalHeight;
  ctx.save();
  setSmoothing(ctx, def);
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h, w, h);
  ctx.restore();
}

/**
 * Desenha um quadro de animação apoiado em (x, y) = pé do personagem (bottom-center).
 * @param {object} o
 * @param {HTMLImageElement} o.img folha
 * @param {object} o.def entrada do manifest
 * @param {object} o.anim animação resolvida (resolveAnim)
 * @param {number} o.t segundos desde o início da animação
 * @param {number} o.scale escala (1 = tamanho da célula)
 * @param {boolean} [o.flip] espelha (time inimigo)
 * @param {number} [o.flash] 0..1 de branco por cima (dano)
 * @param {string} [o.tint] cor rgba sobreposta (ex.: corrompido)
 * @param {number} [o.alpha]
 * @param {string} [o.variant] gold | diamond | rainbow | cosmic (acabamento da variante)
 * @param {boolean} [o.variantFx] brilho e estrelinhas da variante (desligar na qualidade leve)
 * @returns {{done:boolean, frame:number}}
 */
export function drawCharacter(ctx, o) {
  const { img, def, anim, t, x, y, scale, flip = false, flash = 0, tint = null, alpha = 1, variant = null, variantFx = true } = o;
  const { frame, done } = frameAt(anim, t);
  const fx = fallbackTransform(anim, t, def.cellH);
  const w = def.cellW;
  const h = def.cellH;
  const sx = frame * w;
  const sy = anim.row * h;

  let source = img;
  let srcX = sx;
  let srcY = sy;
  const vf = variant && variant !== 'normal' ? variantFrame(img, sx, sy, w, h, variant) : null;
  if (vf) {
    source = vf.canvas;
    srcX = 0;
    srcY = 0;
  }
  if (flash > 0 || tint) {
    const s = getScratch(w, h);
    s.ctx.clearRect(0, 0, w, h);
    s.ctx.globalCompositeOperation = 'source-over';
    s.ctx.globalAlpha = 1;
    s.ctx.drawImage(source, srcX, srcY, w, h, 0, 0, w, h);
    s.ctx.globalCompositeOperation = 'source-atop';
    if (tint) {
      s.ctx.fillStyle = tint;
      s.ctx.fillRect(0, 0, w, h);
    }
    if (flash > 0) {
      s.ctx.globalAlpha = Math.min(1, flash);
      s.ctx.fillStyle = '#fff';
      s.ctx.fillRect(0, 0, w, h);
    }
    s.ctx.globalCompositeOperation = 'source-over';
    s.ctx.globalAlpha = 1;
    source = s.canvas;
    srcX = 0;
    srcY = 0;
  }

  const dw = Math.round(w * scale);
  const dh = Math.round(h * scale);
  const dir = flip ? -1 : 1;
  ctx.save();
  setSmoothing(ctx, def);
  ctx.globalAlpha *= alpha * fx.alpha;
  ctx.translate(Math.round(x + fx.dx * scale * dir), Math.round(y + fx.dy * scale));
  if (fx.rot) ctx.rotate(fx.rot * dir);
  if (flip) ctx.scale(-1, 1);
  const time = performance.now() / 1000;
  if (vf && variantFx) {
    ctx.save();
    applyVariantGlow(ctx, variant, scale, time);
    ctx.drawImage(source, srcX, srcY, w, h, -Math.round(dw / 2), -dh, dw, dh);
    ctx.restore();
    if (!flash) drawVariantSparkles(ctx, variant, vf.sparkles, -Math.round(dw / 2), -dh, scale, time);
  } else {
    ctx.drawImage(source, srcX, srcY, w, h, -Math.round(dw / 2), -dh, dw, dh);
  }
  ctx.restore();
  return { done, frame };
}

const RARITY_FRAME = {
  Comum: '#8f8a80',
  Raro: '#3f8fb5',
  Epico: '#7d3c98',
  Lendario: '#e8b628',
  Mitico: '#e0457b',
};

/** Placeholder para personagem sem sprite: card com silhueta e nome. Apoiado em (x, y) = base. */
export function drawPlaceholder(ctx, { x, y, height = 160, name = '???', rarity = 'Comum', flip = false, label = null }) {
  const h = Math.round(height);
  const w = Math.round(h * 0.68);
  const left = Math.round(x - w / 2);
  const top = Math.round(y - h);
  const px = Math.max(2, Math.round(h / 60)); // tamanho de "pixel"
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // sombra dura
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(left + px, top + px * 2, w, h);
  // borda por raridade + creme
  ctx.fillStyle = RARITY_FRAME[rarity] ?? RARITY_FRAME.Comum;
  ctx.fillRect(left, top, w, h);
  ctx.fillStyle = '#F3E3C3';
  ctx.fillRect(left + px * 2, top + px * 2, w - px * 4, h - px * 4);
  // silhueta (cabeça + corpo) em blocos
  ctx.fillStyle = '#3b2b22';
  const cx = x + (flip ? -1 : 1) * 0;
  const headR = Math.round(h * 0.13);
  const headY = top + Math.round(h * 0.3);
  for (let dy = -headR; dy <= headR; dy += px)
    for (let dx = -headR; dx <= headR; dx += px)
      if (dx * dx + dy * dy <= headR * headR) ctx.fillRect(Math.round(cx + dx), Math.round(headY + dy), px, px);
  const bodyTop = headY + headR - px;
  const bodyW = Math.round(w * 0.5);
  const bodyH = Math.round(h * 0.3);
  for (let row = 0; row < bodyH; row += px) {
    const k = row / bodyH;
    const rw = Math.round(bodyW * (0.55 + 0.45 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.5)));
    ctx.fillRect(Math.round(cx - rw / 2), bodyTop + row, rw, px);
  }
  // "?"
  ctx.fillStyle = '#F3E3C3';
  ctx.font = `700 ${Math.round(headR * 1.3)}px "BL Digits", "Pixelify Sans", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', cx, headY + px);
  // nome
  ctx.fillStyle = '#2a1a12';
  ctx.font = `400 ${Math.max(10, Math.round(h * 0.08))}px "BL Digits", "Pixelify Sans", monospace`;
  ctx.textBaseline = 'alphabetic';
  wrapText(ctx, name, x, top + Math.round(h * 0.8), w - px * 6, Math.round(h * 0.085));
  if (label) {
    ctx.fillStyle = '#B5532D';
    ctx.font = `400 ${Math.max(8, Math.round(h * 0.06))}px "Silkscreen", monospace`;
    ctx.fillText(label, x, top + h - px * 4);
  }
  ctx.restore();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else cur = test;
  }
  if (cur) lines.push(cur);
  lines.slice(0, 2).forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
}
