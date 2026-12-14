// Bolsa (inventário), Loja e Missões diárias.
import { funds } from '../../core/wallet.js';
import { useEffect, useState } from 'react';
import balance from '../../core/data/balance.json';
import { ITEM_TABS, bagList, eatItem, itemDef } from '../../core/items.js';
import {
  allMissionsState, buyOffer, claimAllBonus, claimFreeGems, claimMission, dayKey, ensureShop, missionList, msToNextDay, shopOffers,
} from '../../core/daily.js';
import { sfx } from '../../audio/audio.js';
import { formatNumber, t } from '../../i18n/index.js';
import { Bar, Button, CurrencyChip, Panel, RarityTag, TitleBand } from '../kit.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { WeaponsTab } from '../weapons/WeaponView.jsx';
import '../heroes/heroes.css';
import './economy.css';

/** Relógio que atualiza a cada 30 s (para o "renova em"). */
function useNow(every = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(id);
  }, [every]);
  return now;
}

function resetIn(now) {
  const ms = msToNextDay(now, new Date(now).getTimezoneOffset());
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return t('daily.resetIn', { time: h ? `${h} h ${m} min` : `${m} min` });
}

export function ScreenFrame({ title, tabs, tabPrefix = 'bag.tab', tab, onTab, right, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="bl-screen bl-tablecloth" style={{ zIndex: 45 }}>
      <div className="bl-screen__head">
        <Panel tight style={{ flex: 1 }} bodyStyle={{ padding: '0 14px 0', display: 'flex', alignItems: 'flex-end', gap: 14 }}>
          <div style={{ flex: `0 0 ${tabs?.length > 6 ? 230 : 260}px`, alignSelf: 'stretch' }}>
            <TitleBand>{title}</TitleBand>
          </div>
          {tabs && (
            <div className={`bl-tabs ${tabs.length > 6 ? 'is-many' : ''}`} style={{ marginTop: 8 }}>
              {tabs.map((id) => (
                <button key={id} type="button" className={`bl-tab ${tab === id ? 'is-active' : ''}`} onClick={() => onTab(id)}>
                  {t(`${tabPrefix}.${id}`)}
                </button>
              ))}
            </div>
          )}
          <div style={{ marginLeft: 'auto', alignSelf: 'center', display: 'flex', gap: 8, alignItems: 'center' }}>{right}</div>
        </Panel>
        <Button variant="danger" onClick={onClose} aria-label={t('common.close')} style={{ minHeight: 52 }}>
          ×
        </Button>
      </div>
      {children}
    </div>
  );
}

function ItemIcon({ def, size }) {
  return <PixelIcon name={def.icon} size={size} palette={def.palette} />;
}

// ------------------------------------------------------------ Bolsa

export function BagScreen({ save, roster, onChange, toast, onClose, onOpenHeroes }) {
  const [tab, setTab] = useState('all');
  const [sel, setSel] = useState(null);
  const [, bump] = useState(0);
  const list = tab === 'weapons' ? [] : bagList(save, tab, balance);
  const cur = list.find((x) => x.def.id === sel) ?? list.find((x) => x.qty > 0) ?? list[0];

  const use = () => {
    if (!cur) return;
    if (cur.def.use === 'heroes') onOpenHeroes();
    else if (cur.def.use === 'eat' && eatItem(save, cur.def.id)) {
      toast(t('bag.ate'), 'good');
      sfx('heal');
      onChange();
      bump((x) => x + 1);
    }
  };

  return (
    <ScreenFrame
      title={t('menu.bag')}
      tabs={[...ITEM_TABS, 'weapons']}
      tab={tab}
      onTab={setTab}
      onClose={onClose}
      right={
        <>
          <CurrencyChip icon="coin" value={funds(save, 'gold', balance)} />
          <CurrencyChip icon="gem" value={funds(save, 'gems', balance)} />
          <CurrencyChip icon="brainCoin" value={funds(save, 'brainCoins', balance)} />
        </>
      }
    >
      {tab === 'weapons' ? (
        <WeaponsTab
          save={save}
          roster={roster}
          toast={toast}
          onChanged={() => {
            onChange();
            bump((x) => x + 1);
          }}
        />
      ) : (
      <div className="bl-heroes">
        <Panel tight className="bl-bag__list">
          <div className="bl-bag__grid">
            {list.map(({ def, qty }) => (
              <button
                key={def.id}
                type="button"
                className={`bl-bagslot bl-rarity--${def.rarity} ${qty ? '' : 'is-empty'} ${cur?.def.id === def.id ? 'is-selected' : ''}`}
                onClick={() => setSel(def.id)}
                title={t(`item.${def.id}`)}
              >
                <ItemIcon def={def} size={60} />
                <span className="bl-bagslot__qty bl-num">×{formatNumber(qty)}</span>
                <span className="bl-bagslot__name">{t(`itemShort.${def.id}`)}</span>
              </button>
            ))}
          </div>
        </Panel>
        <Panel tight className="bl-heroes__detail">
          {cur && (
            <div className="bl-bagdetail">
              <div className={`bl-bagdetail__icon bl-rarity--${cur.def.rarity}`}>
                <ItemIcon def={cur.def} size={120} />
              </div>
              <div className="bl-detail__name">{t(`item.${cur.def.id}`)}</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <RarityTag rarity={cur.def.rarity} />
                <span className="bl-label">{t(`bag.type.${cur.def.type}`)}</span>
                <span className="bl-num" style={{ marginLeft: 'auto' }}>
                  ×{formatNumber(cur.qty)}
                </span>
              </div>
              <p className="bl-bagdetail__desc">{t(`item.desc.${cur.def.id}`)}</p>
              <div className="bl-bagdetail__src">
                <b>{t('bag.where')}</b>
                <ul>
                  {cur.def.sources.map((s) => (
                    <li key={s}>{t(`item.src.${s}`)}</li>
                  ))}
                </ul>
              </div>
              <div style={{ marginTop: 'auto' }}>
                {cur.def.use ? (
                  <Button variant="primary" onClick={use} disabled={!cur.qty} style={{ width: '100%' }}>
                    {cur.def.use === 'heroes' ? t('bag.useHeroes') : t('bag.eat')}
                  </Button>
                ) : (
                  <Button variant="neutral" locked style={{ width: '100%' }}>
                    {t('common.soon')}
                  </Button>
                )}
              </div>
            </div>
          )}
        </Panel>
      </div>
      )}
    </ScreenFrame>
  );
}

// ------------------------------------------------------------ Loja

export function ShopScreen({ save, data, onChange, toast, onStore, onClose }) {
  const now = useNow();
  const [, bump] = useState(0);
  const day = currentDay(now);
  const shop = ensureShop(save, day);
  const offers = shopOffers(save, data.roster, day, balance);

  const buy = (o) => {
    const r = buyOffer(save, o.id, data.roster, day, balance, Date.now());
    if (!r.ok) {
      toast(t(`shop.reason.${r.reason}`));
      return;
    }
    if (r.got.heroId) {
      const name = data.roster.find((h) => h.id === r.got.heroId)?.name;
      toast(r.got.seal ? t('shop.gotSeal', { name, n: r.got.seal }) : t('shop.gotHero', { name }), 'good');
    } else toast(t('shop.got', { name: t(`item.${r.got.item}`) }), 'good');
    sfx('buy');
    onChange();
    bump((x) => x + 1);
  };

  const free = () => {
    const g = claimFreeGems(save, day, balance);
    if (g) {
      toast(t('shop.freeGot', { n: g }), 'good');
      sfx('claim');
      onChange();
      bump((x) => x + 1);
    }
  };

  return (
    <ScreenFrame
      title={t('menu.shop')}
      onClose={onClose}
      right={
        <>
          <span className="bl-label">{resetIn(now)}</span>
          <Button small variant="primary" onClick={onStore}>
            <PixelIcon name="gem" size={18} /> {t('store.title')}
          </Button>
          <CurrencyChip icon="coin" value={funds(save, 'gold', balance)} />
          <CurrencyChip icon="brainCoin" value={funds(save, 'brainCoins', balance)} />
        </>
      }
    >
      <div className="bl-heroes">
        <div className="bl-heroes__left">
          <Panel tight className="bl-shop__free">
            <div className="bl-shop__freebody">
              <PixelIcon name="gem" size={56} />
              <div style={{ flex: 1 }}>
                <b className="bl-shop__freetitle">{t('shop.freeTitle')}</b>
                <div className="bl-label">{t('shop.freeDesc', { n: balance.shop.freeGems })}</div>
              </div>
              <Button variant="primary" onClick={free} disabled={shop.freeClaimed} className={shop.freeClaimed ? '' : 'is-hint'}>
                {shop.freeClaimed ? t('shop.freeDone') : t('shop.freeClaim', { n: balance.shop.freeGems })}
              </Button>
            </div>
          </Panel>
          <Panel tight className="bl-shop__offers">
            <div className="bl-shop__grid">
              {offers.map((o) => (
                <div key={o.id} className={`bl-offer ${o.seal ? 'is-seal' : ''} ${o.left <= 0 ? 'is-soldout' : ''}`}>
                  <div className="bl-offer__art">
                    {o.seal ? (
                      <SpriteView id={o.hero.id} anim="idle" width={150} height={110} fallbackHero={o.hero} />
                    ) : (
                      <PixelIcon name={itemIcon(o.item)} palette={itemPalette(o.item)} size={72} />
                    )}
                    {o.seal && <span className="bl-offer__tag">{t('shop.featured')}</span>}
                  </div>
                  <div className="bl-offer__name">
                    {o.seal ? t('shop.sealOf', { name: o.hero.name }) : t(`item.${o.item}`)}
                  </div>
                  {o.seal && (
                    <div className="bl-label bl-offer__sub">
                      {t('shop.sealNow', { n: save.heroes[o.hero.id]?.seals ?? 0, max: balance.gacha.maxSeals })}
                    </div>
                  )}
                  <div className="bl-offer__left bl-label">{t('shop.left', { n: o.left, max: o.limit })}</div>
                  <Button variant="primary" small onClick={() => buy(o)} disabled={!o.ok} className="bl-offer__buy">
                    <PixelIcon name={o.currency === 'gold' ? 'coin' : 'brainCoin'} size={18} />
                    <span className="bl-num">{formatNumber(o.price)}</span>
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
        </div>
        <Panel tight className="bl-heroes__detail">
          <div className="bl-shop__info">
            <PixelIcon name="brainCoin" size={88} />
            <b className="bl-detail__name">{t('item.brainCoins')}</b>
            <span className="bl-num bl-shop__coins">{formatNumber(funds(save, 'brainCoins', balance))}</span>
            <p>{t('shop.coinsHow')}</p>
            <ul>
              <li>{t('shop.coinsSrc1')}</li>
              <li>{t('shop.coinsSrc2')}</li>
            </ul>
            <p className="bl-label">{t('shop.noRealMoney')}</p>
          </div>
        </Panel>
      </div>
    </ScreenFrame>
  );
}

const itemIcon = (id) => itemDef(id)?.icon ?? 'chest';
const itemPalette = (id) => itemDef(id)?.palette ?? {};

export function currentDay(now = Date.now()) {
  return dayKey(now, new Date(now).getTimezoneOffset());
}

// ------------------------------------------------------------ Missões

const MISSION_ICON = { waves: 'swords', summon: 'pizza', levelUp: 'scroll', story: 'flag', idle: 'chest' };

export function MissionsScreen({ save, onChange, toast, onClose }) {
  const now = useNow();
  const [, bump] = useState(0);
  const day = currentDay(now);
  const list = missionList(save, day, balance);
  const all = allMissionsState(save, day, balance);

  const claim = (m) => {
    const g = claimMission(save, m.id, day, balance);
    if (g) {
      toast(t('missions.got', { n: g }), 'good');
      sfx('claim');
      onChange();
      bump((x) => x + 1);
    }
  };
  const claimAll = () => {
    const b = claimAllBonus(save, day, balance);
    if (b) {
      toast(t('missions.bonusGot', { n: b.gems }), 'good');
      sfx('win');
      onChange();
      bump((x) => x + 1);
    }
  };

  return (
    <ScreenFrame title={t('menu.missions')} onClose={onClose} right={<span className="bl-label">{resetIn(now)}</span>}>
      <div className="bl-missions">
        <Panel tight className="bl-missions__list">
          {list.map((m) => (
            <div key={m.id} className={`bl-mission ${m.claimed ? 'is-claimed' : ''} ${m.claimable ? 'is-ready' : ''}`}>
              <span className="bl-mission__icon">
                <PixelIcon name={MISSION_ICON[m.id] ?? 'star'} size={40} />
              </span>
              <div className="bl-mission__body">
                <b>{t(`missions.${m.id}`, { n: m.goal })}</b>
                <div className="bl-mission__bar">
                  <Bar value={m.progress} max={m.goal} color={m.done ? 'var(--basil)' : 'var(--aqua)'} low={-1} />
                  <span className="bl-num">
                    {m.progress}/{m.goal}
                  </span>
                </div>
              </div>
              <span className="bl-mission__reward">
                <PixelIcon name="gem" size={22} />
                <span className="bl-num">{m.gems}</span>
              </span>
              {m.claimed ? (
                <span className="bl-mission__done">✓</span>
              ) : (
                <Button variant="primary" small disabled={!m.claimable} onClick={() => claim(m)}>
                  {t('missions.claim')}
                </Button>
              )}
            </div>
          ))}
        </Panel>
        <Panel tight className="bl-missions__bonus">
          <div className="bl-missions__bonusbody">
            <PixelIcon name="chest" size={96} className={all.ready ? 'bl-missions__chest is-ready' : 'bl-missions__chest'} />
            <b>{t('missions.bonusTitle')}</b>
            <div className="bl-mission__bar" style={{ width: '100%' }}>
              <Bar value={all.count} max={all.total} color="#ffd23a" low={-1} />
              <span className="bl-num">
                {all.count}/{all.total}
              </span>
            </div>
            <div className="bl-rewards">
              <span className="bl-reward">
                <PixelIcon name="gem" size={18} />
                <span className="bl-num">{balance.missions.allDone.gems}</span>
              </span>
              {Object.entries(balance.missions.allDone.items).map(([id, n]) => (
                <span key={id} className="bl-reward">
                  <PixelIcon name={itemIcon(id)} palette={itemPalette(id)} size={18} />
                  <span>{t(`itemShort.${id}`)}</span>
                  {n > 1 && <span className="bl-num">×{n}</span>}
                </span>
              ))}
            </div>
            <Button variant="primary" disabled={!all.ready} onClick={claimAll}>
              {all.claimed ? t('missions.bonusDone') : t('missions.claim')}
            </Button>
            <p className="bl-label">{t('missions.total')}</p>
          </div>
        </Panel>
      </div>
    </ScreenFrame>
  );
}
