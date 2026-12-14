// Armas na tela: ícone, card, janelas de escolha e a aba da Bolsa. As regras ficam em core/weapons.js.
import { useState } from 'react';
import balance from '../../core/data/balance.json';
import { listOwned } from '../../core/heroes.js';
import {
  WEAPON_STATS, equipWeapon, findWeapon, sellWeakWeapons, sellWeapon, sortedWeapons, weaponBonus, weaponDef, weaponHolder, weaponLimit,
  weaponOf, weaponPrice,
} from '../../core/weapons.js';
import { sfx } from '../../audio/audio.js';
import { formatNumber, t } from '../../i18n/index.js';
import { Button, Panel, RarityTag } from '../kit.jsx';
import { HeroCard } from '../HeroCard.jsx';
import { Modal } from '../Modal.jsx';
import { WeaponIcon } from './WeaponIcon.jsx';
import './weapons.css';

export const weaponName = (kind) => t(`weapon.name.${kind}`);

/** ["+16% Ataque", ...] na ordem de sempre. */
export function bonusLines(w) {
  const b = weaponBonus(w);
  return WEAPON_STATS.filter((s) => b[s]).map((s) => `+${(b[s] * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% ${t(`weapon.stat.${s}`)}`);
}

const nameOf = (roster, id) => roster.find((h) => h.id === id)?.name ?? '';

function WeaponCard({ save, roster, w, selected, onClick }) {
  const holder = weaponHolder(save, w.id);
  return (
    <button
      type="button"
      className={`bl-bagslot bl-weapon bl-rarity--${weaponDef(w.kind).rarity} ${selected ? 'is-selected' : ''} ${holder ? 'is-held' : ''}`}
      onClick={onClick}
      title={bonusLines(w).join(' · ')}
    >
      <span className="bl-weapon__grade bl-num">{w.grade}</span>
      <WeaponIcon kind={w.kind} size={holder ? 50 : 62} />
      <span className="bl-bagslot__name">{weaponName(w.kind)}</span>
      {holder && <span className="bl-weapon__holder">{t('weapon.usedBy', { name: nameOf(roster, holder) })}</span>}
    </button>
  );
}

/** Escolher a arma de um herói. */
export function WeaponPickModal({ save, roster, hero, onChanged, toast, onClose }) {
  const current = weaponOf(save, hero.id);
  const list = sortedWeapons(save);
  const use = (w) => {
    if (!equipWeapon(save, hero.id, w?.id ?? null)) return;
    if (w) toast(t('weapon.equipped', { name: hero.name, weapon: weaponName(w.kind) }), 'good');
    sfx('claim');
    onChanged();
    onClose();
  };
  return (
    <Modal title={t('weapon.pickFor', { name: hero.name })} onClose={onClose} width={820}>
      <p className="bl-label" style={{ marginTop: 0 }}>{t('weapon.one')}</p>
      {list.length ? (
        <div className="bl-weapons__pick">
          {list.map((w) => (
            <WeaponCard key={w.id} save={save} roster={roster} w={w} selected={w === current} onClick={() => use(w)} />
          ))}
        </div>
      ) : (
        <p className="bl-weapons__empty">{t('weapon.empty')}</p>
      )}
      {current && (
        <Button variant="neutral" onClick={() => use(null)} style={{ marginTop: 10 }}>
          {t('weapon.takeOff')}
        </Button>
      )}
    </Modal>
  );
}

/** Escolher quem vai usar uma arma. */
function HeroPickModal({ save, roster, w, onPick, onClose }) {
  return (
    <Modal title={t('weapon.pickHero')} onClose={onClose} width={820}>
      <div className="bl-weapons__pick">
        {listOwned(save, roster, balance).map((i) => (
          <HeroCard
            key={i.hero.id} hero={i.hero} level={i.level} seals={i.seals} variant={i.variant} skin={i.skin} weapon={i.weapon?.kind} width={112}
            selected={i.weapon?.id === w.id} onClick={() => onPick(i.hero)}
          />
        ))}
      </div>
    </Modal>
  );
}

/** Aba "Armas" da Bolsa. */
export function WeaponsTab({ save, roster, onChanged, toast }) {
  const [sel, setSel] = useState(null);
  const [modal, setModal] = useState(null); // 'hero' | 'weak'
  const list = sortedWeapons(save);
  const cur = findWeapon(save, sel) ?? list[0];
  const holder = cur && weaponHolder(save, cur.id);

  const sold = (gold) => {
    toast(t('weapon.sold', { n: formatNumber(gold) }), 'good');
    sfx('buy');
    onChanged();
  };
  const sellWeak = () => {
    setModal(null);
    const r = sellWeakWeapons(save);
    if (r.n) sold(r.gold);
    else toast(t('weapon.nothing'));
  };
  const give = (hero) => {
    equipWeapon(save, hero.id, cur.id);
    toast(t('weapon.equipped', { name: hero.name, weapon: weaponName(cur.kind) }), 'good');
    sfx('claim');
    setModal(null);
    onChanged();
  };

  return (
    <div className="bl-heroes">
      <Panel tight className="bl-bag__list">
        <div className="bl-weapons">
          <div className="bl-weapons__head">
            <span>{t('weapon.count', { n: list.length, max: weaponLimit(save) })}</span>
            <Button small variant="neutral" disabled={!list.length} onClick={() => setModal('weak')}>
              {t('weapon.sellWeak')}
            </Button>
          </div>
          {list.length ? (
            <div className="bl-bag__grid">
              {list.map((w) => (
                <WeaponCard key={w.id} save={save} roster={roster} w={w} selected={w === cur} onClick={() => setSel(w.id)} />
              ))}
            </div>
          ) : (
            <p className="bl-weapons__empty">{t('weapon.empty')}</p>
          )}
        </div>
      </Panel>
      <Panel tight className="bl-heroes__detail">
        {cur && (
          <div className="bl-bagdetail">
            <div className={`bl-bagdetail__icon bl-rarity--${weaponDef(cur.kind).rarity}`}>
              <WeaponIcon kind={cur.kind} size={120} />
            </div>
            <div className="bl-detail__name">{weaponName(cur.kind)}</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <RarityTag rarity={weaponDef(cur.kind).rarity} />
              <b className="bl-num" style={{ marginLeft: 'auto' }}>
                {t('weapon.grade', { n: cur.grade })}/10
              </b>
            </div>
            <div className="bl-bagdetail__src">
              <b>{t('weapon.bonus')}</b>
              <ul>
                {bonusLines(cur).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
            <p className="bl-bagdetail__desc">{holder ? t('weapon.usedBy', { name: nameOf(roster, holder) }) : t('weapon.free')}</p>
            <p className="bl-label">{t('weapon.one')}</p>
            <div className="bl-weapons__actions">
              <Button variant="primary" onClick={() => setModal('hero')}>
                {t('weapon.equipOn')}
              </Button>
              {holder ? (
                <Button
                  variant="neutral"
                  onClick={() => {
                    equipWeapon(save, holder, null);
                    onChanged();
                  }}
                >
                  {t('weapon.takeOff')}
                </Button>
              ) : (
                <Button variant="danger" onClick={() => sold(sellWeapon(save, cur.id))}>
                  {t('weapon.sell', { n: formatNumber(weaponPrice(cur)) })}
                </Button>
              )}
            </div>
          </div>
        )}
      </Panel>
      {modal === 'hero' && cur && <HeroPickModal save={save} roster={roster} w={cur} onPick={give} onClose={() => setModal(null)} />}
      {modal === 'weak' && (
        <Modal title={t('weapon.sellWeak')} onClose={() => setModal(null)} width={480}>
          <p style={{ marginTop: 0 }}>{t('weapon.sellWeakAsk')}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <Button variant="neutral" onClick={() => setModal(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={sellWeak}>
              {t('weapon.sellYes')}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
