// Canvas que toca uma animação de um personagem, apoiada no chão do quadro.
import { useEffect, useRef } from 'react';
import { loadGameData, loadImage, loadSheet, lookDef } from '../render/assets.js';
import { animDuration, resolveAnim } from '../render/anim.js';
import { drawAura } from '../render/aura.js';
import { visual } from '../render/visual.js';
import { skinDef } from '../core/skins.js';
import { pixelRatio } from '../render/resolution.js';
import { drawCharacter, drawPlaceholder, drawStillArt } from '../render/sprites.js';

/**
 * @param {object} p
 * @param {string} p.id id do personagem ou da skin (a skin já vem com as faíscas dela)
 * @param {string} [p.anim] animação
 * @param {number} [p.scale] escala fixa da célula; se ausente, ajusta à altura do canvas
 * @param {boolean} [p.flip]
 * @param {boolean} [p.flashEvery] pisca branco a cada 1 s (debug)
 * @param {string} [p.tint]
 * @param {number} [p.restartDelay] em animações sem loop, recomeça após X s (null = para no fim)
 * @param {string} [p.then] animação para tocar depois que uma sem loop terminar (ex.: summon → idle)
 * @param {object} [p.fallbackHero] entrada do roster para o placeholder se não houver sprite
 * @param {string} [p.aura] raridade da aura atrás do personagem
 * @param {boolean} [p.still] desenha só o primeiro quadro (modo minimalista)
 * @param {string} [p.variant] variante (gold, diamond, rainbow, cosmic)
 */
export function SpriteView({
  id,
  anim = 'idle',
  scale,
  flip = false,
  flashEvery = false,
  tint = null,
  restartDelay = 0.6,
  then = null,
  fallbackHero = null,
  width,
  height,
  className,
  style,
  groundPad = 4,
  variant = null,
  aura = null,
  still = false,
}) {
  const ref = useRef(null);
  const opts = useRef({});
  opts.current = { anim, scale, flip, flashEvery, tint, restartDelay, then, fallbackHero, groundPad, variant, aura, still };

  useEffect(() => {
    let raf = 0;
    let alive = true;
    let img = null;
    let art = null; // desenho grande da skin, para quando ela está parada
    let wantSheet = null;
    let def = null;
    let start = performance.now();
    let current = null;
    let lastAnimKey = null;
    let loaded = false;
    let lastDraw = -1e9;
    let frozen = false;
    const skin = skinDef(id);

    loadGameData().then(async ({ manifest }) => {
      def = lookDef(manifest, id);
      if (def?.art) art = await loadImage(def.art).catch(() => null);
      if (def && !art) await needSheet();
      loaded = true;
    });
    // parada, a skin nem precisa baixar a folha de animação
    const needSheet = () => (wantSheet ??= loadSheet(def).then((i) => (img = i)).catch(() => null));

    const draw = (now) => {
      if (!alive) return;
      raf = requestAnimationFrame(draw);
      const canvas = ref.current;
      if (!canvas) return;
      if (!visual.smooth && now - lastDraw < 80) return; // economia: ~12 quadros por segundo
      lastDraw = now;
      const dpr = pixelRatio();
      const cw = Math.round(canvas.clientWidth * dpr);
      const ch = Math.round(canvas.clientHeight * dpr);
      if (!opts.current.still) frozen = false;
      else if (frozen && canvas.width === cw && canvas.height === ch) return;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cw, ch);
      const o = opts.current;
      const pad = o.groundPad * dpr;

      if (!loaded) return;
      if (!def || !(img || art)) {
        drawPlaceholder(ctx, {
          x: cw / 2,
          y: ch - pad,
          height: Math.min(ch - pad * 2, (cw - pad * 2) / 0.68),
          name: o.fallbackHero?.name ?? id,
          rarity: o.fallbackHero?.rarity ?? 'Comum',
        });
        return;
      }

      const animKey = `${o.anim}`;
      if (animKey !== lastAnimKey) {
        lastAnimKey = animKey;
        current = o.anim;
        start = now;
      }
      let a = resolveAnim(def, current);
      let tt = o.still ? 0 : (now - start) / 1000;
      frozen = o.still;
      const dur = animDuration(a);
      if (Number.isFinite(dur) && tt > dur) {
        if (o.then && current !== o.then) {
          current = o.then;
          start = now;
          a = resolveAnim(def, current);
          tt = 0;
        } else if (o.restartDelay != null && tt > dur + o.restartDelay) {
          start = now;
          tt = 0;
        }
      }
      // com variante, sobra uma margem para o brilho não ser cortado na borda
      const fit = o.aura ? 0.82 : o.variant && o.variant !== 'normal' ? 0.9 : 1;
      if (art && a.name === 'idle') {
        const room = Math.min((ch - pad) * 0.97, (cw * art.naturalHeight) / art.naturalWidth);
        const height = o.scale ? def.cellH * 0.94 * o.scale * dpr : room * (o.aura ? 0.82 : 1);
        if (skin && !o.still) drawAura(ctx, { colors: skin.aura, x: cw / 2, y: ch - pad, h: height, w: cw * 0.8, time: now / 1000 });
        drawStillArt(ctx, { img: art, def, t: tt, x: cw / 2, y: ch - pad, height, flip: o.flip });
        return;
      }
      if (!img) {
        needSheet(); // só agora pediram um movimento: a animação começa quando a folha chegar
        start = now;
        return;
      }
      const s = (o.scale ?? Math.min((ch - pad) / def.cellH, cw / def.cellW) * fit) * (o.scale ? dpr : 1);
      const flash = o.flashEvery && (now / 1000) % 1 < 1 / 12 ? 1 : a.name === 'hurt' && tt < 1 / a.fps ? 1 : 0;
      const au = o.aura ? { rarity: o.aura, x: cw / 2, y: ch - pad - 14 * dpr, h: ch * 0.68, w: Math.min(cw * 0.62, ch * 0.8), time: now / 1000 } : null;
      if (au) drawAura(ctx, au);
      else if (skin && !o.still) drawAura(ctx, { colors: skin.aura, x: cw / 2, y: ch - pad, h: def.cellH * s, w: def.cellW * s * 0.8, time: now / 1000 });
      drawCharacter(ctx, { img, def, anim: a, t: tt, x: cw / 2, y: ch - pad - (au ? 14 * dpr : 0), scale: s, flip: o.flip, flash, tint: o.tint, variant: skin ? null : o.variant });
    };
    raf = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [id]);

  return <canvas ref={ref} className={className} style={{ width, height, display: 'block', ...style }} />;
}
