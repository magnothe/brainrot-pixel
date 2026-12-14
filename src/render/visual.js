// Opções visuais em vigor, lidas a cada quadro pelos desenhos (canvas) e pelos cards.
import { VISUAL_PRESETS } from '../core/visual.js';

export const visual = { ...VISUAL_PRESETS.full };

export function setVisual(next) {
  Object.assign(visual, next);
  document.documentElement.classList.toggle('bl-calm', !visual.motion);
}
