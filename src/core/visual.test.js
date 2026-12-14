import { describe, it, expect } from 'vitest';
import { VISUAL_KEYS, VISUAL_PRESETS, presetOf, visualOf } from './visual.js';

describe('opções visuais', () => {
  it('save antigo continua como estava', () => {
    expect(presetOf(visualOf({ quality: 'high' }))).toBe('full');
    expect(presetOf(visualOf({ quality: 'low' }))).toBe('light');
    expect(presetOf(visualOf(undefined))).toBe('full');
  });

  it('minimalista desliga tudo e personalizar sai do modo pronto', () => {
    const v = visualOf({ quality: 'high', visual: VISUAL_PRESETS.minimal });
    expect(VISUAL_KEYS.some((k) => v[k])).toBe(false);
    expect(presetOf(v)).toBe('minimal');
    expect(presetOf({ ...v, numbers: true })).toBe(null);
  });
});
