// Fundos procedurais dos 5 biomas da História (320×180 ampliados ×4), no mesmo estilo da Piazza.
// Cada bioma devolve: sky (fixo), clouds (faixa que desliza, opcional), scene (cenário + chão) e
// anim(ctx, t, px) para os detalhes animados. O chão fica de y≈96 para baixo (onde a luta acontece).
import { createRng, int, next } from '../core/rng.js';

export const LOW_W = 320;
export const LOW_H = 180;
const HORIZON = 96;

export function lowCanvas(w = LOW_W, h = LOW_H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function bands(ctx, colors, y0, y1) {
  const h = (y1 - y0) / colors.length;
  colors.forEach((c, i) => rect(ctx, 0, y0 + i * h, LOW_W, h + 1, c));
}

function disc(ctx, cx, cy, r, color) {
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y));
    ctx.fillRect(cx - w, cy + y, w * 2, 1);
  }
}

/** Chão com pontinhos e faixas de profundidade. */
function ground(ctx, rng, top, base, shades, dots) {
  rect(ctx, 0, top, LOW_W, LOW_H - top, base);
  let y = top;
  let i = 0;
  while (y < LOW_H) {
    const h = 3 + Math.floor((y - top) / 14);
    rect(ctx, 0, y, LOW_W, 1, shades[i % shades.length]);
    y += h;
    i++;
  }
  for (let k = 0; k < 260; k++) {
    const x = int(rng, 0, LOW_W - 1);
    const yy = int(rng, top + 2, LOW_H - 1);
    rect(ctx, x, yy, 1 + (yy > 140 ? 1 : 0), 1, dots[int(rng, 0, dots.length - 1)]);
  }
}

function pixelClouds(seed, color, shade, n = 7) {
  const rng = createRng(seed);
  const { c, ctx } = lowCanvas(LOW_W * 2, 50);
  for (let i = 0; i < n; i++) {
    const cx = int(rng, 0, LOW_W * 2 - 40);
    const cy = int(rng, 6, 34);
    const w = int(rng, 18, 38);
    rect(ctx, cx, cy, w, 4, color);
    rect(ctx, cx + 4, cy - 3, w - 10, 3, color);
    rect(ctx, cx + 8, cy - 5, Math.max(4, w - 20), 2, color);
    rect(ctx, cx + 2, cy + 4, w - 4, 1, shade);
  }
  return c;
}

// ------------------------------------------------------------ 1. Praia Tralala

function umbrella(ctx, x, base, c1, c2) {
  rect(ctx, x, base - 18, 1, 18, '#6b4a2c');
  const w = 22;
  for (let i = 0; i < 6; i++) {
    const row = Math.round((i * w) / 12);
    for (let s = 0; s < 6; s++) {
      rect(ctx, x - w / 2 + row / 2 + s * ((w - row) / 6), base - 24 + i, (w - row) / 6 + 1, 1, s % 2 ? c1 : c2);
    }
  }
  rect(ctx, x - 1, base - 25, 3, 1, '#6b4a2c');
}

function palm(ctx, x, base, h) {
  for (let i = 0; i < h; i++) rect(ctx, x + Math.round(Math.sin(i / 9) * 3), base - i, 3, 1, i % 4 ? '#9a6a3c' : '#7a5230');
  const tx = x + Math.round(Math.sin(h / 9) * 3) + 1;
  const ty = base - h;
  const leaves = [[-14, 4], [-10, -2], [0, -6], [10, -2], [14, 5], [6, 7], [-6, 7]];
  for (const [dx, dy] of leaves) {
    const steps = 10;
    for (let k = 0; k <= steps; k++) {
      const px = tx + (dx * k) / steps;
      const py = ty + (dy * k) / steps + (k * k) / 18;
      rect(ctx, px, py, 2, 2, k % 3 ? '#3f8a3a' : '#2f6626');
    }
  }
  rect(ctx, tx - 2, ty, 3, 3, '#6b4a2c');
  rect(ctx, tx + 1, ty + 1, 3, 3, '#7a5230');
}

function buildBeach() {
  const rng = createRng(11);
  const sky = lowCanvas();
  bands(sky.ctx, ['#4fa6d8', '#5db1dc', '#6dbbe0', '#80c6e3', '#97d1e6', '#b0dce8'], 0, 74);
  disc(sky.ctx, 62, 26, 11, '#fff5c4');
  disc(sky.ctx, 62, 26, 8, '#fffbe6');

  const { c, ctx } = lowCanvas();
  // ilha ao longe
  for (let i = 0; i < 40; i++) rect(ctx, 220 + i, 70 - Math.round(Math.sin((i / 40) * Math.PI) * 7), 1, 8, '#5f8fa0');
  // mar
  bands(ctx, ['#2f7fb2', '#2b77a8', '#28709f', '#2a7aa6', '#3388b5'], 72, HORIZON - 4);
  // areia molhada + areia
  rect(ctx, 0, HORIZON - 4, LOW_W, 4, '#d8c08a');
  ground(ctx, rng, HORIZON, '#f0d9a0', ['#ead193', '#f3dfaa'], ['#e2c584', '#f7e7bd', '#d9b979', '#ffffff']);
  // conchas e estrelas-do-mar
  for (let k = 0; k < 10; k++) {
    const x = int(rng, 4, LOW_W - 8);
    const y = int(rng, HORIZON + 8, LOW_H - 6);
    if (k % 3 === 0) {
      rect(ctx, x, y + 1, 5, 1, '#e8735a');
      rect(ctx, x + 2, y - 1, 1, 5, '#e8735a');
    } else rect(ctx, x, y, 3, 2, '#fbe9d8');
  }
  // guarda-sóis listrados e toalhas
  const ucolors = [['#d8402f', '#f7f2e6'], ['#4e9a3f', '#f7f2e6'], ['#3f8fb5', '#f2c531'], ['#d8402f', '#f2c531']];
  [30, 92, 200, 262].forEach((x, i) => {
    rect(ctx, x - 8, HORIZON + 5, 16, 5, i % 2 ? '#3f8fb5' : '#e8a3a0');
    rect(ctx, x - 8, HORIZON + 7, 16, 1, '#f7f2e6');
    umbrella(ctx, x, HORIZON + 6, ...ucolors[i]);
  });
  // torre do salva-vidas
  const lx = 150;
  rect(ctx, lx - 8, HORIZON - 24, 16, 9, '#d8402f');
  rect(ctx, lx - 8, HORIZON - 21, 16, 2, '#f7f2e6');
  rect(ctx, lx - 10, HORIZON - 26, 20, 2, '#f2c531');
  for (const dx of [-7, 6]) rect(ctx, lx + dx, HORIZON - 15, 1, 17, '#7a5230');
  rect(ctx, lx - 7, HORIZON - 6, 14, 1, '#7a5230');
  palm(ctx, 8, HORIZON + 4, 52);
  palm(ctx, 300, HORIZON + 2, 46);

  return {
    sky: sky.c,
    clouds: { canvas: pixelClouds(5, '#ffffff', '#dbeef5', 6), speed: 4, alpha: 0.9 },
    scene: c,
    anim(g, t, px) {
      // espuma das ondas indo e voltando
      const k = Math.sin(t * 1.6);
      g.fillStyle = '#e9f6fb';
      for (let x = 0; x < LOW_W; x += 9) {
        const y = HORIZON - 5 + Math.round(k);
        g.fillRect((x + Math.round(k * 3)) * px, y * px, 5 * px, px);
      }
      g.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 6; i++) {
        const x = (i * 57 + Math.floor(t * 10)) % LOW_W;
        g.fillRect(x * px, (76 + ((i * 3) % 14)) * px, 4 * px, px);
      }
    },
  };
}

// ------------------------------------------------------------ 2. Floresta Sahur

function faceTree(ctx, x, base, w, h, trunk, dark, face) {
  rect(ctx, x, base - h, w, h, trunk);
  rect(ctx, x + w - 2, base - h, 2, h, dark);
  for (let y = base - h + 4; y < base; y += 7) rect(ctx, x + 2 + ((y / 7) % 3), y, 1, 4, dark);
  // copa
  const cx = x + w / 2;
  disc(ctx, cx, base - h - 6, Math.round(w * 1.1), '#1f4a2e');
  disc(ctx, cx - w * 0.6, base - h + 2, Math.round(w * 0.8), '#1a3f27');
  disc(ctx, cx + w * 0.7, base - h + 1, Math.round(w * 0.8), '#173a24');
  if (face) {
    const fy = base - Math.round(h * 0.55);
    rect(ctx, cx - 5, fy, 3, 3, '#f3e3c3');
    rect(ctx, cx + 2, fy, 3, 3, '#f3e3c3');
    rect(ctx, cx - 4, fy + 1, 1, 1, '#1a0e08');
    rect(ctx, cx + 3, fy + 1, 1, 1, '#1a0e08');
    rect(ctx, cx - 3, fy + 6, 6, 1, '#1a0e08');
    rect(ctx, cx - 4, fy + 5, 1, 1, '#1a0e08');
    rect(ctx, cx + 3, fy + 5, 1, 1, '#1a0e08');
  }
}

function buildForest() {
  const rng = createRng(21);
  const sky = lowCanvas();
  bands(sky.ctx, ['#1b1840', '#211d4c', '#282357', '#302a60', '#3a3168', '#45396d'], 0, HORIZON);
  for (let i = 0; i < 60; i++) rect(sky.ctx, int(rng, 0, LOW_W), int(rng, 0, 70), 1, 1, next(rng) < 0.3 ? '#fff6c8' : '#b9b4e0');
  // lua
  disc(sky.ctx, 246, 30, 15, '#f4eccb');
  disc(sky.ctx, 240, 26, 3, '#ddd3ad');
  disc(sky.ctx, 252, 36, 2, '#ddd3ad');
  disc(sky.ctx, 250, 22, 2, '#e6dcb9');

  const { c, ctx } = lowCanvas();
  // fileira de árvores ao fundo (silhuetas)
  for (let x = -10; x < LOW_W + 10; x += int(rng, 14, 22)) disc(ctx, x, HORIZON - int(rng, 18, 30), int(rng, 12, 18), '#14302a');
  rect(ctx, 0, HORIZON - 16, LOW_W, 16, '#14302a');
  // árvores com rosto
  faceTree(ctx, 18, HORIZON + 6, 12, 62, '#6b4426', '#4a2e18', true);
  faceTree(ctx, 96, HORIZON + 2, 9, 48, '#5e3b20', '#432914', false);
  faceTree(ctx, 214, HORIZON + 3, 10, 54, '#6b4426', '#4a2e18', true);
  faceTree(ctx, 292, HORIZON + 6, 13, 66, '#5e3b20', '#432914', true);
  // chão de grama escura
  ground(ctx, rng, HORIZON, '#2e5a2a', ['#2a5326', '#33632e'], ['#3f7a35', '#24481f', '#4f8a3a', '#2a5326']);
  // toras deitadas
  for (const [x, y, w] of [[60, HORIZON + 10, 30], [180, HORIZON + 6, 24], [250, HORIZON + 58, 34]]) {
    rect(ctx, x, y, w, 7, '#7a4a24');
    rect(ctx, x, y, w, 1, '#a0683a');
    rect(ctx, x, y + 6, w, 1, '#4a2e18');
    disc(ctx, x + w, y + 3, 3, '#c99a5e');
    rect(ctx, x + w - 1, y + 3, 2, 1, '#8a5a30');
  }
  // cogumelos
  for (let k = 0; k < 6; k++) {
    const x = int(rng, 10, LOW_W - 10);
    const y = int(rng, HORIZON + 10, LOW_H - 10);
    rect(ctx, x + 1, y, 2, 3, '#f3e3c3');
    rect(ctx, x - 1, y - 2, 6, 2, '#d8402f');
    rect(ctx, x + 1, y - 2, 1, 1, '#ffffff');
  }

  return {
    sky: sky.c,
    clouds: { canvas: pixelClouds(9, 'rgba(120,110,170,0.55)', 'rgba(60,50,110,0.5)', 5), speed: 2, alpha: 0.8 },
    scene: c,
    anim(g, t, px) {
      // vaga-lumes
      for (let i = 0; i < 14; i++) {
        const x = (i * 37 + Math.sin(t * 0.7 + i) * 12 + 400) % LOW_W;
        const y = 70 + ((i * 23) % 60) + Math.sin(t * 1.3 + i * 2) * 5;
        const on = (Math.sin(t * 2 + i * 1.7) + 1) / 2;
        if (on < 0.35) continue;
        g.fillStyle = `rgba(230, 255, 120, ${on})`;
        g.fillRect(Math.round(x) * px, Math.round(y) * px, px, px);
      }
      // estrelas piscando
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) if (Math.sin(t * 3 + i * 9) > 0.7) g.fillRect(((i * 61 + 13) % LOW_W) * px, ((i * 17 + 5) % 60) * px, px, px);
    },
  };
}

// ------------------------------------------------------------ 3. Piazza Cappuccino

function cafe(ctx, rng, x, w, top, base, wall, awn) {
  rect(ctx, x, top, w, base - top, wall);
  rect(ctx, x + w - 2, top, 2, base - top, 'rgba(60,30,10,0.18)');
  rect(ctx, x - 2, top - 3, w + 4, 3, '#7a4a2c');
  for (let wy = top + 5; wy < base - 24; wy += 12)
    for (let wx = x + 4; wx < x + w - 6; wx += 10) {
      rect(ctx, wx, wy, 5, 7, '#3b2a22');
      rect(ctx, wx + 1, wy + 1, 3, 2, '#f3e3c3');
    }
  // toldo listrado
  const ay = base - 22;
  for (let s = 0; s < w + 4; s += 4) rect(ctx, x - 2 + s, ay, 2, 6, awn);
  for (let s = 2; s < w + 4; s += 4) rect(ctx, x - 2 + s, ay, 2, 6, '#f3e3c3');
  for (let s = 0; s < w + 4; s += 4) rect(ctx, x - 2 + s, ay + 6, 2, 1, awn);
  // vitrine e porta
  rect(ctx, x + 3, base - 14, w - 6, 14, '#4a2e1c');
  rect(ctx, x + 4, base - 13, w - 8, 6, '#f2d28a');
  rect(ctx, x + Math.floor(w / 2) - 3, base - 12, 6, 12, '#2e1c10');
}

function bigCup(ctx, x, y) {
  rect(ctx, x, y, 16, 12, '#f7f2e6');
  rect(ctx, x + 1, y + 1, 14, 2, '#6b3e1e');
  rect(ctx, x + 16, y + 3, 3, 6, '#f7f2e6');
  rect(ctx, x + 17, y + 4, 1, 4, '#c9a77a');
  rect(ctx, x - 2, y + 12, 20, 2, '#e2ddd2');
  rect(ctx, x + 14, y, 2, 12, '#ddd3c0');
}

function buildPiazzaCappuccino() {
  const rng = createRng(31);
  const sky = lowCanvas();
  bands(sky.ctx, ['#f1d8b0', '#f3dfbd', '#f2e4c9', '#e9e6d2', '#d9e3d8', '#c9dcd9'], 0, HORIZON);
  disc(sky.ctx, 40, 22, 9, '#fff6dc');

  const { c, ctx } = lowCanvas();
  const walls = ['#e6c9a0', '#d9a77a', '#c98f68', '#efd9b4', '#b97f5c', '#e3b98e'];
  const awns = ['#6b3e1e', '#3f7f4a', '#a0522d', '#6b3e1e', '#8b2f2a'];
  let x = -4;
  let i = 0;
  while (x < LOW_W) {
    const w = int(rng, 36, 50);
    cafe(ctx, rng, x, w, int(rng, 24, 40), HORIZON, walls[i % walls.length], awns[i % awns.length]);
    x += w + int(rng, 1, 4);
    i++;
  }
  // placa CAFFÈ com xícara gigante
  rect(ctx, 136, 12, 48, 14, '#6b3e1e');
  rect(ctx, 137, 13, 46, 12, '#8a5530');
  ctx.fillStyle = '#f3e3c3';
  const letters = { C: ['111', '100', '100', '100', '111'], A: ['010', '101', '111', '101', '101'], F: ['111', '100', '110', '100', '100'], E: ['111', '100', '110', '100', '111'] };
  [...'CAFFE'].forEach((ch, k) =>
    letters[ch].forEach((row, ry) => [...row].forEach((b, rx) => b === '1' && ctx.fillRect(142 + k * 7 + rx, 16 + ry, 1, 1))),
  );
  rect(ctx, 175, 14, 1, 1, '#f3e3c3');
  bigCup(ctx, 152, 28);
  // chão de pedras cinza
  ground(ctx, rng, HORIZON, '#b9b0a2', ['#a79e90', '#c5bdb0'], ['#d4ccbf', '#988f82', '#c0b7a9']);
  rect(ctx, 0, HORIZON, LOW_W, 3, '#8f8678');
  // mesinhas com xícaras
  for (const tx of [24, 70, 236, 288]) {
    rect(ctx, tx, HORIZON + 6, 14, 2, '#f7f2e6');
    rect(ctx, tx + 6, HORIZON + 8, 2, 6, '#3b2a22');
    rect(ctx, tx + 3, HORIZON + 4, 3, 2, '#ffffff');
    rect(ctx, tx + 9, HORIZON + 4, 3, 2, '#ffffff');
  }
  // fonte
  const fx = 160;
  const fb = HORIZON + 14;
  rect(ctx, fx - 28, fb - 8, 56, 8, '#b9b2a6');
  rect(ctx, fx - 26, fb - 7, 52, 3, '#7a4a24');
  rect(ctx, fx - 3, fb - 24, 6, 16, '#b9b2a6');
  rect(ctx, fx - 11, fb - 26, 22, 3, '#b9b2a6');

  return {
    sky: sky.c,
    clouds: { canvas: pixelClouds(13, '#fffaf0', '#efe2cc', 5), speed: 2.5, alpha: 0.8 },
    scene: c,
    anim(g, t, px) {
      // vapor do café (xícara gigante e mesinhas) e "café" da fonte
      g.fillStyle = 'rgba(255,255,255,0.7)';
      for (let k = 0; k < 3; k++) {
        const y = 26 - ((t * 6 + k * 4) % 12);
        g.fillRect(Math.round(156 + k * 4 + Math.sin(t * 2 + k) * 1.5) * px, Math.round(y) * px, px, 2 * px);
      }
      for (const tx of [24, 70, 236, 288]) {
        const y = HORIZON + 3 - ((t * 5 + tx) % 6);
        g.fillRect((tx + 4 + Math.round(Math.sin(t * 3 + tx))) * px, Math.round(y) * px, px, px);
      }
      const f = Math.floor(t * 8) % 3;
      g.fillStyle = '#a0683a';
      g.fillRect(159 * px, (HORIZON - 22 - f) * px, 2 * px, px);
    },
  };
}

// ------------------------------------------------------------ 4. Deserto Cacto

function cactus(ctx, x, base, h, face) {
  const c1 = '#3f8a3a';
  const c2 = '#2f6626';
  rect(ctx, x, base - h, 7, h, c1);
  rect(ctx, x + 5, base - h, 2, h, c2);
  rect(ctx, x + 1, base - h - 1, 5, 1, c1);
  // braços
  rect(ctx, x - 6, base - Math.round(h * 0.6), 6, 3, c1);
  rect(ctx, x - 6, base - Math.round(h * 0.6) - 9, 3, 10, c1);
  rect(ctx, x + 7, base - Math.round(h * 0.45), 6, 3, c1);
  rect(ctx, x + 10, base - Math.round(h * 0.45) - 8, 3, 9, c2);
  for (let y = base - h + 3; y < base; y += 5) rect(ctx, x + 2, y, 1, 1, '#d9f0a0');
  if (face) {
    const fy = base - Math.round(h * 0.75);
    rect(ctx, x + 1, fy, 1, 2, '#1a0e08');
    rect(ctx, x + 4, fy, 1, 2, '#1a0e08');
    rect(ctx, x + 1, fy + 4, 4, 1, '#1a0e08');
  }
  rect(ctx, x + 2, base - h - 3, 3, 2, '#e8735a');
}

function buildDesert() {
  const rng = createRng(41);
  const sky = lowCanvas();
  bands(sky.ctx, ['#f6b04a', '#f7bd5c', '#f8c96e', '#f9d482', '#f9de98', '#f8e4ad'], 0, HORIZON);
  disc(sky.ctx, 230, 34, 20, '#fff0b0');
  disc(sky.ctx, 230, 34, 15, '#fffbe2');

  const { c, ctx } = lowCanvas();
  // dunas ao longe (duas camadas)
  for (let x = 0; x < LOW_W; x++) {
    const h1 = 14 + Math.round(Math.sin(x / 31) * 6 + Math.sin(x / 13) * 2);
    rect(ctx, x, HORIZON - h1, 1, h1, '#e3a45c');
    const h2 = 7 + Math.round(Math.sin(x / 21 + 2) * 5);
    rect(ctx, x, HORIZON - h2, 1, h2, '#d48f48');
  }
  // mesa rochosa
  rect(ctx, 40, HORIZON - 34, 46, 22, '#b86a3a');
  rect(ctx, 36, HORIZON - 36, 54, 3, '#c97c48');
  rect(ctx, 40, HORIZON - 20, 46, 2, '#9a5530');
  ground(ctx, rng, HORIZON, '#e9b26a', ['#e0a65e', '#efbd78'], ['#d29653', '#f5cc8e', '#c98a4a']);
  // ondulações da areia
  for (let k = 0; k < 18; k++) {
    const x = int(rng, 0, LOW_W - 20);
    const y = int(rng, HORIZON + 6, LOW_H - 4);
    for (let i = 0; i < 16; i++) rect(ctx, x + i, y + Math.round(Math.sin(i / 2.5)), 1, 1, '#d29653');
  }
  cactus(ctx, 14, HORIZON + 8, 40, true);
  cactus(ctx, 120, HORIZON + 2, 26, false);
  cactus(ctx, 206, HORIZON + 4, 30, true);
  cactus(ctx, 296, HORIZON + 10, 46, false);
  // caveira de boi
  rect(ctx, 264, HORIZON + 56, 8, 5, '#f7f2e6');
  rect(ctx, 261, HORIZON + 55, 3, 1, '#f7f2e6');
  rect(ctx, 272, HORIZON + 55, 3, 1, '#f7f2e6');
  rect(ctx, 266, HORIZON + 57, 1, 1, '#3b2a22');
  rect(ctx, 269, HORIZON + 57, 1, 1, '#3b2a22');

  return {
    sky: sky.c,
    clouds: null,
    scene: c,
    anim(g, t, px) {
      // tremor de calor sobre as dunas
      g.fillStyle = 'rgba(255, 240, 200, 0.35)';
      for (let i = 0; i < 8; i++) {
        const y = HORIZON - 12 + ((i * 3) % 12);
        const x = ((i * 47 + Math.floor(t * 14)) % (LOW_W + 20)) - 20;
        g.fillRect(x * px, y * px, 14 * px, px);
      }
      // raios do sol pulsando
      const r = 24 + Math.round((Math.sin(t * 2) + 1) * 2);
      g.fillStyle = 'rgba(255, 250, 210, 0.5)';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + t * 0.2;
        g.fillRect(Math.round(230 + Math.cos(a) * r) * px, Math.round(34 + Math.sin(a) * r) * px, 2 * px, 2 * px);
      }
    },
  };
}

// ------------------------------------------------------------ 5. Céu Bombardiro

function island(ctx, x, y, w) {
  rect(ctx, x, y, w, 4, '#5aa846');
  rect(ctx, x, y, w, 1, '#8fd16a');
  for (let i = 0; i < w; i++) {
    const d = Math.round(Math.sin((i / w) * Math.PI) * (w / 3));
    rect(ctx, x + i, y + 4, 1, d, i % 3 ? '#8a5a34' : '#6b4426');
  }
  // arvorezinha
  rect(ctx, x + Math.round(w * 0.65), y - 6, 1, 6, '#6b4426');
  disc(ctx, x + Math.round(w * 0.65), y - 8, 4, '#3f8a3a');
}

function plane(ctx, x, y, flip) {
  const d = flip ? -1 : 1;
  rect(ctx, x, y, 12 * d, 3, '#c9ccd2');
  rect(ctx, x + (flip ? -9 : 3), y - 3, 3, 9, '#9aa0aa');
  rect(ctx, x + (flip ? -1 : 0), y - 2, 2 * d, 2, '#9aa0aa');
  rect(ctx, x + 11 * d, y + 1, 1 * d, 1, '#3b2a22');
}

function buildSky() {
  const rng = createRng(51);
  const sky = lowCanvas();
  bands(sky.ctx, ['#2f7fc4', '#3a8bcc', '#4898d4', '#58a5db', '#6cb3e1', '#84c1e7', '#a0cfec', '#bddced'], 0, 140);
  // nuvens "quadradas" (pixels soltos do Il Lag)
  for (let i = 0; i < 26; i++) {
    const s = int(rng, 2, 5);
    rect(sky.ctx, int(rng, 0, LOW_W), int(rng, 4, 80), s, s, next(rng) < 0.5 ? 'rgba(255,255,255,0.6)' : 'rgba(180,120,230,0.45)');
  }

  const { c, ctx } = lowCanvas();
  island(ctx, 20, 40, 44);
  island(ctx, 128, 22, 30);
  island(ctx, 236, 52, 52);
  // mar de nuvens onde a luta acontece
  rect(ctx, 0, HORIZON + 2, LOW_W, LOW_H - HORIZON, '#f4f6fb');
  for (let x = -6; x < LOW_W + 6; x += int(rng, 10, 16)) disc(ctx, x, HORIZON + 4, int(rng, 6, 11), '#ffffff');
  let y = HORIZON + 14;
  while (y < LOW_H) {
    for (let x = int(rng, -10, 0); x < LOW_W; x += int(rng, 18, 30)) {
      const w = int(rng, 12, 24);
      rect(ctx, x, y, w, 2, '#dfe5f1');
      rect(ctx, x + 2, y - 1, w - 4, 1, '#ffffff');
    }
    y += 8 + Math.floor((y - HORIZON) / 10);
  }

  const o = lowCanvas(30, 14);
  return {
    sky: sky.c,
    clouds: { canvas: pixelClouds(17, '#ffffff', '#d8e6f2', 9), speed: 7, alpha: 0.95 },
    scene: c,
    anim(g, t, px) {
      // aviõezinhos atravessando
      for (const [speed, yy, phase, flip] of [[22, 30, 0, false], [16, 60, 140, true]]) {
        o.ctx.clearRect(0, 0, 30, 14);
        plane(o.ctx, flip ? 20 : 6, 6, flip);
        let x = (t * speed + phase) % (LOW_W + 60);
        if (flip) x = LOW_W - x + 30;
        else x -= 30;
        g.drawImage(o.c, Math.round(x) * px, (yy + Math.round(Math.sin(t + phase) * 2)) * px, 30 * px, 14 * px);
      }
    },
  };
}

export const BIOMES = {
  beach_tralala: buildBeach,
  forest_sahur: buildForest,
  piazza_cappuccino: buildPiazzaCappuccino,
  desert_cacto: buildDesert,
  sky_bombardiro: buildSky,
};
