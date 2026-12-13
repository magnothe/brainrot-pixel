import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ANIM_NAMES, animDuration, fallbackTransform, frameAt, resolveAnim } from './anim.js';

const manifest = JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url)));
const bomb = manifest.characters.bombardiro;
const tral = manifest.characters.tralalero;

describe('animações', () => {
  it('todas as animações resolvem para todos os personagens, sem quebrar', () => {
    for (const def of Object.values(manifest.characters))
      for (const name of ANIM_NAMES) {
        const a = resolveAnim(def, name);
        expect(a.frames).toBeGreaterThan(0);
        expect(a.fps).toBeGreaterThan(0);
      }
  });

  it('summon e stun do Bombardiro usam fallback em código', () => {
    const s = resolveAnim(bomb, 'summon');
    expect(s.fallback).toBe(true);
    expect(s.effect).toBe('fadeRise');
    expect(s.row).toBe(bomb.anims.idle.row);
    expect(resolveAnim(bomb, 'stun').effect).toBe('sway');
    expect(resolveAnim(tral, 'summon').fallback).toBe(false);
  });

  it('fadeRise começa invisível e termina opaco', () => {
    const s = resolveAnim(bomb, 'summon');
    expect(fallbackTransform(s, 0).alpha).toBe(0);
    expect(fallbackTransform(s, animDuration(s)).alpha).toBe(1);
  });

  it('frameAt respeita loop e fim', () => {
    const atk = resolveAnim(tral, 'attack'); // 6 quadros a 12 fps
    expect(frameAt(atk, 0).frame).toBe(0);
    expect(frameAt(atk, 0.25).frame).toBe(3);
    expect(frameAt(atk, 10)).toEqual({ frame: 5, done: true });
    const idle = resolveAnim(tral, 'idle'); // 6 quadros a 6 fps
    expect(frameAt(idle, 1.0).frame).toBe(0);
    expect(frameAt(idle, 1.5).frame).toBe(3);
  });
});
