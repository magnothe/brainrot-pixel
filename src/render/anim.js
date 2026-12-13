// Resolução e temporização de animações de sprite. Puro (sem DOM), testável.

export const ANIM_NAMES = ['idle', 'walk', 'attack', 'ultimate', 'hurt', 'death', 'victory', 'summon', 'stun'];

// Animações que faltam viram a 'idle' com um efeito feito em código.
const FALLBACKS = {
  summon: { frames: 6, fps: 10, loop: false, effect: 'fadeRise' },
  stun: { frames: 4, fps: 8, loop: true, effect: 'sway' },
  hurt: { frames: 3, fps: 12, loop: false, effect: 'shake' },
  death: { frames: 6, fps: 10, loop: false, effect: 'fadeFall' },
  victory: { frames: 4, fps: 6, loop: true, effect: 'hop' },
};

/**
 * Devolve a animação pronta para tocar. Nunca falha: se a animação não existir,
 * usa a linha da 'idle' (ou a primeira disponível) com um efeito de fallback.
 */
export function resolveAnim(def, name) {
  const anims = def?.anims ?? {};
  const own = anims[name];
  if (own && !(def.missing ?? []).includes(name)) {
    return { name, row: own.row, frames: own.frames, fps: own.fps, loop: own.loop, effect: null, fallback: false };
  }
  const base = anims.idle ?? Object.values(anims)[0] ?? { row: 0, frames: 1, fps: 1, loop: true };
  const fb = FALLBACKS[name];
  return {
    name,
    row: base.row,
    frames: base.frames,
    fps: fb?.fps ?? base.fps,
    loop: fb?.loop ?? true,
    effect: fb?.effect ?? null,
    fallback: true,
    // duração do fallback (quantos "quadros" de tempo) é independente da idle
    durationFrames: fb?.frames ?? base.frames,
  };
}

/** Duração em segundos (Infinity se for em loop). */
export function animDuration(anim) {
  if (anim.loop) return Infinity;
  return (anim.durationFrames ?? anim.frames) / anim.fps;
}

/** Quadro a desenhar no tempo t (segundos desde o início). */
export function frameAt(anim, t) {
  const tt = Math.max(0, t);
  const raw = Math.floor(tt * anim.fps);
  if (anim.loop) return { frame: raw % anim.frames, done: false };
  const total = anim.durationFrames ?? anim.frames;
  const done = raw >= total;
  // fallback não-loop: a idle continua rodando enquanto o efeito acontece
  const frame = anim.fallback ? raw % anim.frames : Math.min(raw, anim.frames - 1);
  return { frame: done && !anim.fallback ? anim.frames - 1 : frame, done };
}

/**
 * Transformação extra do efeito de fallback no tempo t.
 * Retorna deslocamentos em "pixels de célula" (multiplicar pela escala ao desenhar).
 */
export function fallbackTransform(anim, t, cellH = 200) {
  const id = { alpha: 1, dx: 0, dy: 0, rot: 0 };
  if (!anim.effect) return id;
  const dur = animDuration(anim);
  const p = Number.isFinite(dur) ? Math.min(1, t / dur) : 0;
  switch (anim.effect) {
    case 'fadeRise': {
      // aparece com fade e sobe do chão
      const e = 1 - (1 - p) ** 3;
      return { alpha: e, dx: 0, dy: (1 - e) * cellH * 0.25, rot: 0 };
    }
    case 'sway': {
      // balança para os lados (atordoado)
      return { alpha: 1, dx: Math.sin(t * 9) * cellH * 0.04, dy: 0, rot: Math.sin(t * 9) * 0.06 };
    }
    case 'shake':
      return { alpha: 1, dx: Math.sin(t * 60) * cellH * 0.02 * (1 - p), dy: 0, rot: 0 };
    case 'fadeFall':
      return { alpha: 1 - p, dx: 0, dy: p * cellH * 0.1, rot: p * 0.5 };
    case 'hop':
      return { alpha: 1, dx: 0, dy: -Math.abs(Math.sin(t * 6)) * cellH * 0.08, rot: 0 };
    default:
      return id;
  }
}
