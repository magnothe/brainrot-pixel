// Fundos de arena. Usa as camadas em public/assets/bg/<id>/ (sky/back/ground.png) se existirem;
// senão, gera um fundo procedural em baixa resolução (320×180) ampliado sem suavização.
import { loadOptionalImage } from './assets.js';
import { createRng, next, int } from '../core/rng.js';
import { BIOMES } from './biomes.js';

export const LOW_W = 320;
export const LOW_H = 180;
const PX = 4; // 320×4 = 1280

function lowCanvas(w = LOW_W, h = LOW_H) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// ------------------------------------------------------------ Piazza (procedural)

function drawSky(ctx) {
  // fim de tarde em faixas (sem gradiente suave, para manter o pixel)
  const bands = ['#7fb3d0', '#93c0d3', '#a9cbd2', '#c3d3cc', '#dcd7bf', '#efd6a8', '#f6c98e', '#f7b97a'];
  const h = 110 / bands.length;
  bands.forEach((c, i) => rect(ctx, 0, i * h, LOW_W, h + 1, c));
  // sol baixo
  ctx.fillStyle = '#fff1c4';
  for (let y = -9; y <= 9; y++) {
    const w = Math.round(Math.sqrt(81 - y * y));
    rect(ctx, 250 - w, 60 + y, w * 2, 1, y > 4 ? '#ffd98a' : '#fff1c4');
  }
}

const HOUSE_COLORS = ['#e3a35b', '#d9785a', '#e9c47a', '#e8a3a0', '#cf8f55', '#f0d49a', '#c96f4a'];

function drawHouse(ctx, rng, x, w, top, base, color) {
  rect(ctx, x, top, w, base - top, color);
  // sombra lateral
  rect(ctx, x + w - 2, top, 2, base - top, 'rgba(80,30,10,0.18)');
  // telhado
  rect(ctx, x - 2, top - 3, w + 4, 3, '#9c4426');
  rect(ctx, x - 1, top - 4, w + 2, 1, '#b5532d');
  // janelas com persianas verdes
  for (let wy = top + 6; wy < base - 14; wy += 13) {
    for (let wx = x + 4; wx < x + w - 8; wx += 12) {
      if (next(rng) < 0.12) continue;
      rect(ctx, wx, wy, 6, 8, '#3b2a22');
      if (next(rng) < 0.6) {
        rect(ctx, wx - 2, wy, 2, 8, '#3f7f4a');
        rect(ctx, wx + 6, wy, 2, 8, '#3f7f4a');
      } else rect(ctx, wx + 1, wy + 1, 4, 3, '#f3e3c3');
      rect(ctx, wx - 1, wy + 8, 8, 1, '#f3e3c3');
      if (next(rng) < 0.35) {
        // vaso de flor
        rect(ctx, wx, wy + 9, 6, 2, '#b5532d');
        rect(ctx, wx + 1, wy + 7, 1, 2, '#d8402f');
        rect(ctx, wx + 4, wy + 7, 1, 2, '#f2c531');
      }
    }
  }
  // porta
  if (w > 24) {
    const dx = x + Math.floor(w / 2) - 4;
    rect(ctx, dx, base - 12, 8, 12, '#5e3a1c');
    rect(ctx, dx, base - 13, 8, 1, '#3b2a22');
  }
}

function drawPizzeria(ctx, x, top, base) {
  const w = 74;
  rect(ctx, x, top, w, base - top, '#f0d49a');
  rect(ctx, x + w - 2, top, 2, base - top, 'rgba(80,30,10,0.18)');
  rect(ctx, x - 2, top - 3, w + 4, 3, '#9c4426');
  // placa
  rect(ctx, x + 8, top + 5, w - 16, 11, '#2f6626');
  rect(ctx, x + 9, top + 6, w - 18, 9, '#4e9a3f');
  ctx.fillStyle = '#fff';
  ctx.font = '700 8px "Pixelify Sans", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIZZERIA', x + w / 2, top + 11);
  // janelas do andar de cima
  for (let wx = x + 8; wx < x + w - 8; wx += 16) {
    rect(ctx, wx, top + 20, 8, 9, '#3b2a22');
    rect(ctx, wx + 1, top + 21, 6, 3, '#f7b97a');
  }
  // toldo listrado vermelho e branco
  const ay = base - 26;
  for (let i = 0; i < w + 4; i += 4) rect(ctx, x - 2 + i, ay, 4, 7, (i / 4) % 2 ? '#f7f2e6' : '#c8372d');
  for (let i = 0; i < w + 4; i += 4) rect(ctx, x - 2 + i + 1, ay + 7, 2, 2, (i / 4) % 2 ? '#f7f2e6' : '#c8372d');
  // vitrine com forno aceso
  rect(ctx, x + 6, base - 16, 26, 16, '#3b2a22');
  rect(ctx, x + 8, base - 14, 22, 12, '#5a3a28');
  rect(ctx, x + 13, base - 10, 12, 7, '#f08a2c');
  rect(ctx, x + 15, base - 8, 8, 4, '#ffd36a');
  rect(ctx, x + 44, base - 18, 12, 18, '#5e3a1c');
  rect(ctx, x + 45, base - 17, 10, 8, '#7a4a24');
  // mesinhas na calçada
  for (const tx of [x - 14, x + 62]) {
    rect(ctx, tx, base - 5, 10, 2, '#f7f2e6');
    rect(ctx, tx + 4, base - 3, 2, 3, '#3b2a22');
    rect(ctx, tx + 2, base - 11, 6, 6, '#c8372d');
    rect(ctx, tx + 4, base - 13, 2, 2, '#3b2a22');
  }
}

function drawClothesline(ctx, rng, x1, x2, y) {
  // fio com barriga
  for (let x = x1; x <= x2; x++) {
    const k = (x - x1) / (x2 - x1);
    const sag = Math.round(Math.sin(k * Math.PI) * 4);
    rect(ctx, x, y + sag, 1, 1, '#4a3428');
  }
  const colors = ['#f7f2e6', '#3f8fb5', '#d8402f', '#f2c531', '#4e9a3f', '#e8a3a0'];
  for (let x = x1 + 4; x < x2 - 6; x += int(rng, 7, 12)) {
    const k = (x - x1) / (x2 - x1);
    const sag = Math.round(Math.sin(k * Math.PI) * 4);
    const c = colors[int(rng, 0, colors.length - 1)];
    const kind = int(rng, 0, 2);
    if (kind === 0) {
      // camiseta
      rect(ctx, x, y + sag + 1, 7, 2, c);
      rect(ctx, x + 1, y + sag + 3, 5, 5, c);
    } else if (kind === 1) {
      // calça
      rect(ctx, x, y + sag + 1, 5, 2, c);
      rect(ctx, x, y + sag + 3, 2, 6, c);
      rect(ctx, x + 3, y + sag + 3, 2, 6, c);
    } else {
      // pano
      rect(ctx, x, y + sag + 1, 6, 6, c);
      rect(ctx, x, y + sag + 6, 6, 1, 'rgba(0,0,0,0.15)');
    }
    rect(ctx, x + 1, y + sag, 1, 1, '#8a6a4a');
  }
}

function drawFountain(ctx, cx, base) {
  // bacia
  rect(ctx, cx - 30, base - 8, 60, 8, '#b9b2a6');
  rect(ctx, cx - 30, base - 9, 60, 1, '#e2ddd2');
  rect(ctx, cx - 28, base - 7, 56, 3, '#4f9fc2');
  rect(ctx, cx - 30, base - 1, 60, 1, '#77706a');
  // coluna e prato
  rect(ctx, cx - 3, base - 26, 6, 18, '#b9b2a6');
  rect(ctx, cx - 1, base - 26, 1, 18, '#e2ddd2');
  rect(ctx, cx - 12, base - 28, 24, 3, '#b9b2a6');
  rect(ctx, cx - 12, base - 29, 24, 1, '#e2ddd2');
  // jato d'água (será animado por cima)
  rect(ctx, cx - 1, base - 38, 2, 10, '#9fd6ec');
}

function drawCobbles(ctx, rng, top) {
  rect(ctx, 0, top, LOW_W, LOW_H - top, '#c9a77a');
  // fileiras de pedras ficando maiores perto da câmera
  let y = top;
  let row = 0;
  while (y < LOW_H) {
    const h = 2 + Math.floor((y - top) / 18);
    const w = h * 2 + 2;
    const off = (row % 2) * Math.floor(w / 2);
    for (let x = -off; x < LOW_W; x += w) {
      const shade = next(rng);
      const c = shade < 0.33 ? '#c29c6c' : shade < 0.66 ? '#cfae82' : '#d8ba90';
      rect(ctx, x + 1, y + 1, w - 1, h - 1, c);
      rect(ctx, x + 1, y + h - 1, w - 1, 1, 'rgba(90,55,30,0.25)');
    }
    rect(ctx, 0, y, LOW_W, 1, 'rgba(110,70,40,0.35)');
    y += h;
    row++;
  }
  // luz de fim de tarde
  rect(ctx, 0, top, LOW_W, 3, 'rgba(255,220,160,0.25)');
}

function buildSky() {
  const { c, ctx } = lowCanvas();
  drawSky(ctx);
  return c;
}

function buildPiazza(seed = 7) {
  const rng = createRng(seed);
  const { c, ctx } = lowCanvas();
  const base = 96;
  // casas ao fundo (duas camadas)
  let x = -6;
  while (x < LOW_W) {
    const w = int(rng, 30, 46);
    const top = int(rng, 22, 44);
    if (x > 168 && x < 230) {
      x = 236;
      continue;
    }
    drawHouse(ctx, rng, x, w, top, base, HOUSE_COLORS[int(rng, 0, HOUSE_COLORS.length - 1)]);
    x += w + int(rng, 0, 3);
  }
  drawPizzeria(ctx, 160, 34, base);
  drawClothesline(ctx, rng, 12, 98, 40);
  drawClothesline(ctx, rng, 236, 314, 52);
  // calçada
  rect(ctx, 0, base, LOW_W, 3, '#a68660');
  drawCobbles(ctx, rng, base + 3);
  drawFountain(ctx, 104, base + 12);
  // vinheta leve nas bordas
  rect(ctx, 0, 0, 3, LOW_H, 'rgba(40,15,5,0.2)');
  rect(ctx, LOW_W - 3, 0, 3, LOW_H, 'rgba(40,15,5,0.2)');
  return c;
}

function buildClouds(seed = 3) {
  const rng = createRng(seed);
  const { c, ctx } = lowCanvas(LOW_W * 2, 40);
  for (let i = 0; i < 7; i++) {
    const cx = int(rng, 0, LOW_W * 2 - 40);
    const cy = int(rng, 4, 26);
    const w = int(rng, 18, 36);
    rect(ctx, cx, cy, w, 4, '#fff6e6');
    rect(ctx, cx + 4, cy - 3, w - 10, 3, '#fff6e6');
    rect(ctx, cx + 8, cy - 5, Math.max(4, w - 20), 2, '#fff6e6');
    rect(ctx, cx + 2, cy + 4, w - 4, 1, '#f1d6c0');
  }
  return c;
}

// ------------------------------------------------------------ API

/**
 * Cria um fundo para a arena. id = 'piazza_arena' (Infinito).
 * @returns {Promise<{draw(ctx:CanvasRenderingContext2D, t:number, opts?:{parallax?:boolean}):void}>}
 */
export async function createBackground(id = 'piazza_arena') {
  const [sky, back, ground] = await Promise.all(
    ['sky', 'back', 'ground'].map((layer) => loadOptionalImage(`bg/${id}/${layer}.png`)),
  );
  const hasArt = sky || back || ground;
  if (!hasArt && BIOMES[id]) return biomeBackground(BIOMES[id]());
  const proc = hasArt ? null : buildPiazza();
  const procSky = hasArt ? null : buildSky();
  const clouds = buildClouds();

  return {
    draw(ctx, t, { parallax = true } = {}) {
      ctx.imageSmoothingEnabled = false;
      if (hasArt) {
        for (const img of [sky, back, ground]) if (img) ctx.drawImage(img, 0, 0, 1280, 720);
        return;
      }
      ctx.drawImage(procSky, 0, 0, LOW_W * PX, LOW_H * PX);
      // nuvens com parallax leve (só elas se movem), atrás dos prédios
      const off = parallax ? Math.floor((t * 3) % (LOW_W * 2)) : 0;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(clouds, -off * PX, 0, LOW_W * 2 * PX, 40 * PX);
      ctx.drawImage(clouds, (LOW_W * 2 - off) * PX, 0, LOW_W * 2 * PX, 40 * PX);
      ctx.globalAlpha = 1;
      ctx.drawImage(proc, 0, 0, LOW_W * PX, LOW_H * PX);
      // água da fonte
      const f = Math.floor(t * 8) % 3;
      ctx.fillStyle = '#c9ecf8';
      ctx.fillRect((104 - 1) * PX, (108 - 38 - f) * PX, 2 * PX, PX);
      ctx.fillRect((104 - 4 - f) * PX, (108 - 30 + f) * PX, PX, PX);
      ctx.fillRect((104 + 3 + f) * PX, (108 - 30 + f) * PX, PX, PX);
    },
  };
}

/** Fundo de bioma da História (ver biomes.js). */
function biomeBackground(b) {
  return {
    draw(ctx, t, { parallax = true } = {}) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b.sky, 0, 0, LOW_W * PX, LOW_H * PX);
      if (b.clouds) {
        const cw = b.clouds.canvas.width;
        const ch = b.clouds.canvas.height;
        const off = parallax ? Math.floor((t * b.clouds.speed) % cw) : 0;
        ctx.globalAlpha = b.clouds.alpha;
        ctx.drawImage(b.clouds.canvas, -off * PX, 0, cw * PX, ch * PX);
        ctx.drawImage(b.clouds.canvas, (cw - off) * PX, 0, cw * PX, ch * PX);
        ctx.globalAlpha = 1;
      }
      ctx.drawImage(b.scene, 0, 0, LOW_W * PX, LOW_H * PX);
      if (parallax) b.anim(ctx, t, PX);
    },
  };
}
