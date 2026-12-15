// Desenha o estado da batalha (core/battle.js) num canvas 1280×720. Só lê o estado.
import { loadSheet, lookDef, mountArt } from './assets.js';
import { animDuration, resolveAnim } from './anim.js';
import { drawCharacter, drawPlaceholder } from './sprites.js';
import { auraGlow, drawAura, hasAura } from './aura.js';
import { visual } from './visual.js';
import { CORRUPT_TINT, drawCorruptEyes, glitchOffset } from './corruption.js';
import { isStunned } from '../core/battle.js';
import { skinDef } from '../core/skins.js';
import { pixelRatio } from './resolution.js';
import balance from '../core/data/balance.json';
import { t } from '../i18n/index.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const TARGET_H = 160; // altura visível alvo de cada personagem na arena (px)
const ENEMY_TINT = 'rgba(28, 12, 40, 0.28)';
const PROJECTILE_COLORS = {
  Ranged: ['#f08a2c', '#ffd36a'],
  Caster: ['#8a3fb0', '#d9a6f0'],
  Support: ['#4e9a3f', '#b8f0a0'],
  default: ['#f7f2e6', '#ffffff'],
};

/** Altura real do desenho dentro da célula (para posicionar barra de HP e projéteis). */
function measureContent(img, def) {
  const anim = def.anims.idle ?? Object.values(def.anims)[0];
  const c = document.createElement('canvas');
  c.width = def.cellW;
  c.height = def.cellH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, anim.row * def.cellH, def.cellW, def.cellH, 0, 0, def.cellW, def.cellH);
  try {
    const data = ctx.getImageData(0, 0, def.cellW, def.cellH).data;
    for (let y = 0; y < def.cellH; y++)
      for (let x = 0; x < def.cellW; x++) if (data[(y * def.cellW + x) * 4 + 3] > 20) return def.cellH - y;
  } catch {
    /* canvas contaminado: usa estimativa */
  }
  return def.cellH * 0.8;
}

/** Largura do desenho parado (para a aura envolver também os grupos largos). */
function measureWidth(img, def) {
  const anim = def.anims.idle ?? Object.values(def.anims)[0];
  const c = document.createElement('canvas');
  c.width = def.cellW;
  c.height = def.cellH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, anim.row * def.cellH, def.cellW, def.cellH, 0, 0, def.cellW, def.cellH);
  try {
    const { data } = ctx.getImageData(0, 0, def.cellW, def.cellH);
    let x0 = def.cellW;
    let x1 = 0;
    for (let i = 3, p = 0; i < data.length; i += 4, p++) {
      if (data[i] <= 20) continue;
      const x = p % def.cellW;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
    }
    if (x1 > x0) return x1 - x0;
  } catch {
    /* canvas contaminado: usa estimativa */
  }
  return def.cellW * 0.6;
}

export class BattleRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{manifest:object, roster:object[]}} data
   * @param {{art?:HTMLImageElement|null, draw:Function}} background
   * @param {HTMLElement|null} [artHost] elemento atrás do canvas que recebe a arte do fundo
   */
  constructor(canvas, data, background, artHost = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.data = data;
    this.artHost = artHost;
    this.setBackground(background);
    this.sheets = new Map(); // id → {img, def, contentH, contentW}
    this.loading = new Map(); // id → promessa da folha que está baixando
    this.failed = new Set(); // sem folha: usa placeholder
    this.vis = new Map(); // uid → estado visual
    this.battle = null;
    this.clock = 0; // tempo de animação (acompanha a velocidade do jogo)
    this.realClock = 0;
    this.floaters = [];
    this.flashFx = null;
    this.shake = 0;
    this.banner = null;
    this.particles = [];
    this.fit();
  }

  /** Desenha na resolução de verdade da tela (no modo economia, em 1280×720). As contas seguem em 1280×720. */
  fit() {
    const k = visual.smooth ? Math.min(2, pixelRatio()) : 1;
    const w = Math.round(VIEW_W * k);
    const h = Math.round(VIEW_H * k);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.ctx.setTransform(w / VIEW_W, 0, 0, h / VIEW_H, 0, 0);
  }

  setBackground(bg) {
    this.bg = bg;
    mountArt(this.artHost, bg.art);
  }

  /** A tremida de tela leva o fundo junto. */
  moveArt(transform) {
    const el = this.artHost?.firstElementChild;
    if (el && el.style.transform !== transform) el.style.transform = transform;
  }

  /** Baixa só a folha deste herói (uma vez). */
  loadHero(id) {
    if (this.sheets.has(id) || this.failed.has(id)) return Promise.resolve();
    if (!this.loading.has(id)) {
      const def = lookDef(this.data.manifest, id);
      const p = (def ? loadSheet(def) : Promise.reject(new Error('sem folha')))
        .then(async (img) => {
          await img.decode?.().catch(() => {}); // decodifica fora do quadro, para não engasgar
          return img;
        })
        .then((img) => this.sheets.set(id, { img, def, contentH: measureContent(img, def), contentW: measureWidth(img, def) }))
        .catch(() => this.failed.add(id))
        .finally(() => this.loading.delete(id));
      this.loading.set(id, p);
    }
    return this.loading.get(id);
  }

  /** Espera as folhas de quem está nesta batalha. */
  async load(battle) {
    await Promise.all(battle.units.map((u) => this.loadHero(u.look)));
  }

  /** Adianta os sprites da próxima onda. */
  preload(specs) {
    for (const s of specs ?? []) this.loadHero(s.skin ?? s.hero.id);
  }

  /** Todos da batalha já podem ser desenhados? Pede o que faltar. */
  isReady(battle) {
    let ok = true;
    for (const { look } of battle.units) {
      if (this.sheets.has(look) || this.failed.has(look)) continue;
      this.loadHero(look);
      ok = false;
    }
    return ok;
  }

  /** Eventos do core (dano, morte, ultimate…) viram efeitos visuais. */
  handleEvents(events, run) {
    const b = run.battle;
    for (const ev of events) {
      const u = ev.uid != null ? b.units.find((x) => x.uid === ev.uid) : null;
      if (ev.uid != null && !u) continue;
      const v = u ? this.visFor(u) : null;
      switch (ev.type) {
        case 'damage': {
          if (visual.effects) v.flashUntil = this.realClock + 0.06;
          if (u.alive && u.state === 'idle' && !isStunned(b, u)) this.setAnim(v, 'hurt');
          this.addFloater(u, ev.crit ? `${ev.amount}!` : `${ev.amount}`, ev.crit ? '#ffd23a' : '#ffffff', ev.crit ? 34 : 24);
          const src = b.units.find((x) => x.uid === ev.src);
          if (ev.crit) this.shake = Math.max(this.shake, u.isBoss || src?.isBoss ? 0.3 : 0.2);
          else if (src?.isBoss) this.shake = Math.max(this.shake, 0.12);
          const [px, py] = this.bodyPoint(u, 0.55);
          if (ev.crit) {
            this.burst(px, py, 16, { colors: ['#ffd23a', '#fff4c0', '#f08a2c'], speed: 360, life: 0.5, size: 6 });
            this.ring(px, py, '#ffd23a', 0.3, 70);
          } else {
            this.burst(px, py, 5, { colors: ['#ffffff', '#ffe9b8'], speed: 220, life: 0.3, size: 4 });
          }
          break;
        }
        case 'heal': {
          this.addFloater(u, `+${ev.amount}`, '#7be06a', 24);
          const [px, py] = this.bodyPoint(u, 0.4);
          for (let i = 0; i < 4; i++)
            this.spawn({ x: px + (Math.random() - 0.5) * 70, y: py + Math.random() * 40, vx: 0, vy: -70 - Math.random() * 40, g: 0, life: 0.8, size: 4, color: '#7be06a', shape: 'plus' });
          break;
        }
        case 'shield': {
          // o escudo que resta aparece na barrinha azul embaixo do HP
          const [px, py] = this.bodyPoint(u, 0.4);
          for (let i = 0; i < 5; i++)
            this.spawn({ x: px + (Math.random() - 0.5) * 70, y: py + Math.random() * 40, vx: 0, vy: -60 - Math.random() * 40, g: 0, life: 0.7, size: 4, color: '#7fd0f0' });
          break;
        }
        case 'death': {
          this.setAnim(v, 'death');
          const [px, py] = this.bodyPoint(u, 0.35);
          const colors = u.corrupted ? ['#8a3fb0', '#d9a6f0', '#3a1458'] : ['#e8dcc4', '#bfae92', '#fff8ea'];
          this.burst(px, py, u.isBoss ? 40 : 14, { colors, speed: u.isBoss ? 300 : 160, life: 0.9, size: u.isBoss ? 6 : 5, g: -40 });
          if (u.isBoss) {
            this.shake = Math.max(this.shake, 0.6);
            this.ring(px, py, '#d9a6f0', 0.6, 220);
            this.flashFx = { color: '#fff4dc', start: this.realClock, dur: 0.4 };
          }
          break;
        }
        case 'ult': {
          if (u.isBoss) this.shake = Math.max(this.shake, 0.35);
          const [px, py] = this.bodyPoint(u, 0.5);
          this.ring(px, py, u.side === 'player' ? '#ffd23a' : '#d9a6f0', 0.5, 150);
          break;
        }
        case 'blast': {
          this.flashFx = { color: '#c88af0', start: this.realClock, dur: 0.35 };
          this.shake = Math.max(this.shake, 0.25);
          const [px, py] = this.bodyPoint(u, 0.4);
          this.ring(px, py, '#c88af0', 0.5, 260);
          this.burst(px, py, 24, { colors: ['#c88af0', '#f0d8ff', '#f08a2c'], speed: 420, life: 0.6, size: 5 });
          break;
        }
        case 'stun':
          this.addFloater(u, t('battle.stun'), '#ffe27a', 20, 34); // acima do número do dano que atordoou
          break;
        case 'taunt':
          this.addFloater(u, t('battle.taunt'), '#ff7a5a', 20);
          break;
        case 'waveStart':
          this.vis.clear();
          this.floaters = [];
          this.particles = [];
          this.banner = {
            text: ev.story
              ? ev.boss
                ? t('story.bossWave')
                : t('story.waveOf', { n: ev.wave, of: ev.of })
              : ev.boss
                ? t('battle.bossWave', { n: ev.wave })
                : t('battle.wave', { n: ev.wave }),
            boss: ev.boss,
            start: this.realClock,
            dur: 1.3,
          };
          if (ev.boss) this.shake = 0.4;
          break;
        case 'waveWin':
        case 'storyWaveWin':
          this.coinShower(b);
          if (ev.newRecord) this.banner = { text: t('battle.newRecord'), start: this.realClock, dur: 1.2, good: true };
          break;
        case 'stageWin':
          this.coinShower(b);
          this.banner = { text: t('story.victory'), start: this.realClock, dur: 1.6, good: true };
          break;
        case 'stageLose':
          this.banner = { text: t('story.defeat'), start: this.realClock, dur: 1.6, bad: true };
          break;
        case 'waveLose':
          this.banner = { text: t('battle.retreat'), start: this.realClock, dur: 1.2, bad: true };
          break;
        default:
          break;
      }
    }
  }

  /** Ponto no corpo da unidade (0 = pés, 1 = topo da cabeça). */
  bodyPoint(u, k) {
    const sh = this.sheets.get(u.look);
    const h = (sh ? sh.contentH : 160) * this.unitScale(u);
    return [u.x, u.y - h * k];
  }

  /** Esquece os efeitos em andamento (ao voltar para a aba depois de jogar escondido). */
  resetFx() {
    this.vis.clear();
    this.floaters = [];
    this.particles = [];
    this.banner = null;
    this.flashFx = null;
    this.shake = 0;
  }

  // ---------- partículas (quadradinhos de pixel; o jogador pode desligar)
  spawn(p) {
    if (!visual.effects || this.particles.length > 500) return;
    p.born = this.realClock;
    p.g ??= 600;
    this.particles.push(p);
  }

  burst(x, y, n, { colors, speed = 200, life = 0.5, size = 4, g = 600 }) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.65);
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.3,
        g,
        life: life * (0.6 + Math.random() * 0.4),
        size,
        color: colors[i % colors.length],
      });
    }
  }

  ring(x, y, color, life, radius) {
    this.spawn({ x, y, vx: 0, vy: 0, g: 0, life, size: 5, color, shape: 'ring', radius });
  }

  coinShower(b) {
    const heroes = b.units.filter((u) => u.side === 'player' && u.alive);
    for (const u of heroes) {
      const [px, py] = this.bodyPoint(u, 1);
      for (let i = 0; i < 5; i++)
        this.spawn({
          x: px + (Math.random() - 0.5) * 50,
          y: py,
          vx: (Math.random() - 0.5) * 160,
          vy: -260 - Math.random() * 140,
          g: 900,
          life: 0.9,
          size: 6,
          color: '#ffc83a',
          shape: 'coin',
          floor: u.y,
        });
    }
  }

  drawParticles(realDt) {
    const ctx = this.ctx;
    const now = this.realClock;
    let w = 0;
    for (const p of this.particles) {
      const age = now - p.born;
      if (age >= p.life) continue;
      this.particles[w++] = p;
      p.vy += p.g * realDt;
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      if (p.floor != null && p.y > p.floor) {
        p.y = p.floor;
        p.vy *= -0.45;
        p.vx *= 0.7;
      }
      const k = age / p.life;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.fillStyle = p.color;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      const s = p.size;
      if (p.shape === 'ring') {
        const r = Math.round(p.radius * (0.3 + 0.7 * k));
        const steps = Math.max(12, Math.round(r / 3));
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6), s, s);
        }
      } else if (p.shape === 'plus') {
        ctx.fillRect(x - s, y, s * 3, s);
        ctx.fillRect(x, y - s, s, s * 3);
      } else if (p.shape === 'coin') {
        const wob = Math.abs(Math.cos(age * 12));
        const cw = Math.max(2, Math.round(s * 2 * wob));
        ctx.fillStyle = '#a8641a';
        ctx.fillRect(x - Math.round(cw / 2) - 1, y - s - 1, cw + 2, s * 2 + 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(x - Math.round(cw / 2), y - s, cw, s * 2);
      } else {
        ctx.fillRect(x - (s >> 1), y - (s >> 1), s, s);
      }
    }
    this.particles.length = w;
    ctx.globalAlpha = 1;
  }

  visFor(u) {
    let v = this.vis.get(u.uid);
    if (!v) {
      v = { anim: 'summon', start: this.clock, lastState: u.state, flashUntil: -1, hpShown: u.hp };
      this.vis.set(u.uid, v);
    }
    return v;
  }

  setAnim(v, anim) {
    if (v.anim === anim && anim !== 'hurt') return;
    v.anim = anim;
    v.start = this.clock;
  }

  addFloater(u, text, color, size, lift = 0) {
    if (!visual.numbers) return;
    const s = this.unitScale(u);
    const sh = this.sheets.get(u.look);
    const top = (sh ? sh.contentH : 160) * s;
    this.floaters.push({
      x: u.x + (Math.random() - 0.5) * 30,
      y: u.y - top - 10 - lift,
      text,
      color,
      size,
      born: this.realClock,
      life: 0.9,
    });
  }

  unitScale(u) {
    const sh = this.sheets.get(u.look);
    // normaliza pela altura real do desenho: todos ficam com ~160 px, independente da célula
    const base = sh ? Math.min(1, Math.max(0.4, TARGET_H / sh.contentH)) : 1;
    const [y0, y1] = balance.arena.rowsY;
    const depth = 0.95 + 0.05 * ((u.homeY - y0) / (y1 - y0));
    return base * depth * u.scale;
  }

  /** Decide a animação a partir do estado do core. */
  pickAnim(u, v, run) {
    const b = run.battle;
    if (!u.alive) return 'death';
    if (run.phase === 'intro') return 'summon';
    if (b.result) {
      const won = (b.result === 'win') === (u.side === 'player');
      if (u.state === 'returning') return 'walk';
      return won ? 'victory' : 'idle';
    }
    if (isStunned(b, u)) return 'stun';
    switch (u.state) {
      case 'moving':
      case 'returning':
        return 'walk';
      case 'attacking':
        return 'attack';
      case 'casting':
        return 'ultimate';
      default: {
        if (v.anim === 'hurt' || v.anim === 'summon') {
          const sh = this.sheets.get(u.look);
          if (sh && this.clock - v.start < animDuration(resolveAnim(sh.def, v.anim))) return v.anim;
        }
        return 'idle';
      }
    }
  }

  /**
   * @param {object} run estado do modo (core/infinite.js)
   * @param {number} simDt segundos de simulação passados (0 se pausado)
   * @param {number} realDt segundos reais
   * @param {boolean} [waiting] a onda espera um sprite baixar: o time fica parado em pé, sem os inimigos
   */
  render(run, simDt, realDt, waiting = false) {
    this.clock += waiting ? realDt : simDt;
    this.realClock += realDt;
    const ctx = this.ctx;
    const b = run.battle;
    this.fit();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (!visual.shake) {
      this.shake = 0;
      this.flashFx = null;
    }
    // tremida de tela
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - realDt);
      const m = Math.round(this.shake * 22);
      const dx = Math.round((Math.random() - 0.5) * m);
      const dy = Math.round((Math.random() - 0.5) * m);
      ctx.translate(dx, dy);
      this.moveArt(`translate(${dx}px, ${dy}px)`);
    } else this.moveArt('');

    this.bg.draw(ctx, this.realClock, { parallax: visual.motion });

    // unidades ordenadas por profundidade
    const units = [...b.units].sort((a, c) => a.y - c.y);
    const drawList = [];
    for (const u of units) {
      if (waiting && (u.side === 'enemy' || !this.sheets.has(u.look))) continue;
      const v = this.visFor(u);
      const want = waiting ? 'idle' : this.pickAnim(u, v, run);
      if (u.state !== v.lastState) v.lastState = u.state;
      if (want !== v.anim) this.setAnim(v, want);
      drawList.push([u, v]);
    }
    for (const [u, v] of drawList) this.drawShadow(u, v);

    for (const [u, v] of drawList) this.drawUnit(u, v, run);

    for (const p of b.projectiles) this.drawProjectile(p);
    for (const [u, v] of drawList) if (u.alive) this.drawUnitHud(u, v, b);

    this.drawParticles(realDt);
    this.drawFloaters();
    ctx.restore();

    if (this.flashFx) {
      const p = (this.realClock - this.flashFx.start) / this.flashFx.dur;
      if (p >= 1) this.flashFx = null;
      else {
        ctx.globalAlpha = 0.35 * (1 - p);
        ctx.fillStyle = this.flashFx.color;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.globalAlpha = 1;
      }
    }
    if (!waiting) this.drawBossBar(b);
    this.drawBanner();
  }

  drawShadow(u, v) {
    if (!u.alive && this.clock - v.start > 1.2) return;
    const ctx = this.ctx;
    const s = this.unitScale(u);
    const w = Math.round(70 * s * 1.6);
    const h = Math.max(6, Math.round(w * 0.22));
    ctx.fillStyle = 'rgba(40, 20, 8, 0.28)';
    // elipse em degraus (pixel)
    for (let i = 0; i < h; i += 2) {
      const k = 1 - ((i - h / 2) / (h / 2)) ** 2;
      const rw = Math.round(w * Math.sqrt(Math.max(0, k)));
      ctx.fillRect(Math.round(u.x - rw / 2), Math.round(u.y - h / 2 + i), rw, 2);
    }
  }

  drawUnit(u, v, run) {
    const ctx = this.ctx;
    const sh = this.sheets.get(u.look);
    const s = this.unitScale(u);
    // só vira de costas quem está de fato andando de volta (atordoado fica de frente para a luta)
    const back = u.state === 'returning' && v.anim !== 'stun';
    const flip = u.side === 'enemy' ? !back : back;
    let alpha = 1;
    const tt = this.clock - v.start;
    if (!u.alive) {
      const deathDur = sh ? animDuration(resolveAnim(sh.def, 'death')) : 0.6;
      alpha = Math.max(0, 1 - (tt - deathDur - 0.3) / 0.5);
      if (alpha <= 0) return;
    }
    if (!sh) {
      if (!this.failed.has(u.look)) return; // ainda baixando
      const hero = this.data.roster.find((h) => h.id === u.heroId);
      ctx.globalAlpha = alpha;
      drawPlaceholder(ctx, { x: u.x, y: u.y, height: 150 * u.scale, name: hero?.name ?? u.heroId, rarity: u.rarity });
      ctx.globalAlpha = 1;
      return;
    }
    const anim = resolveAnim(sh.def, v.anim);
    const flash = this.realClock < v.flashUntil ? 1 : 0;
    const tint = u.corrupted ? CORRUPT_TINT : u.side === 'enemy' ? ENEMY_TINT : null;
    // aura do seu time conforme a raridade (inimigos ficam sem, para dar para ler quem é quem)
    const aura = visual.effects && u.side === 'player' && u.alive && (u.skin || hasAura(u.rarity))
      ? { rarity: u.rarity, colors: skinDef(u.skin)?.aura, x: u.x, y: u.y, h: sh.contentH * s, w: Math.max(sh.contentH * 0.95, sh.contentW * 1.12) * s, time: this.realClock, alpha, seed: u.slot ?? 0 }
      : null;
    if (aura) drawAura(ctx, aura);
    if (visual.effects && u.corrupted && u.alive) {
      const g = glitchOffset(this.realClock, u.uid);
      if (g) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawCharacter(ctx, { img: sh.img, def: sh.def, anim, t: tt, x: u.x + g, y: u.y, scale: s, flip, tint: 'rgba(255,0,200,0.9)', alpha: 0.35 });
        ctx.restore();
      }
    }
    const glow = aura ? auraGlow(u.rarity, this.realClock) : null;
    if (glow) {
      ctx.shadowColor = glow;
      ctx.shadowBlur = (8 * this.canvas.width) / VIEW_W; // a sombra não acompanha a escala do canvas
    }
    drawCharacter(ctx, { img: sh.img, def: sh.def, anim, t: tt, x: u.x, y: u.y, scale: s, flip, flash, tint, alpha, variant: u.skin ? null : u.variant, variantFx: visual.effects });
    if (u.corrupted && !flash) {
      drawCorruptEyes(ctx, {
        id: u.heroId, img: sh.img, def: sh.def, anim, animName: v.anim, t: tt, x: u.x, y: u.y,
        scale: s, flip, clock: this.realClock, seed: u.uid, alpha,
      });
    }

    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }

  drawUnitHud(u, v, b) {
    if (u.isBoss) return; // chefe usa a barra grande no topo
    const ctx = this.ctx;
    const sh = this.sheets.get(u.look);
    const s = this.unitScale(u);
    const top = Math.round(u.y - (sh ? sh.contentH : 160) * s - 18);
    const w = 70;
    const x = Math.round(u.x - w / 2);
    // HP mostrado desce suave (barra "fantasma")
    v.hpShown += (u.hp - v.hpShown) * 0.15;
    const p = u.hp / u.maxHp;
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(x - 2, top - 2, w + 4, 10);
    ctx.fillStyle = '#5a1f18';
    ctx.fillRect(x, top, w, 6);
    ctx.fillStyle = '#f7d9a0';
    ctx.fillRect(x, top, Math.round(w * Math.min(1, v.hpShown / u.maxHp)), 6);
    ctx.fillStyle = u.side === 'player' ? (p > 0.3 ? '#5fb04a' : '#d8402f') : '#d8402f';
    ctx.fillRect(x, top, Math.round(w * p), 6);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, top, Math.round(w * p), 2);
    if (u.shield > 0) {
      ctx.fillStyle = '#9fd6ec';
      ctx.fillRect(x, top + 6, Math.round(w * Math.min(1, u.shield / u.maxHp)), 2);
    }
    // número pequeno de HP
    if (visual.numbers) {
      ctx.font = '400 11px "Silkscreen", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      outlineText(ctx, String(Math.ceil(u.hp)), u.x, top - 3, '#fff', 2);
    }
    // provocação ativa
    if (u.tauntUntil > b.time) {
      ctx.fillStyle = '#d8402f';
      ctx.fillRect(x + w + 4, top - 6, 4, 9);
      ctx.fillRect(x + w + 4, top + 5, 4, 3);
    }
  }

  drawProjectile(p) {
    const ctx = this.ctx;
    const [c1, c2] = PROJECTILE_COLORS[p.cls] ?? PROJECTILE_COLORS.default;
    const big = p.kind === 'ult' ? 2 : 1;
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    const dir = p.side === 'player' ? -1 : 1;
    if (p.kind === 'heal') {
      // cruz verde
      ctx.fillStyle = '#2a1a12';
      ctx.fillRect(x - 7, y - 3, 14, 6);
      ctx.fillRect(x - 3, y - 7, 6, 14);
      ctx.fillStyle = c2;
      ctx.fillRect(x - 5, y - 1, 10, 2);
      ctx.fillRect(x - 1, y - 5, 2, 10);
      return;
    }
    // rastro
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.5 - i * 0.12;
      ctx.fillStyle = c1;
      const s = (6 - i) * big;
      ctx.fillRect(x + dir * i * 9 * big - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    const s = 10 * big;
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(x - s / 2 - 2, y - s / 2 - 2, s + 4, s + 4);
    ctx.fillStyle = c1;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = c2;
    ctx.fillRect(x - s / 2 + 2, y - s / 2 + 2, s / 2, s / 2);
  }

  drawFloaters() {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.floaters = this.floaters.filter((f) => this.realClock - f.born < f.life);
    for (const f of this.floaters) {
      const p = (this.realClock - f.born) / f.life;
      const jump = Math.sin(Math.min(1, p * 2) * Math.PI) * 18;
      const y = f.y - p * 34 - jump;
      const pop = p < 0.12 ? 1.35 - p * 3 : 1;
      ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
      // números na Silkscreen (legível em qualquer tamanho); textos na Pixelify
      const isNum = /^[+\d]/.test(f.text);
      ctx.font = isNum ? `400 ${Math.round(f.size * 0.8 * pop)}px "Silkscreen", monospace` : `400 ${Math.round(f.size * pop)}px "BL Digits", "Pixelify Sans", monospace`;
      outlineText(ctx, f.text, Math.round(f.x), Math.round(y), f.color, 3);
    }
    ctx.globalAlpha = 1;
  }

  drawBossBar(b) {
    const boss = b.units.find((u) => u.isBoss);
    if (!boss || (!boss.alive && b.result)) return;
    const ctx = this.ctx;
    const w = 520;
    const x = Math.round(VIEW_W / 2 - w / 2);
    const y = 150;
    ctx.fillStyle = '#2a1a12';
    ctx.fillRect(x - 4, y - 4, w + 8, 26);
    ctx.fillStyle = '#4a1712';
    ctx.fillRect(x, y, w, 18);
    ctx.fillStyle = '#d8402f';
    ctx.fillRect(x, y, Math.round((w * boss.hp) / boss.maxHp), 18);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(x, y, Math.round((w * boss.hp) / boss.maxHp), 4);
    ctx.font = '400 20px "BL Digits", "Pixelify Sans", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    outlineText(ctx, `${t('battle.boss')} · ${boss.name}`, x, y - 8, '#ffd23a', 3);
    ctx.textAlign = 'right';
    ctx.font = '400 13px "Silkscreen", monospace';
    outlineText(ctx, `${Math.ceil(boss.hp)} / ${boss.maxHp}`, x + w, y - 8, '#fff', 2);
  }

  drawBanner() {
    if (!visual.notices) this.banner = null;
    const bn = this.banner;
    if (!bn) return;
    const p = (this.realClock - bn.start) / bn.dur;
    if (p >= 1) {
      this.banner = null;
      return;
    }
    const ctx = this.ctx;
    const scale = p < 0.15 ? 0.6 + (p / 0.15) * 0.4 : 1;
    ctx.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : 1;
    ctx.font = `700 ${Math.round(54 * scale)}px "BL Digits", "Pixelify Sans", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const color = bn.boss ? '#ff6a4a' : bn.good ? '#ffd23a' : bn.bad ? '#f7b97a' : '#ffffff';
    outlineText(ctx, bn.text, VIEW_W / 2, 300, color, 5);
    ctx.globalAlpha = 1;
  }
}

/** Texto com contorno de pixel (8 direções). */
export function outlineText(ctx, text, x, y, color, w = 3) {
  ctx.fillStyle = '#2a1a12';
  for (let dx = -w; dx <= w; dx += w)
    for (let dy = -w; dy <= w; dy += w) if (dx || dy) ctx.fillText(text, x + dx, y + dy);
  ctx.fillText(text, x, y + w + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}
