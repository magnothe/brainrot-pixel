import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { drawCorruptEyes, EYES } from './corruption.js';
import poseEyes from './poseEyes.json';

const { characters } = JSON.parse(readFileSync('public/assets/manifest.json', 'utf8'));

describe('olhos da versão corrompida', () => {
  it.each(Object.keys(characters))('%s tem olhos medidos no idle e em cada quadro das poses', (id) => {
    const { anims, missing, cellW, cellH } = characters[id];
    expect(EYES[id]).toBeDefined();
    const points = [...EYES[id].eyes];
    for (const pose of ['attack', 'ultimate', 'hurt', 'victory'].filter((p) => !missing.includes(p))) {
      expect(poseEyes[id]?.[pose], pose).toHaveLength(anims[pose].frames);
      points.push(...poseEyes[id][pose].flat());
    }
    for (const [x, y] of points) expect(x > 0 && x < cellW && y > 0 && y < cellH).toBe(true);
  });

  it.each([['idle', true], ['stun', false], ['death', false], ['summon', false]])('%s desenha olhos vermelhos: %s', (animName, draws) => {
    const def = characters.tralalero;
    const ctx = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), scale: vi.fn(), fillRect: vi.fn(), globalAlpha: 1 };
    // 'attack' tem olhos medidos, então não depende de ler os pixels da folha
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({ drawImage() {}, getImageData: () => ({ data: [] }) }) }),
    });
    drawCorruptEyes(ctx, { id: 'tralalero', img: {}, def, anim: def.anims.attack, animName, t: 0, x: 0, y: 0, scale: 1, flip: false, clock: 1 });
    vi.unstubAllGlobals();
    expect(ctx.fillRect.mock.calls.length > 0).toBe(draws);
  });
});
