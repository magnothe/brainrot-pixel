// Tela de Heróis: time (3 times salvos, 4 vagas, arrastar), grade com filtros, detalhe, evolução e coleção.
import { funds, isInfinite } from '../../core/wallet.js';
import { useEffect, useRef, useState } from 'react';
import balance from '../../core/data/balance.json';
import {
  SLOT_KEYS, SORTS, assignSlot, clearSlot, firstFreeSlot, heroInfo, heroXpToNext, levelUp, levelUpQuote,
  bestTeam, listOwned, maxLevel, scrollCount, setActiveTeam, teamCount, teamPowerOf,
} from '../../core/heroes.js';
import { CLASSES, RARITIES, hasSprite } from '../../core/roster.js';
import { heroSkills } from '../../core/skills.js';
import { sellBlock, sellHero, sellPrice, wasSold } from '../../core/sell.js';
import { ANIM_NAMES } from '../../render/anim.js';
import { sfx } from '../../audio/audio.js';
import { equipSkin, heroSkins, ownedSkins, wornSkin } from '../../core/skins.js';
import { VARIANT_IDS, ensureVariants, equipVariant, variantMult } from '../../core/variants.js';
import { formatNumber, t } from '../../i18n/index.js';
import { Bar, Button, Panel, RarityStars, RarityTag, TitleBand } from '../kit.jsx';
import { HeroCard } from '../HeroCard.jsx';
import { Modal } from '../Modal.jsx';
import { ItemIcon, PixelIcon } from '../PixelIcon.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { WeaponIcon } from '../weapons/WeaponIcon.jsx';
import { WeaponPickModal, bonusLines, weaponName } from '../weapons/WeaponView.jsx';
import './heroes.css';

// formação na tela: trás à esquerda, frente à direita (como na arena)
const FORMATION = [
  { slot: 2, row: 0, col: 0 },
  { slot: 0, row: 0, col: 1 },
  { slot: 3, row: 1, col: 0 },
  { slot: 1, row: 1, col: 1 },
];

/**
 * @param {object} p
 * @param {object} p.save
 * @param {{roster:object[], manifest:object, manifestIds:Set<string>}} p.data
 * @param {() => void} p.onChange salvar + atualizar a batalha
 * @param {(text:string, kind?:string) => void} p.toast
 * @param {() => void} p.onClose
 */
export function HeroesScreen({ save, data, onChange, toast, onStore, onClose }) {
  const [tab, setTab] = useState('team');
  const [teamIdx, setTeamIdx] = useState(save.activeTeam);
  const [selected, setSelected] = useState(save.teams[save.activeTeam].slots.find(Boolean) ?? null);
  const [filters, setFilters] = useState({ search: '', cls: '', rarity: '', sort: 'power' });
  const [placing, setPlacing] = useState(null); // heroId esperando o toque numa vaga
  const [modal, setModal] = useState(null); // 'evolve' | 'details' | 'weapon' | 'sell'
  const [drag, setDrag] = useState(null); // { id, from, x, y, active }
  const [, bump] = useState(0);
  const rootRef = useRef(null);
  const { roster } = data;
  const slots = save.teams[teamIdx].slots;
  const lookOf = (id) => wornSkin(save.heroes[id]) ?? id; // com a skin, se estiver usando

  const changed = () => {
    onChange();
    bump((x) => x + 1);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      if (modal) setModal(null);
      else if (placing) setPlacing(null);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, placing, onClose]);

  // ---------- arrastar (pointer events: funciona com mouse e toque)
  const toStage = (clientX, clientY) => {
    const stage = rootRef.current?.closest('.bl-stage');
    const r = stage.getBoundingClientRect();
    const k = r.width / 1280;
    return { x: (clientX - r.left) / k, y: (clientY - r.top) / k };
  };

  const startDrag = (e, id, from = null) => {
    if (e.button != null && e.button !== 0) return;
    const p = toStage(e.clientX, e.clientY);
    const d = { id, from, sx: e.clientX, sy: e.clientY, x: p.x, y: p.y, active: false };
    const move = (ev) => {
      const moved = Math.hypot(ev.clientX - d.sx, ev.clientY - d.sy) > 8;
      if (!d.active && !moved) return;
      d.active = true;
      const q = toStage(ev.clientX, ev.clientY);
      setDrag({ ...d, x: q.x, y: q.y });
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setDrag(null);
      if (!d.active) {
        onHeroTap(id, from);
        return;
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const slotEl = el?.closest('[data-slot]');
      if (slotEl) dropOnSlot(Number(slotEl.dataset.slot), id);
      else if (from != null && el?.closest('.bl-heroes__grid')) removeFrom(from);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const dropOnSlot = (slot, id) => {
    if (assignSlot(save, teamIdx, slot, id)) {
      setSelected(id);
      setPlacing(null);
      changed();
    }
  };

  const removeFrom = (slot) => {
    if (clearSlot(save, teamIdx, slot)) changed();
    else toast(t('heroes.cantEmpty'));
  };

  const onHeroTap = (id) => {
    setSelected(id);
  };

  const onSlotTap = (slot) => {
    if (placing) {
      dropOnSlot(slot, placing);
      return;
    }
    if (slots[slot]) setSelected(slots[slot]);
  };

  const addToTeam = (id) => {
    const free = firstFreeSlot(save, teamIdx);
    if (free >= 0) dropOnSlot(free, id);
    else {
      setPlacing(id);
      toast(t('heroes.pickSlot'));
    }
  };

  const makeBest = () => {
    if (bestTeam(save, roster, teamIdx, balance)) {
      setPlacing(null);
      changed();
      toast(t('heroes.bestDone'), 'good');
    } else toast(t('heroes.bestAlready'));
  };

  const useTeam = () => {
    if (setActiveTeam(save, teamIdx)) {
      changed();
      toast(t('heroes.teamActive', { n: teamIdx + 1 }), 'good');
    } else toast(t('heroes.teamEmpty'));
  };

  const list = listOwned(save, roster, balance, {
    search: filters.search,
    cls: filters.cls || null,
    rarity: filters.rarity || null,
    sort: filters.sort,
  });
  const selHero = selected ? roster.find((h) => h.id === selected) : null;
  const inTeamSlot = selected ? slots.indexOf(selected) : -1;

  return (
    <div className="bl-screen bl-tablecloth" ref={rootRef} style={{ zIndex: 45 }}>
      <div className="bl-screen__head">
        <Panel tight style={{ flex: 1 }} bodyStyle={{ padding: '0 14px 0', display: 'flex', alignItems: 'flex-end', gap: 14 }}>
          <div style={{ flex: '0 0 300px', alignSelf: 'stretch' }}>
            <TitleBand>{t('menu.heroes')}</TitleBand>
          </div>
          <div className="bl-tabs" style={{ marginTop: 8 }}>
            {['team', 'collection'].map((id) => (
              <button key={id} type="button" className={`bl-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
                {t(`heroes.tab.${id}`)}
              </button>
            ))}
          </div>
          <span className="bl-label" style={{ marginLeft: 'auto', alignSelf: 'center' }}>
            {t('heroes.owned', { n: Object.keys(save.heroes).length, total: roster.length })}
          </span>
        </Panel>
        <Button variant="danger" onClick={onClose} aria-label={t('common.close')} style={{ minHeight: 52 }}>
          ×
        </Button>
      </div>

      <div className="bl-heroes">
        {tab === 'team' ? (
          <div className="bl-heroes__left">
            <Panel tight className="bl-heroes__team">
              <div className="bl-heroes__teamhead">
                <div className="bl-tabs">
                  {[0, 1, 2].map((i) => (
                    <button key={i} type="button" className={`bl-tab bl-tab--small ${teamIdx === i ? 'is-active' : ''}`} onClick={() => setTeamIdx(i)}>
                      {t('heroes.team', { n: i + 1 })}
                      {save.activeTeam === i && <span className="bl-heroes__dot" title={t('heroes.active')} />}
                    </button>
                  ))}
                </div>
                {save.activeTeam === teamIdx ? (
                  <span className="bl-heroes__active">{t('heroes.active')}</span>
                ) : (
                  <Button small variant="primary" onClick={useTeam}>
                    {t('heroes.useTeam')}
                  </Button>
                )}
              </div>
              <div className="bl-heroes__formation">
                <div className="bl-heroes__colhead">
                  <span>{t('heroes.back')}</span>
                  <span>{t('heroes.front')}</span>
                </div>
                <div className="bl-heroes__slots">
                  {FORMATION.map(({ slot }) => {
                    const id = slots[slot];
                    const hero = id ? roster.find((h) => h.id === id) : null;
                    return (
                      <div
                        key={slot}
                        data-slot={slot}
                        className={`bl-slot ${placing ? 'is-target' : ''} ${id && id === selected ? 'is-selected' : ''}`}
                        onPointerDown={(e) => (hero ? startDrag(e, id, slot) : null)}
                        onClick={() => !hero && onSlotTap(slot)}
                        onPointerUp={() => placing && onSlotTap(slot)}
                      >
                        <span className="bl-slot__label">{t(`heroes.slot.${SLOT_KEYS[slot]}`)}</span>
                        {hero ? (
                          <div className="bl-slot__hero">
                            <SpriteView id={lookOf(hero.id)} anim="idle" width={92} height={78} fallbackHero={hero} variant={save.heroes[id]?.variant} />
                            <div className="bl-slot__name">{hero.name}</div>
                            <div className="bl-slot__lv bl-num">{t('common.level', { n: save.heroes[id]?.level ?? 1 })}</div>
                          </div>
                        ) : (
                          <span className="bl-slot__empty">+</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="bl-heroes__power">
                <span>{t('heroes.teamPower')}</span>
                <b className="bl-num">{formatNumber(teamPowerOf(save, roster, teamIdx, balance))}</b>
                <Button small variant="primary" onClick={makeBest}>
                  {t('heroes.best')}
                </Button>
                <span className="bl-label">{t('heroes.dragHint')}</span>
              </div>
            </Panel>

            <Panel tight className="bl-heroes__list">
              <div className="bl-heroes__filters">
                <input
                  className="bl-input"
                  placeholder={t('heroes.search')}
                  value={filters.search}
                  onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                />
                <select className="bl-input" value={filters.cls} onChange={(e) => setFilters({ ...filters, cls: e.target.value })}>
                  <option value="">{t('heroes.allClasses')}</option>
                  {CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {t(`class.${c}`)}
                    </option>
                  ))}
                </select>
                <select className="bl-input" value={filters.rarity} onChange={(e) => setFilters({ ...filters, rarity: e.target.value })}>
                  <option value="">{t('heroes.allRarities')}</option>
                  {RARITIES.map((r) => (
                    <option key={r} value={r}>
                      {t(`rarity.${r}`)}
                    </option>
                  ))}
                </select>
                <select className="bl-input" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
                  {SORTS.map((s) => (
                    <option key={s} value={s}>
                      {t(`heroes.sort.${s}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bl-heroes__grid">
                {list.map(({ hero, level, seals, skin, weapon, power: pw }) => (
                  <div key={hero.id} className="bl-heroes__cell" onPointerDown={(e) => startDrag(e, hero.id)}>
                    <HeroCard hero={hero} level={level} seals={seals} variant={save.heroes[hero.id]?.variant} skin={skin} weapon={weapon?.kind} width={118} selected={hero.id === selected} />
                    {slots.includes(hero.id) && <span className="bl-heroes__inteam">{t('heroes.inTeam')}</span>}
                    <span className="bl-heroes__pw bl-num">{formatNumber(pw)}</span>
                  </div>
                ))}
                {list.length === 0 && <p className="bl-label">{t('heroes.none')}</p>}
              </div>
            </Panel>
          </div>
        ) : (
          <CollectionGrid save={save} roster={roster} manifestIds={data.manifestIds} selected={selected} onSelect={setSelected} />
        )}

        <Panel tight className="bl-heroes__detail">
          {selHero ? (
            <Detail
              save={save}
              hero={selHero}
              inTeamSlot={tab === 'team' ? inTeamSlot : -1}
              showTeamButtons={tab === 'team'}
              onRemove={() => removeFrom(inTeamSlot)}
              onAdd={() => addToTeam(selHero.id)}
              onEvolve={() => setModal('evolve')}
              onDetails={() => setModal('details')}
              onWeapon={() => setModal('weapon')}
              onSell={() => {
                const why = sellBlock(save, selHero.id, balance);
                if (why) toast(t(`sell.no.${why}`, { n: balance.sell.minKeep }));
                else setModal('sell');
              }}
              onStore={onStore}
              onChanged={changed}
            />
          ) : (
            <p className="bl-label" style={{ padding: 20 }}>
              {t('heroes.pick')}
            </p>
          )}
        </Panel>
      </div>

      {drag?.active && (
        <div className="bl-drag" style={{ left: drag.x, top: drag.y }}>
          <SpriteView id={lookOf(drag.id)} anim="walk" width={110} height={96} />
        </div>
      )}

      {modal === 'evolve' && selHero && save.heroes[selHero.id] && (
        <EvolveModal save={save} hero={selHero} onClose={() => setModal(null)} onChanged={changed} toast={toast} onStore={onStore} />
      )}
      {modal === 'weapon' && selHero && save.heroes[selHero.id] && (
        <WeaponPickModal save={save} roster={roster} hero={selHero} onChanged={changed} toast={toast} onClose={() => setModal(null)} />
      )}
      {modal === 'details' && selHero && <DetailsModal save={save} hero={selHero} onClose={() => setModal(null)} />}
      {modal === 'sell' && selHero && save.heroes[selHero.id] && (
        <SellModal
          save={save}
          hero={selHero}
          onClose={() => setModal(null)}
          onSold={(gems) => {
            setModal(null);
            setSelected(null);
            sfx('buy');
            toast(t('sell.done', { name: selHero.name, n: formatNumber(gems) }), 'good');
            changed();
          }}
          toast={toast}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------ detalhe

/** Linha com as 5 variantes: as que o jogador tem podem ser equipadas. */
function VariantRow({ save, hero, current, onChanged }) {
  const owned = ensureVariants(save.heroes[hero.id]);
  return (
    <div className="bl-detail__variants" title={t('variant.hint')}>
      <span>{t('variant.title')}</span>
      {VARIANT_IDS.map((v) => {
        const has = !!owned.variants[v];
        const mult = variantMult(v, balance);
        return (
          <button
            key={v}
            type="button"
            disabled={!has}
            className={`bl-vswatch bl-vswatch--${v} ${current === v ? 'is-on' : ''} ${has ? '' : 'is-locked'}`}
            title={`${t(`variant.${v}`)} · ${t('variant.mult', { n: mult })}${has ? '' : ' · ?'}`}
            onClick={() => {
              if (current !== v && equipVariant(save, hero.id, v)) onChanged?.();
            }}
          >
            {has ? '' : '?'}
          </button>
        );
      })}
      <b className="bl-num">×{variantMult(current, balance)}</b>
    </div>
  );
}

/** Arma e skin do herói: um toque troca. */
function GearRow({ save, hero, info, onWeapon, onStore, onChanged }) {
  const w = info.weapon;
  const skins = heroSkins(hero.id);
  const mine = skins.filter((s) => ownedSkins(save)[s.id]);
  // original → cada skin comprada → original
  const order = [null, ...mine.map((s) => s.id)];
  const next = order[(order.indexOf(info.skin) + 1) % order.length];
  return (
    <div className="bl-gear">
      <button type="button" className={`bl-gear__btn ${skins.length ? '' : 'is-single'}`} onClick={onWeapon} title={w ? bonusLines(w).join(' · ') : t('weapon.one')}>
        {w ? <WeaponIcon kind={w.kind} size={36} /> : <PixelIcon name="swords" size={28} />}
        <span>
          {w ? weaponName(w.kind) : t('weapon.none')}
          <small>{w ? `${t('weapon.grade', { n: w.grade })} · ${t('weapon.change')}` : t('weapon.equip')}</small>
        </span>
      </button>
      {skins.length > 0 && (
        <button
          type="button"
          className="bl-gear__btn"
          onClick={() => {
            if (!mine.length) onStore('skins');
            else if (equipSkin(save, hero.id, next)) onChanged();
          }}
        >
          <PixelIcon name="star" size={28} />
          <span>
            {info.skin || !mine.length ? t(`store.${info.skin ?? skins[0].id}`) : t('skin.original')}
            <small>{!mine.length ? t('skin.store') : `${t('skin.title')} · ${t(next ? 'skin.use' : 'skin.takeOff')}`}</small>
          </span>
        </button>
      )}
    </div>
  );
}

function Detail({ save, hero, inTeamSlot, showTeamButtons, onRemove, onAdd, onEvolve, onDetails, onWeapon, onSell, onStore, onChanged }) {
  const [anim, setAnim] = useState('idle');
  const info = heroInfo(save, hero, balance);
  const look = info.skin ?? hero.id;
  const skills = heroSkills(hero.id);
  const owned = info.owned;
  const ready = hasSprite(hero);
  const maxLv = maxLevel(owned, balance);
  useEffect(() => setAnim('idle'), [hero.id]);

  return (
    <div className="bl-detail">
      <div className={`bl-detail__stage bl-rarity--${hero.rarity}`}>
        {ready ? (
          <SpriteView key={`${look}-${anim}`} id={look} anim={anim} width="100%" height={150} then={anim === 'summon' ? 'idle' : null} restartDelay={0.5} variant={owned ? info.variant : null} />
        ) : (
          <SpriteView id={hero.id} fallbackHero={hero} width="100%" height={150} />
        )}
        {!owned && <span className="bl-detail__notowned">{t(wasSold(save, hero.id) ? 'sell.soldTag' : 'heroes.notOwned')}</span>}
      </div>
      {ready && (
        <div className="bl-detail__anims">
          {ANIM_NAMES.map((a) => (
            <button key={a} type="button" className={`bl-chipbtn ${anim === a ? 'is-on' : ''}`} onClick={() => setAnim(a)}>
              {t(`anim.${a}`)}
            </button>
          ))}
        </div>
      )}
      <div className="bl-detail__title">
        <div className="bl-detail__name">{hero.name}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <RarityStars rarity={hero.rarity} size={14} />
          <RarityTag rarity={hero.rarity} />
          <span className="bl-label">{t(`class.${hero.class}`)}</span>
        </div>
      </div>
      {owned && (
        <div className="bl-detail__level">
          <span className="bl-num">
            {t('common.level', { n: info.level })}/{maxLv}
          </span>
          <Bar value={owned.xp ?? 0} max={info.level >= maxLv ? 1 : heroXpToNext(info.level, balance)} color="var(--aqua)" low={-1} />
        </div>
      )}
      {owned && <GearRow save={save} hero={hero} info={info} onWeapon={onWeapon} onStore={onStore} onChanged={onChanged} />}
      <div className="bl-detail__stats">
        {[
          ['HP', info.stats.hp],
          ['ATK', info.stats.atk],
          ['DEF', info.stats.def],
          ['VEL', info.stats.spd],
        ].map(([k, v]) => (
          <div key={k} className="bl-stat-row">
            <span>{k}</span>
            <b className="bl-num">{formatNumber(v)}</b>
          </div>
        ))}
        <div className="bl-stat-row is-power">
          <span>{t('heroes.power')}</span>
          <b className="bl-num">{formatNumber(info.power)}</b>
        </div>
      </div>
      <div className="bl-detail__seals" title={t('heroes.sealsHint')}>
        <span>{t('heroes.seals')}</span>
        {Array.from({ length: balance.seals.max }, (_, i) => (
          <span key={i} className={`bl-seal ${i < info.seals ? 'is-on' : ''}`} />
        ))}
        <b className="bl-num">+{info.seals}</b>
      </div>
      {owned && <VariantRow save={save} hero={hero} current={info.variant} onChanged={onChanged} />}
      <div className="bl-detail__skill">
        <b>
          {t('summon.passive')}: {skills.passive.name}
        </b>
        <span>{skills.passive.desc}</span>
      </div>
      <div className="bl-detail__skill">
        <b>
          {t('summon.special')}: {skills.special.name}
        </b>
        <span>{skills.special.desc}</span>
      </div>
      <div className="bl-detail__actions">
        {showTeamButtons && owned && (inTeamSlot >= 0 ? (
          <Button small variant="danger" onClick={onRemove}>
            {t('btn.remove')}
          </Button>
        ) : (
          <Button small variant="danger" onClick={onAdd} style={{ '--c': 'var(--terracotta)', '--cd': 'var(--terracotta-dark)' }}>
            {t('heroes.add')}
          </Button>
        ))}
        {owned && (
          <Button small variant="primary" onClick={onEvolve}>
            {t('btn.evolve')}
          </Button>
        )}
        <Button small variant="neutral" onClick={onDetails}>
          {t('btn.details')}
        </Button>
        {owned && !wasSold(save, hero.id) && (
          <Button small variant="neutral" className="bl-detail__sell" onClick={onSell} title={t('sell.hint')}>
            <PixelIcon name="gem" size={16} />
            <span className="bl-num">{formatNumber(sellPrice(hero, balance, owned))}</span>
          </Button>
        )}
      </div>
      {owned && wasSold(save, hero.id) && <p className="bl-label bl-detail__soldonce">{t('sell.no.soldBefore')}</p>}
    </div>
  );
}

// ------------------------------------------------------------ evoluir

const SCROLL_IDS_UI = ['scroll_s', 'scroll_m', 'scroll_l'];

function EvolveModal({ save, hero, onClose, onChanged, toast, onStore }) {
  const [, bump] = useState(0);
  const owned = save.heroes[hero.id];
  const info = heroInfo(save, hero, balance);
  const maxLv = maxLevel(owned, balance);
  const atMax = owned.level >= maxLv;
  const next = atMax ? null : heroInfo({ ...save, heroes: { ...save.heroes, [hero.id]: { ...owned, level: owned.level + 1 } } }, hero, balance);
  const q = levelUpQuote(save, hero.id, balance);

  const doLevel = (times) => {
    const r = levelUp(save, hero.id, balance, times);
    if (r.levels) {
      toast(t('heroes.leveled', { name: hero.name, n: save.heroes[hero.id].level }), 'good');
      sfx('levelUp');
      onChanged();
      bump((x) => x + 1);
    } else if (r.reason) toast(t(`heroes.reason.${r.reason}`));
  };

  return (
    <Modal title={t('heroes.evolveTitle')} onClose={onClose} width={620}>
      <div className="bl-evolve">
        <div className="bl-evolve__hero">
          <SpriteView id={info.skin ?? hero.id} anim={atMax ? 'victory' : 'idle'} width={170} height={150} />
          <div className="bl-detail__name" style={{ fontSize: 22 }}>
            {hero.name}
          </div>
        </div>
        <div className="bl-evolve__body">
          <div className="bl-evolve__lv">
            <span className="bl-num">{t('common.level', { n: owned.level })}</span>
            {!atMax && (
              <>
                <span className="bl-evolve__arrow">→</span>
                <span className="bl-num is-next">{t('common.level', { n: owned.level + 1 })}</span>
              </>
            )}
          </div>
          {next && (
            <div className="bl-evolve__stats">
              {['hp', 'atk', 'def'].map((k) => (
                <div key={k} className="bl-stat-row">
                  <span>{k.toUpperCase()}</span>
                  <b className="bl-num">{formatNumber(info.stats[k])}</b>
                  <span className="bl-num is-up">+{formatNumber(next.stats[k] - info.stats[k])}</span>
                </div>
              ))}
              <div className="bl-stat-row is-power">
                <span>{t('heroes.power')}</span>
                <b className="bl-num">{formatNumber(info.power)}</b>
                <span className="bl-num is-up">+{formatNumber(next.power - info.power)}</span>
              </div>
            </div>
          )}
          {atMax ? (
            <div className="bl-evolve__max">
              <b>{t('heroes.maxLevel')}</b>
              <span className="bl-label">{t('heroes.awakenSoon', { n: balance.awaken.newMax })}</span>
            </div>
          ) : (
            <>
              <div className="bl-evolve__cost">
                <span className="bl-label">{t('heroes.cost')}</span>
                <span className={`bl-evolve__price ${funds(save, 'gold', balance) < q.gold ? 'is-short' : ''}`}>
                  <PixelIcon name="coin" size={20} />
                  <b className="bl-num">{formatNumber(q.gold)}</b>
                </span>
                <span className={`bl-evolve__price ${q.reason === 'noScrolls' ? 'is-short' : ''}`}>
                  <PixelIcon name="scroll" size={20} />
                  <b className="bl-num">{formatNumber(q.xpNeed)} XP</b>
                </span>
              </div>
              <div className="bl-evolve__inv">
                {SCROLL_IDS_UI.map((id) => (
                  <span key={id} className="bl-evolve__scroll">
                    <ItemIcon id={id} size={18} />
                    <span>
                      {t(`item.${id}`)} <span className="bl-num">({balance.level.scrolls[id]} XP)</span>
                    </span>
                    <b className="bl-num">×{formatNumber(scrollCount(save.inventory, id, balance))}</b>
                    {q.plan?.use[id] && !isInfinite('scrolls', balance) ? <span className="bl-num is-use">−{q.plan.use[id]}</span> : null}
                  </span>
                ))}
              </div>
              {!q.ok && (
                <div className="bl-evolve__warn">
                  {q.reason === 'noGold' ? t('need.gold', { n: formatNumber(q.gold - funds(save, 'gold', balance)) }) : t(`heroes.reason.${q.reason}`)}{' '}
                  <Button small variant="primary" onClick={() => onStore(q.reason === 'noGold' ? 'gold' : 'boost')}>
                    {t('need.get')}
                  </Button>
                </div>
              )}
              <div className="bl-evolve__buttons">
                <Button variant="primary" disabled={!q.ok} onClick={() => doLevel(1)}>
                  <span className="bl-num">+1</span>
                </Button>
                <Button variant="primary" disabled={!q.ok} onClick={() => doLevel(5)}>
                  <span className="bl-num">+5</span>
                </Button>
                <Button variant="neutral" disabled={!q.ok} onClick={() => doLevel(maxLv)}>
                  {t('heroes.plusMax')}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ detalhes

function DetailsModal({ save, hero, onClose }) {
  const info = heroInfo(save, hero, balance);
  const base = balance.classes[hero.class];
  const rm = balance.rarityMult[hero.rarity];
  const lm = 1 + balance.level.growthPerLevel * (info.level - 1);
  const sm = 1 + balance.seals.growthPerSeal * info.seals;
  const row = (k, b, withSeal) => (
    <tr key={k}>
      <td>{k.toUpperCase()}</td>
      <td className="bl-num">{b}</td>
      <td className="bl-num">×{rm}</td>
      <td className="bl-num">×{lm.toFixed(2)}</td>
      <td className="bl-num">{withSeal ? `×${sm.toFixed(2)}` : '—'}</td>
      <td className="bl-num">
        <b>{formatNumber(info.stats[k])}</b>
      </td>
    </tr>
  );
  return (
    <Modal title={hero.name} onClose={onClose} width={640}>
      <p style={{ marginTop: 0 }}>
        <b>{t(`class.${hero.class}`)}</b> — {t(`classDesc.${hero.class}`)}
      </p>
      <table className="bl-odds bl-breakdown">
        <thead>
          <tr>
            <th />
            <th>{t('heroes.bd.base')}</th>
            <th>{t(`rarity.${hero.rarity}`)}</th>
            <th className="bl-num">{t('common.level', { n: info.level })}</th>
            <th>{t('heroes.bd.seals', { n: info.seals })}</th>
            <th>{t('heroes.bd.total')}</th>
          </tr>
        </thead>
        <tbody>
          {row('hp', base.hp, true)}
          {row('atk', base.atk, true)}
          {row('def', base.def, false)}
          <tr>
            <td>VEL</td>
            <td className="bl-num">{base.spd}</td>
            <td colSpan={3} />
            <td className="bl-num">
              <b>{formatNumber(info.stats.spd)}</b>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="bl-label">
        {t('heroes.bd.extra', { crit: Math.round(info.stats.crit * 100), range: t(`heroes.range.${base.range}`) })}
        {info.weapon && ` · ${weaponName(info.weapon.kind)}: ${bonusLines(info.weapon).join(', ')}`}
        {info.owned && ` · ${t('heroes.bd.copies', { n: info.owned.copies ?? 1 })}`}
      </p>
    </Modal>
  );
}

// ------------------------------------------------------------ vender

function SellModal({ save, hero, onClose, onSold, toast }) {
  const owned = save.heroes[hero.id];
  const price = sellPrice(hero, balance, owned);
  const vx = balance.sell.variantMult?.[owned.variant] ?? 1;
  const confirm = () => {
    const r = sellHero(save, hero, balance);
    if (r.ok) onSold(r.gems);
    else {
      toast(t(`sell.no.${r.reason}`, { n: balance.sell.minKeep }));
      onClose();
    }
  };
  return (
    <Modal title={t('sell.title')} onClose={onClose} width={520}>
      <div className="bl-sell">
        <SpriteView id={wornSkin(owned) ?? hero.id} anim="idle" width={140} height={120} variant={owned.variant} />
        <div className="bl-sell__body">
          <div className="bl-detail__name" style={{ fontSize: 20 }}>
            {hero.name}
          </div>
          <div className="bl-sell__price">
            <PixelIcon name="gem" size={24} />
            <b className="bl-num">+{formatNumber(price)}</b>
            {vx > 1 && <span className="bl-label">{t('sell.variant', { name: t(`variant.${owned.variant}`), x: vx })}</span>}
          </div>
          <p className="bl-label">{t('sell.warn', { lv: owned.level, seals: owned.seals ?? 0 })}</p>
          <p className="bl-label">{t('sell.once')}</p>
        </div>
      </div>
      <div className="bl-sell__buttons">
        <Button variant="neutral" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button variant="danger" onClick={confirm}>
          {t('sell.confirm', { n: formatNumber(price) })}
        </Button>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------ coleção

function CollectionGrid({ save, roster, manifestIds, selected, onSelect }) {
  const sorted = [...roster].sort((a, b) => a.num - b.num);
  return (
    <Panel tight className="bl-heroes__left bl-heroes__collection">
      <div className="bl-heroes__colgrid">
        {sorted.map((h) => {
          const owned = !!save.heroes[h.id];
          const sold = !owned && wasSold(save, h.id); // já teve: aparece, com a marca de vendido
          const pending = !hasSprite(h) || !manifestIds.has(h.id);
          return (
            <div key={h.id} className="bl-heroes__cell" onClick={() => onSelect(h.id)}>
              <HeroCard hero={h} width={112} locked={!owned && !sold && !pending} selected={h.id === selected} level={owned ? save.heroes[h.id].level : undefined} variant={owned ? save.heroes[h.id].variant : undefined} skin={wornSkin(save.heroes[h.id])} />
              <span className="bl-heroes__num bl-num">#{h.num}</span>
              {sold && <span className="bl-heroes__inteam bl-heroes__sold">{t('sell.soldTag')}</span>}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
