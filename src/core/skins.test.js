import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { balance, hero, manifest, roster } from './testUtils.js';
import { createBattle } from './battle.js';
import { heroInfo } from './heroes.js';
import { activeTeamSpecs, createNewSave } from './save.js';
import { SKINS, buySkin, dailySkins, equipSkin, isDailySkin, promoRobux, skinDef, skinPrice, wornSkin } from './skins.js';
import { grantRobux, robuxOffers } from './store.js';

const fresh = () => {
  const s = createNewSave(balance, 0, 1);
  for (const k of SKINS) s.heroes[k.hero] ??= { level: 1, seals: 0, copies: 1 };
  return s;
};

describe('skins', () => {
  it('toda skin tem herói, preço e arte na web', () => {
    for (const s of SKINS) {
      expect(hero(s.hero), s.id).toBeTruthy();
      expect(s.robux).toBeGreaterThan(0);
      expect(skinPrice(s).price).toBeGreaterThan(0);
      const def = manifest.skins[s.id];
      expect(Object.keys(def.anims)).toEqual(expect.arrayContaining(Object.keys(manifest.characters[s.hero].anims)));
      for (const f of [def.sheet, def.portrait, def.art]) expect(existsSync(new URL(`../../public/assets/${f}`, import.meta.url)), f).toBe(true);
      expect(manifest.characters[s.id]).toBeUndefined(); // skin não é personagem: não pode sair na invocação
    }
  });

  it('compra com moeda do jogo: cobra, entrega uma vez e já veste', () => {
    const s = fresh();
    const { coin, price } = skinPrice(skinDef('skin_tungtung'));
    s.wallet[coin] = price - 1;
    expect(buySkin(s, 'skin_tungtung', balance)).toEqual({ ok: false, reason: 'noFunds', coin, missing: 1 });
    s.wallet[coin] = price;
    expect(buySkin(s, 'skin_tungtung', balance).ok).toBe(true);
    expect(s.wallet[coin]).toBe(0);
    expect(wornSkin(s.heroes.tungtung)).toBe('skin_tungtung');
    expect(buySkin(s, 'skin_tungtung', balance).ok).toBe(false);
    expect(grantRobux(s, 'skin_tungtung', 'r').reason).toBe('owned');
  });

  it('compra com Robux só para quem tem o herói', () => {
    const s = fresh();
    delete s.heroes.brr06;
    expect(grantRobux(s, 'skin_brr', 'a')).toEqual({ ok: false, reason: 'noHero' });
    expect(grantRobux(s, 'skin_tralalero', 'b').ok).toBe(true);
    expect(robuxOffers(s, 'skins').filter((p) => p.owned && !p.promo).map((p) => p.id)).toEqual(['skin_tralalero']);
  });

  it('todo dia 2 skins com 40% de desconto, as mesmas para todos', () => {
    expect(dailySkins(10)).toHaveLength(2);
    expect(dailySkins(10)).toEqual(dailySkins(10));
    expect(dailySkins(10)).not.toEqual(dailySkins(11));
    const seen = new Set();
    for (let d = 0; d < 10; d++) dailySkins(d).forEach((id) => seen.add(id));
    expect(seen.size).toBe(SKINS.length); // todas passam pela oferta
    expect(promoRobux({ robux: 299 })).toBe(179);
    expect(promoRobux({ robux: 199 })).toBe(119);
  });

  it('oferta do dia: preço menor em moeda do jogo e em Robux, só no dia certo', () => {
    const day = [...Array(10).keys()].find((d) => isDailySkin('skin_tungtung', d));
    const other = [...Array(10).keys()].find((d) => !isDailySkin('skin_tungtung', d));
    const s = fresh();
    const { coin, price } = skinPrice(skinDef('skin_tungtung'));
    s.wallet[coin] = Math.floor(price * 0.6);
    expect(buySkin(s, 'skin_tungtung', balance, other).ok).toBe(false);
    expect(buySkin(s, 'skin_tungtung', balance, day).ok).toBe(true);
    expect(s.wallet[coin]).toBe(0);
    const s2 = fresh();
    expect(grantRobux(s2, 'skin_tungtung_promo', 'a', 0, other).reason).toBe('promoOver');
    expect(grantRobux(s2, 'skin_tungtung_promo', 'b', 0, day).ok).toBe(true);
    expect(wornSkin(s2.heroes.tungtung)).toBe('skin_tungtung');
    expect(robuxOffers(s2, 'skins').find((p) => p.id === 'skin_tungtung').owned).toBe(true);
  });

  it('muda só o visual: aparece na luta e não mexe na força', () => {
    const s = fresh();
    const before = heroInfo(s, hero('tungtung'), balance).power;
    grantRobux(s, 'skin_tungtung', 'a');
    expect(heroInfo(s, hero('tungtung'), balance).power).toBe(before);
    const look = () => createBattle({ players: activeTeamSpecs(s, roster), enemies: [], seed: 1, balance }).units.find((u) => u.heroId === 'tungtung').look;
    expect(look()).toBe('skin_tungtung');
    expect(equipSkin(s, 'tungtung', null)).toBe(true);
    expect(look()).toBe('tungtung');
    expect(equipSkin(s, 'tungtung', 'skin_tralalero')).toBe(false);
  });
});
