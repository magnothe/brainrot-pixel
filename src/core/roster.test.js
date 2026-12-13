import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { countByRarity, isSummonable, rarityStars, summonablePool, validateRoster } from './roster.js';

const roster = JSON.parse(readFileSync(new URL('../../public/assets/roster.json', import.meta.url)));
const manifest = JSON.parse(readFileSync(new URL('../../public/assets/manifest.json', import.meta.url)));
const manifestIds = new Set(Object.keys(manifest.characters));

describe('roster', () => {
  it('estrelas por raridade', () => {
    expect(rarityStars('Comum')).toBe(1);
    expect(rarityStars('Mitico')).toBe(5);
    expect(() => rarityStars('Ultra')).toThrow();
  });

  it('distribuição de raridades bate com o documento', () => {
    expect(countByRarity(roster)).toMatchObject({ Mitico: 4, Lendario: 8, Epico: 12 });
  });

  it('pendentes não saem no gacha; parciais saem', () => {
    const pool = summonablePool(roster, manifestIds).map((e) => e.id);
    expect(pool).toEqual(expect.arrayContaining(['tralalero', 'tungtung', 'bombardiro', 'ta04']));
    expect(pool).toContain('lirili05');
    expect(pool).toContain('chimpanzini10');
    expect(pool).toContain('bananita11');
    expect(pool).toContain('a12');
    expect(pool).toContain('trulimero13');
    expect(pool).toContain('boneca14');
    expect(pool).toContain('bombombini15');
    expect(pool).toContain('frigo16');
    expect(pool).toContain('la17');
    expect(pool).toContain('glorbo18');
    expect(pool).toContain('burbaloni19');
    expect(pool).toContain('bobritto20');
    expect(pool).toContain('svinino21');
    expect(pool).toContain('orangutini22');
    expect(pool).toContain('rhino23');
    expect(pool).toContain('brri24');
    expect(pool).toContain('il25');
    expect(pool).toContain('blueberrinni26');
    expect(pool).toContain('girafa27');
    expect(pool).toContain('pot28');
    expect(pool).toContain('cocofanto29');
    expect(pool).toContain('tigrrullini30');
    expect(pool).toContain('graipussi31');
    expect(pool).toContain('spioniro32');
    expect(pool).toContain('zibra33');
    expect(pool).toContain('strawberrelli34');
    expect(pool).toContain('penguino35');
    expect(pool).toContain('chef36');
    expect(pool).toContain('tim37');
    expect(pool).toContain('noobini38');
    expect(pool).toContain('lionel39');
    expect(pool).toContain('avocadini40');
    expect(pool).toContain('pandaccini41');
    expect(pool).toContain('talpa42');
    expect(pool).toContain('torrtuginni43');
    expect(pool).toContain('salamino45');
    expect(pool).toContain('statutino46');
    expect(pool).toContain('gorillo47');
    expect(pool).toContain('pipi48');
    expect(pool).toContain('los49');
    expect(pool).toContain('brr06');
    expect(pool).toContain('ballerina07');
    expect(pool).toContain('cappuccino08');
    expect(pool).toContain('espressona09');
    expect(isSummonable({ id: 'x', sprites: 'parcial' })).toBe(true);
    expect(isSummonable({ id: 'x', sprites: 'parcial' }, manifestIds)).toBe(false);
  });

  it('validação não acusa erros de classe/raridade', () => {
    const issues = validateRoster(roster, manifest);
    expect(issues.filter((i) => i.includes('inválid'))).toEqual([]);
  });
});
