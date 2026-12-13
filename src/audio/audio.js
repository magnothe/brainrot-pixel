// Sons e música feitos em código (WebAudio): nenhum arquivo de áudio.
// O navegador só libera áudio depois de um toque/clique; até lá tudo é ignorado em silêncio.

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let noiseBuf = null;
const vol = { volume: 0.8, music: 0.6 };
const lastPlayed = new Map();

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  sfxBus = ctx.createGain();
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.connect(master);
  applyVolumes();
  // ruído branco reaproveitado (golpes, explosões)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function applyVolumes() {
  if (!ctx) return;
  sfxBus.gain.setTargetAtTime(vol.volume, ctx.currentTime, 0.03);
  musicBus.gain.setTargetAtTime(vol.volume * vol.music * 0.55, ctx.currentTime, 0.08);
}

/** Liga o áudio no primeiro toque/clique/tecla. Chamar uma vez no início. */
export function initAudio() {
  if (import.meta.env?.DEV) window.__blAudio = audioState;
  const unlock = () => {
    const c = ensureCtx();
    if (c && c.state === 'suspended') c.resume();
    if (c && wantMusic && !music) startScheduler();
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else ctx.resume();
  });
}

export function setVolumes({ volume, music: m }) {
  if (volume != null) vol.volume = volume;
  if (m != null) vol.music = m;
  applyVolumes();
}

const ready = () => ctx && ctx.state === 'running';

// ------------------------------------------------------------ síntese básica

function tone(freq, dur, { type = 'square', gain = 0.15, slide = null, delay = 0, attack = 0.005, bus = sfxBus } = {}) {
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(bus);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur, { freq = 1200, q = 1, type = 'bandpass', gain = 0.2, delay = 0, sweepTo = null } = {}) {
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t0);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const arp = (notes, step, opts) => notes.forEach((f, i) => tone(f, opts.dur ?? step * 1.6, { ...opts, delay: (opts.delay ?? 0) + i * step }));

// notas (Hz)
const N = { C4: 262, D4: 294, E4: 330, F4: 349, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, G5: 784, A5: 880, C6: 1047, E6: 1319, G6: 1568 };

/** Intervalo mínimo entre repetições do mesmo som (evita barulheira com muitos golpes). */
const THROTTLE = { hit: 0.045, crit: 0.06, heal: 0.08, coin: 0.05, blip: 0.03, click: 0.03, death: 0.05 };

const SOUNDS = {
  click: () => tone(720, 0.04, { gain: 0.06 }),
  blip: () => tone(640 + Math.random() * 80, 0.025, { gain: 0.025 }),
  hit: () => {
    noise(0.07, { freq: 1400, gain: 0.12 });
    tone(190, 0.07, { slide: 90, gain: 0.08 });
  },
  crit: () => {
    noise(0.12, { freq: 900, gain: 0.2 });
    tone(520, 0.12, { slide: 200, gain: 0.12 });
    tone(1568, 0.08, { type: 'triangle', gain: 0.07, delay: 0.02 });
  },
  heal: () => arp([N.E5, N.A5, N.C6], 0.05, { type: 'sine', gain: 0.09, dur: 0.14 }),
  shield: () => arp([N.C5, N.G5], 0.06, { type: 'triangle', gain: 0.09, dur: 0.22 }),
  stun: () => tone(620, 0.3, { type: 'triangle', slide: 240, gain: 0.07 }),
  taunt: () => tone(150, 0.25, { type: 'sawtooth', slide: 230, gain: 0.07 }),
  death: () => tone(320, 0.35, { type: 'sawtooth', slide: 55, gain: 0.08 }),
  ult: () => arp([N.G4, N.C5, N.E5, N.G5, N.C6], 0.045, { gain: 0.08, dur: 0.12 }),
  blast: () => {
    noise(0.5, { type: 'lowpass', freq: 1800, sweepTo: 120, gain: 0.3 });
    tone(130, 0.45, { type: 'sawtooth', slide: 40, gain: 0.12 });
  },
  wave: () => arp([N.C5, N.G5], 0.09, { gain: 0.07, dur: 0.14 }),
  boss: () => {
    tone(110, 0.9, { type: 'sawtooth', gain: 0.1, attack: 0.05 });
    tone(116.5, 0.9, { type: 'sawtooth', gain: 0.08, attack: 0.05 });
    tone(55, 0.9, { type: 'square', gain: 0.07, attack: 0.05 });
  },
  bossDown: () => {
    noise(0.7, { type: 'lowpass', freq: 2400, sweepTo: 80, gain: 0.3 });
    arp([N.C5, N.E5, N.G5, N.C6], 0.08, { gain: 0.08, dur: 0.2, delay: 0.25 });
  },
  win: () => arp([N.C5, N.E5, N.G5, N.C6, N.G5, N.C6], 0.09, { gain: 0.08, dur: 0.16 }),
  lose: () => arp([N.G4, N.E4, N.C4], 0.16, { type: 'triangle', gain: 0.1, dur: 0.3 }),
  coin: () => arp([N.B4 * 2, N.E6], 0.05, { gain: 0.05, dur: 0.08 }),
  levelUp: () => arp([N.C5, N.D5, N.E5, N.G5, N.C6], 0.06, { type: 'triangle', gain: 0.1, dur: 0.14 }),
  buy: () => {
    arp([N.E6, N.G6], 0.05, { gain: 0.05, dur: 0.08 });
    noise(0.06, { freq: 5000, gain: 0.05, delay: 0.1 });
  },
  claim: () => arp([N.G5, N.C6, N.E6], 0.06, { type: 'triangle', gain: 0.08, dur: 0.12 }),
  star: () => arp([N.E6, N.G6], 0.04, { type: 'triangle', gain: 0.08, dur: 0.18 }),
  summonDrop: () => {
    noise(0.15, { type: 'lowpass', freq: 500, gain: 0.3 });
    tone(90, 0.18, { type: 'sine', slide: 50, gain: 0.25 });
  },
  summonShake: () => {
    for (let i = 0; i < 6; i++) noise(0.04, { freq: 2500, gain: 0.06, delay: i * 0.11 });
  },
  dialogOpen: () => tone(880, 0.06, { type: 'triangle', gain: 0.05 }),
};

const OPEN_BY_RARITY = {
  Comum: [N.C5, N.E5],
  Raro: [N.C5, N.E5, N.G5],
  Epico: [N.C5, N.E5, N.G5, N.C6],
  Lendario: [N.C5, N.E5, N.G5, N.C6, N.E6],
  Mitico: [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6, N.E6, N.G6],
};

/** Toca um efeito pelo nome. */
export function sfx(name) {
  if (!ready()) return;
  const now = ctx.currentTime;
  const min = THROTTLE[name] ?? 0;
  if (min && now - (lastPlayed.get(name) ?? -1) < min) return;
  lastPlayed.set(name, now);
  SOUNDS[name]?.();
}

/** Abertura da caixa de pizza: mais notas quanto mais rara. */
export function sfxOpen(rarity) {
  if (!ready()) return;
  noise(0.25, { freq: 3000, q: 0.5, gain: 0.12 });
  arp(OPEN_BY_RARITY[rarity] ?? OPEN_BY_RARITY.Comum, 0.07, { type: 'triangle', gain: 0.09, dur: 0.2, delay: 0.05 });
}

/** Sons para os eventos da batalha (core). */
export function sfxForEvents(events, battle) {
  if (!ready()) return;
  for (const ev of events) {
    switch (ev.type) {
      case 'damage':
        sfx(ev.crit ? 'crit' : 'hit');
        break;
      case 'heal':
        sfx('heal');
        break;
      case 'shield':
        sfx('shield');
        break;
      case 'stun':
        sfx('stun');
        break;
      case 'taunt':
        sfx('taunt');
        break;
      case 'death': {
        const u = battle?.units.find((x) => x.uid === ev.uid);
        sfx(u?.isBoss ? 'bossDown' : 'death');
        break;
      }
      case 'ult':
        sfx('ult');
        break;
      case 'blast':
        sfx('blast');
        break;
      case 'waveStart':
        sfx(ev.boss ? 'boss' : 'wave');
        break;
      case 'waveWin':
      case 'storyWaveWin':
        sfx('coin');
        break;
      case 'stageWin':
        sfx('win');
        break;
      case 'stageLose':
      case 'waveLose':
        sfx('lose');
        break;
      default:
        break;
    }
  }
}

// ------------------------------------------------------------ música (tarantela em loop)

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  phrygianDom: [0, 1, 4, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

/** Temas: modo, nota base (MIDI), duração da colcheia (s) e timbre da melodia. */
const THEMES = {
  piazza_arena: { scale: 'major', root: 67, eighth: 0.2, lead: 'square' },
  beach_tralala: { scale: 'major', root: 69, eighth: 0.19, lead: 'triangle' },
  forest_sahur: { scale: 'minor', root: 62, eighth: 0.25, lead: 'triangle' },
  piazza_cappuccino: { scale: 'major', root: 65, eighth: 0.22, lead: 'square' },
  desert_cacto: { scale: 'phrygianDom', root: 64, eighth: 0.21, lead: 'square' },
  sky_bombardiro: { scale: 'lydian', root: 72, eighth: 0.2, lead: 'triangle' },
};

// 8 compassos de 6/8 (graus da escala; null = pausa) e a nota grave de cada compasso
const MELODY = [
  [0, 2, 4, 4, 2, 0],
  [1, 3, 5, 5, 4, 3],
  [2, 4, 6, 6, 5, 4],
  [4, 3, 2, 1, null, null],
  [0, 2, 4, 7, 6, 5],
  [4, 5, 6, 4, 3, 2],
  [1, 2, 3, 4, 2, 1],
  [0, null, 0, null, null, null],
];
const BASS = [0, 4, 2, 4, 0, 3, 4, 0];

let music = null; // {timer, theme, step, nextTime}
let wantMusic = null;

const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);
function degreeHz(theme, deg, octave = 0) {
  const sc = SCALES[theme.scale];
  const o = Math.floor(deg / sc.length);
  const i = ((deg % sc.length) + sc.length) % sc.length;
  return midiHz(theme.root + sc[i] + 12 * (o + octave));
}

function scheduleStep(theme, step, time) {
  const bar = Math.floor(step / 6) % MELODY.length;
  const beat = step % 6;
  const deg = MELODY[bar][beat];
  const e = theme.eighth;
  const opts = (gain, type, dur, at) => ({ type, gain, attack: 0.004, bus: musicBus, delay: Math.max(0, at - ctx.currentTime), dur });
  if (deg != null) {
    // bandolim: a nota repete em tremolo (duas semicolcheias)
    const f = degreeHz(theme, deg);
    tone(f, e * 0.45, opts(0.08, theme.lead, e * 0.45, time));
    tone(f, e * 0.4, opts(0.05, theme.lead, e * 0.4, time + e / 2));
  }
  // baixo e "oom-pah" no 1º e 4º tempo; acorde leve no 2º/3º e 5º/6º
  if (beat === 0 || beat === 3) tone(degreeHz(theme, BASS[bar], -2), e * 0.9, opts(0.12, 'triangle', e * 0.9, time));
  if (beat === 1 || beat === 4) {
    const r = BASS[bar];
    for (const d of [r, r + 2, r + 4]) tone(degreeHz(theme, d, -1), e * 0.35, opts(0.025, 'square', e * 0.35, time));
  }
}

function startScheduler() {
  if (!ctx || !wantMusic) return;
  const theme = THEMES[wantMusic] ?? THEMES.piazza_arena;
  music = { theme, step: 0, nextTime: ctx.currentTime + 0.1, timer: 0 };
  const m = music;
  m.timer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    while (m.nextTime < ctx.currentTime + 0.35) {
      scheduleStep(m.theme, m.step, m.nextTime);
      m.nextTime += m.theme.eighth;
      m.step = (m.step + 1) % (MELODY.length * 6);
    }
  }, 60);
}

/** Troca a música de fundo (id do fundo/bioma). null para silêncio. */
export function playMusic(id) {
  if (wantMusic === id && music) return;
  wantMusic = id;
  if (music) {
    clearInterval(music.timer);
    music = null;
  }
  if (id && ready()) startScheduler();
}

/** Para depuração/testes: estado do áudio. */
export function audioState() {
  return { ctx: ctx ? ctx.state : 'none', theme: wantMusic, playing: !!music, ...vol };
}
