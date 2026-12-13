// Palco de 1280×720 escalado com min(scaleX, scaleY); a toalha xadrez preenche as sobras.
import { useEffect, useState } from 'react';
import { t } from '../i18n/index.js';

export const STAGE_W = 1280;
export const STAGE_H = 720;

/** Tela cheia + trava na horizontal (quando o navegador deixa). */
export async function enterFullscreen() {
  try {
    const el = document.documentElement;
    if (!document.fullscreenElement) await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.());
    await screen.orientation?.lock?.('landscape');
  } catch {
    /* iOS e alguns navegadores não deixam: segue sem */
  }
}

export function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

function computeScale() {
  return Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
}

export function Stage({ children }) {
  const [scale, setScale] = useState(computeScale);
  useEffect(() => {
    const onResize = () => setScale(computeScale());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return (
    <div className="bl-viewport bl-tablecloth">
      <div
        className="bl-stage"
        style={{ transform: `scale(${scale}) translate(-50%, -50%)` }}
      >
        {children}
      </div>
      <div className="bl-rotate">
        <div className="bl-rotate__phone" />
        <div className="bl-rotate__title bl-outline">{t('rotate.title')}</div>
        <div className="bl-rotate__text">{t('rotate.text')}</div>
        {document.fullscreenEnabled && (
          <button type="button" className="bl-btn bl-btn--primary" onClick={enterFullscreen}>
            {t('rotate.fullscreen')}
          </button>
        )}
      </div>
    </div>
  );
}
