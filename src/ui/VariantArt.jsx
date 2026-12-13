// Retrato (imagem estática) com o acabamento de uma variante, desenhado num canvas.
import { useEffect, useRef } from 'react';
import { drawVariantSparkles, variantFrame } from '../render/variants.js';
import { t } from '../i18n/index.js';

const images = new Map();
function loadImage(src) {
  if (!images.has(src))
    images.set(
      src,
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      }),
    );
  return images.get(src);
}

/** Igual a um <img>, mas recolorido na variante (com estrelinhas fixas). */
export function VariantImg({ src, variant, className, style }) {
  const ref = useRef(null);
  useEffect(() => {
    let alive = true;
    loadImage(src)
      .then((img) => {
        const c = ref.current;
        if (!alive || !c) return;
        const vf = variantFrame(img, 0, 0, img.naturalWidth, img.naturalHeight, variant);
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, c.width, c.height);
        if (!vf) {
          ctx.drawImage(img, 0, 0);
          return;
        }
        ctx.drawImage(vf.canvas, 0, 0);
        drawVariantSparkles(ctx, variant, vf.sparkles, 0, 0, 1, 1.2);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [src, variant]);
  return <canvas ref={ref} className={`${className ?? ''} bl-vimg bl-vimg--${variant}`} style={style} />;
}

/** Selo com o nome da variante (não aparece para Normal). */
export function VariantTag({ variant, className = '' }) {
  if (!variant || variant === 'normal') return null;
  return <span className={`bl-vtag bl-vtag--${variant} ${className}`}>{t(`variant.${variant}`)}</span>;
}
