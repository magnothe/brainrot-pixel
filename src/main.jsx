import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/700.css';
import '@fontsource/silkscreen/400.css';
import digitsUrl from '@fontsource/silkscreen/files/silkscreen-latin-400-normal.woff2';
import './ui/theme.css';

// Na Pixelify Sans, alguns dígitos se confundem em tamanho pequeno (2/3/5 parecem 8). A família
// "BL Digits" cobre só 0–9 com os dígitos da Silkscreen e vem antes da Pixelify na pilha de fontes.
if (typeof FontFace !== 'undefined') {
  const digits = new FontFace('BL Digits', `url(${digitsUrl}) format('woff2')`, { unicodeRange: 'U+0030-0039' });
  digits.load().then((f) => document.fonts.add(f)).catch(() => {});
}
import { App } from './App.jsx';
import { initAudio, sfx } from './audio/audio.js';

initAudio();
// clique curtinho em qualquer botão do jogo
window.addEventListener('pointerdown', (e) => {
  if (e.target instanceof Element && e.target.closest('button, .bl-btn, .bl-tab, [role="button"]')) sfx('click');
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
