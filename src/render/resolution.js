// Resolução de desenho: o palco de 1280×720 é ampliado por CSS, então um canvas desenhado nesse tamanho
// fica borrado em tela grande. Aqui sai quantos pixels de verdade valem 1 pixel do palco.
export const STAGE_W = 1280;
export const STAGE_H = 720;
const MAX = 2.5; // acima disso não se vê diferença e pesa no celular

export function stageScale() {
  return Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
}

export function pixelRatio() {
  return Math.min(MAX, Math.max(1, stageScale() * (window.devicePixelRatio || 1)));
}
