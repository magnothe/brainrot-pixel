// Visual dos inimigos corrompidos pelo Il Lag: tinta roxa escura, falha (glitch) de vez em quando
// e olhos vermelhos piscando. Tudo em código, sem sprites novos.
//
// Os olhos são posicionados por quadro: no quadro 0 do idle medimos onde ficam (EYES, em px da
// célula) relativos ao topo da cabeça e à frente do rosto; nos outros quadros achamos de novo o
// topo e a frente e reaplicamos o mesmo deslocamento, assim os olhos acompanham a animação.
// Em ataque, especial, dano e vitória, braços e armas enganam essa busca: nelas a posição vem medida
// quadro a quadro de poseEyes.json (lista vazia = rosto escondido, sem olhos). Os raios vêm de EYES.
import { fallbackTransform, frameAt } from './anim.js';
import poseEyes from './poseEyes.json';

export const CORRUPT_TINT = 'rgba(78, 18, 118, 0.42)';

/** Olhos no quadro 0 do idle (coordenadas da célula, personagem virado para a direita). r = raio em px. */
export const EYES = {
  tralalero: { eyes: [[200, 125]], r: 4 },
  bombardiro: { eyes: [[173, 105]], r: 4 },
  tungtung: { eyes: [[153, 97], [190, 97]], r: 8 },
  ta04: { eyes: [[187, 116], [225, 115]], r: 8 },
  lirili05: { eyes: [[259, 180]], r: 5 },
  brr06: { eyes: [[220, 87], [246, 87]], r: 5 },
  ballerina07: { eyes: [[237, 82], [285, 82]], r: 7 },
  cappuccino08: { eyes: [[200, 175], [241, 176]], r: 9 },
  espressona09: { eyes: [[224, 85], [267, 84]], r: 6 },
  chimpanzini10: { eyes: [[224, 70], [250, 70]], r: 4 },
  bananita11: { eyes: [[265, 96]], r: 5 },
  a12: { eyes: [[229, 105]], r: 8 },
  trulimero13: { eyes: [[305, 223], [365, 223]], r: 7 },
  boneca14: { eyes: [[186, 57, 11], [273, 56, 5]], r: 8 },
  bombombini15: { eyes: [[304, 69]], r: 4 },
  frigo16: { eyes: [[273, 87]], r: 6 },
  la17: { eyes: [[221, 134]], r: 6 },
  glorbo18: { eyes: [[314, 228, 7], [375, 225, 3]], r: 7 },
  burbaloni19: { eyes: [[272, 150]], r: 6 },
  bobritto20: { eyes: [[194, 96, 6], [241, 96, 4]], r: 6 },
  svinino21: { eyes: [[265, 171, 6], [316, 167, 3]], r: 6 },
  orangutini22: { eyes: [[184, 134], [199, 134]], r: 4 },
  rhino23: { eyes: [[213, 178]], r: 7 },
  brri24: { eyes: [[199, 144]], r: 5 },
  il25: { eyes: [[211, 112]], r: 5 },
  blueberrinni26: { eyes: [[243, 200]], r: 12 },
  girafa27: { eyes: [[237, 67]], r: 4 },
  pot28: { eyes: [[171, 80], [200, 80]], r: 7 },
  cocofanto29: { eyes: [[254, 133, 9], [328, 130, 6]], r: 9 },
  tigrrullini30: { eyes: [[275, 183, 6], [331, 183, 4]], r: 6 },
  graipussi31: { eyes: [[229, 127]], r: 10 },
  spioniro32: { eyes: [[188, 97]], r: 9 },
  zibra33: { eyes: [[259, 141]], r: 7 },
  strawberrelli34: { eyes: [[234, 44]], r: 6 },
  penguino35: { eyes: [[192, 117, 8], [235, 112, 4]], r: 8 },
  chef36: { eyes: [[201, 112, 8], [257, 111, 7]], r: 8 },
  tim37: { eyes: [[213, 91]], r: 5 },
  noobini38: { eyes: [[193, 102, 8], [229, 101, 7]], r: 8 },
  lionel39: { eyes: [[260, 121, 9], [309, 121, 8]], r: 9 },
  avocadini40: { eyes: [[182, 97, 13], [231, 97, 10]], r: 13 },
  pandaccini41: { eyes: [[266, 151, 7], [313, 149, 6]], r: 7 },
  talpa42: { eyes: [[269, 204, 13], [347, 200, 7]], r: 13 },
  torrtuginni43: { eyes: [[325, 192]], r: 10 },
  salamino45: { eyes: [[180, 79]], r: 8 },
  statutino46: { eyes: [[185, 126, 9], [230, 126, 9]], r: 9 },
  gorillo47: { eyes: [[220, 77, 6], [238, 77, 5]], r: 6 },
  pipi48: { eyes: [[263, 117, 7], [291, 117, 6]], r: 7 },
  los49: { eyes: [[202, 80, 9], [273, 79, 6], [334, 80, 6]], r: 9 },
};

/** Animações sem olhos vermelhos (no stun, os desenhos já trazem olhos em espiral). */
const NO_EYES = new Set(['death', 'summon', 'stun']);

const HEAD_COLS = 26; // meia-largura da faixa de colunas usada para achar o topo da cabeça
const BAND = 7; // meia-altura da faixa de linhas usada para achar a frente do rosto

const cache = new Map(); // id → {data, w, rows:Map}

function sheetPixels(id, img) {
  let c = cache.get(id);
  if (c) return c;
  try {
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    c = { data: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, frames: new Map(), calib: null };
  } catch {
    c = { data: null, frames: new Map(), calib: null };
  }
  cache.set(id, c);
  return c;
}

const opaque = (c, x, y) => c.data[(y * c.w + x) * 4 + 3] > 60;

/** Topo do desenho nas colunas [x0, x1] da célula. */
function topIn(c, ox, oy, def, x0, x1) {
  const a = Math.max(0, Math.round(x0));
  const b = Math.min(def.cellW - 1, Math.round(x1));
  for (let y = 0; y < def.cellH; y++) for (let x = a; x <= b; x++) if (opaque(c, ox + x, oy + y)) return y;
  return null;
}

/** Ponto mais à frente (direita) do desenho nas linhas [y0, y1] da célula. */
function frontIn(c, ox, oy, def, y0, y1) {
  const a = Math.max(0, Math.round(y0));
  const b = Math.min(def.cellH - 1, Math.round(y1));
  for (let x = def.cellW - 1; x >= 0; x--) for (let y = a; y <= b; y++) if (opaque(c, ox + x, oy + y)) return x;
  return null;
}

function calibrate(id, c, def) {
  if (c.calib) return c.calib;
  const idle = def.anims.idle ?? Object.values(def.anims)[0];
  const oy = idle.row * def.cellH;
  const cfg = EYES[id];
  let eyes;
  let r;
  if (cfg) {
    eyes = cfg.eyes;
    r = cfg.r;
  } else {
    // sem medida: chuta perto do topo, um pouco atrás da frente
    const top = topIn(c, 0, oy, def, 0, def.cellW - 1) ?? def.cellH * 0.2;
    const y = top + (def.cellH - top) * 0.22;
    const front = frontIn(c, 0, oy, def, y - BAND, y + BAND) ?? def.cellW * 0.7;
    eyes = [[front - def.cellW * 0.12, y]];
    r = 4;
  }
  // ancora: x médio dos olhos, topo da cabeça acima deles e frente do rosto na altura deles
  const ex = eyes.reduce((s, e) => s + e[0], 0) / eyes.length;
  const ey = eyes.reduce((s, e) => s + e[1], 0) / eyes.length;
  const top = topIn(c, 0, oy, def, ex - HEAD_COLS, ex + HEAD_COLS) ?? 0;
  const front = frontIn(c, 0, oy, def, ey - BAND, ey + BAND) ?? def.cellW;
  // [x, y, r?] — raio próprio opcional por olho (ex.: um olho perto e outro longe)
  c.calib = { r, ex, rel: eyes.map(([x, y, er]) => [x - front, y - top, er ?? r]), dy: ey - top };
  return c.calib;
}

/** Posição dos olhos (coordenadas da célula) num quadro. */
function eyesAt(id, img, def, anim, frame) {
  const c = sheetPixels(id, img);
  if (!c.data) return null;
  const key = `${anim.row}:${frame}`;
  if (c.frames.has(key)) return c.frames.get(key);
  const pose = Object.keys(poseEyes[id] ?? {}).find((name) => def.anims[name]?.row === anim.row);
  const measured = pose && poseEyes[id][pose][frame];
  if (measured) {
    const { eyes, r } = EYES[id];
    const fixed = { r, pts: measured.map(([x, y], i) => [x, y, eyes[i]?.[2] ?? r]) };
    c.frames.set(key, fixed);
    return fixed;
  }
  const cal = calibrate(id, c, def);
  const ox = frame * def.cellW;
  const oy = anim.row * def.cellH;
  let out = null;
  const top = topIn(c, ox, oy, def, cal.ex - HEAD_COLS * 2, cal.ex + HEAD_COLS * 2);
  if (top != null) {
    const ey = top + cal.dy;
    const front = frontIn(c, ox, oy, def, ey - BAND, ey + BAND);
    if (front != null) out = { r: cal.r, pts: cal.rel.map(([dx, dy, er]) => [front + dx, top + dy, er]) };
  }
  c.frames.set(key, out);
  return out;
}

/**
 * Desenha os olhos vermelhos por cima de um personagem já desenhado com drawCharacter
 * (mesmos parâmetros de posição). `seed` dessincroniza a piscada entre inimigos.
 */
export function drawCorruptEyes(ctx, { id, img, def, anim, animName, t, x, y, scale, flip, clock, seed = 0, alpha = 1 }) {
  if (NO_EYES.has(animName) || alpha < 0.5) return;
  // piscada: some por ~0,12 s a cada ~2,6 s
  const blinkT = (clock + seed * 0.73) % 2.6;
  if (blinkT < 0.12) return;
  const { frame } = frameAt(anim, t);
  const eyes = eyesAt(id, img, def, anim, frame);
  if (!eyes) return;
  const fx = fallbackTransform(anim, t, def.cellH);
  const dir = flip ? -1 : 1;
  const pulse = 0.75 + 0.25 * Math.sin(clock * 6 + seed);
  ctx.save();
  ctx.globalAlpha *= alpha * fx.alpha;
  ctx.translate(Math.round(x + fx.dx * scale * dir), Math.round(y + fx.dy * scale));
  if (fx.rot) ctx.rotate(fx.rot * dir);
  if (flip) ctx.scale(-1, 1);
  for (const [cx, cy, er] of eyes.pts) {
    const r = Math.max(3, Math.round((er ?? eyes.r) * scale));
    const px = Math.round((cx - def.cellW / 2) * scale);
    const py = Math.round((cy - def.cellH) * scale);
    const g = Math.round(r * (1.9 + 0.5 * pulse));
    ctx.fillStyle = `rgba(255, 30, 40, ${0.28 * pulse})`;
    ctx.fillRect(px - g, py - g, g * 2, g * 2);
    ctx.fillStyle = '#ff2433';
    ctx.fillRect(px - r, py - r, r * 2, r * 2);
    const k = Math.max(1, Math.round(r / 2));
    ctx.fillStyle = '#ffd5d5';
    ctx.fillRect(px - k + (flip ? 0 : 1), py - k, k, k);
  }
  ctx.restore();
}

/** Falha de imagem: de vez em quando (≈0,1 s a cada ~3 s) desenha um "fantasma" deslocado. */
export function glitchOffset(clock, seed = 0) {
  const t = (clock + seed * 1.37) % 3.1;
  if (t > 0.1) return 0;
  return (Math.floor(t * 60) % 2 ? 1 : -1) * 7;
}
