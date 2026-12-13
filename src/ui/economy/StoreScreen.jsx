// Loja Premium (Robux) e compras com gemas. As regras ficam em core/store.js; o pagamento, em storage/payments.js.
import { useEffect, useState } from 'react';
import balance from '../../core/data/balance.json';
import { STORE, buyWithGems, cardReady, claimCard, ensureStore, gemOffers, grantRobux, robuxOffers, turboLeft } from '../../core/store.js';
import { funds } from '../../core/wallet.js';
import { PAYMENTS_ARE_TEST, purchase } from '../../storage/payments.js';
import { sfx } from '../../audio/audio.js';
import { formatNumber, t } from '../../i18n/index.js';
import { Button, CurrencyChip, Panel } from '../kit.jsx';
import { Modal } from '../Modal.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { ScreenFrame, currentDay } from './EconomyScreens.jsx';
import './store.css';

const TABS = ['offers', 'gems', 'boost'];
const GRANT_ICON = { gems: 'gem', gold: 'coin', freeSummons: 'pizza' };

export function formatTurbo(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

function GrantList({ grant }) {
  if (!grant) return null;
  const rows = [
    ...['gems', 'gold', 'freeSummons'].filter((k) => grant[k]).map((k) => [GRANT_ICON[k], grant[k], t(`store.grant.${k}`)]),
    ...Object.entries(grant.items ?? {}).map(([id, n]) => ['scroll', n, t(`item.${id}`)]),
  ];
  return (
    <ul className="bl-store__grant">
      {rows.map(([icon, n, label]) => (
        <li key={label}>
          <PixelIcon name={icon} size={18} /> <b className="bl-num">{formatNumber(n)}</b> {label}
        </li>
      ))}
    </ul>
  );
}

function RobuxPrice({ n }) {
  return (
    <>
      <PixelIcon name="robux" size={20} />
      <span className="bl-num">{formatNumber(n)}</span>
    </>
  );
}

export function StoreScreen({ save, tab: firstTab = 'offers', onChange, toast, onClose }) {
  const [tab, setTab] = useState(firstTab);
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = ensureStore(save);
  const day = currentDay(now);
  const done = (msg) => {
    toast(msg, 'good');
    sfx('buy');
    onChange();
    setNow(Date.now());
  };

  const pay = async () => {
    const p = confirm;
    setBusy(true);
    const r = await purchase(p);
    setBusy(false);
    setConfirm(null);
    if (!r.ok) return;
    const got = grantRobux(save, p.id, r.receiptId);
    if (got.ok) done(t('store.thanks', { name: t(`store.${p.id}`) }));
  };
  const spend = (p) => {
    const r = buyWithGems(save, p.id, balance, Date.now());
    if (r.ok) done(t('store.thanks', { name: t(`store.${p.id}`) }));
    else {
      toast(t('need.gems', { n: formatNumber(r.missing) }));
      setTab('gems');
    }
  };
  const card = () => {
    const g = claimCard(save, day);
    if (g) done(t('shop.freeGot', { n: g }));
  };

  return (
    <ScreenFrame
      title={t('store.title')}
      tabs={TABS}
      tabPrefix="store.tab"
      tab={tab}
      onTab={setTab}
      onClose={onClose}
      right={
        <>
          <CurrencyChip icon="coin" value={funds(save, 'gold', balance)} />
          <CurrencyChip icon="gem" value={funds(save, 'gems', balance)} />
        </>
      }
    >
      <Panel tight className="bl-store">
        {tab === 'offers' && (
          <div className="bl-store__offers">
            {robuxOffers(save, 'offers').map((p) => (
              <div key={p.id} className={`bl-store__big is-${p.id} ${p.owned ? 'is-owned' : ''}`}>
                <div className="bl-store__bigart">
                  <PixelIcon name={p.icon} size={88} />
                </div>
                <div className="bl-store__bigbody">
                  <b className="bl-store__name">{t(`store.${p.id}`)}</b>
                  <p>{t(`store.${p.id}.desc`, { n: p.card?.gemsPerDay, days: p.card?.days })}</p>
                  <GrantList grant={p.grant} />
                  {p.card && s.card.daysLeft > 0 && (
                    <Button small variant="primary" onClick={card} disabled={!cardReady(save, day)}>
                      {cardReady(save, day) ? t('store.cardClaim', { n: p.card.gemsPerDay }) : t('store.cardDone')} · {t('store.cardLeft', { n: s.card.daysLeft })}
                    </Button>
                  )}
                </div>
                <Button variant="danger" className="bl-store__robux" disabled={p.owned} onClick={() => setConfirm(p)}>
                  {p.owned ? t('store.owned') : <RobuxPrice n={p.robux} />}
                </Button>
              </div>
            ))}
          </div>
        )}

        {tab === 'gems' && (
          <div className="bl-store__packs">
            {robuxOffers(save, 'gems').map((p, i) => (
              <div key={p.id} className={`bl-store__pack is-tier${i + 1}`}>
                {p.double && <span className="bl-store__double">{t('store.double')}</span>}
                <div className="bl-store__gemart">
                  <PixelIcon name="gem" size={56 + i * 14} />
                </div>
                <b className="bl-store__amount bl-num">{formatNumber(p.grant.gems * (p.double ? 2 : 1))}</b>
                <span className="bl-label">
                  {p.double ? t('store.afterDouble', { n: formatNumber(p.grant.gems) }) : t('store.grant.gems')}
                </span>
                <Button variant="danger" className="bl-store__robux" onClick={() => setConfirm(p)}>
                  <RobuxPrice n={p.robux} />
                </Button>
              </div>
            ))}
          </div>
        )}

        {tab === 'boost' && (
          <div className="bl-store__packs is-boost">
            {gemOffers(save, balance).map((p) => (
              <div key={p.id} className={`bl-store__pack ${p.turboMinutes ? 'is-turbo' : ''}`}>
                <div className="bl-store__gemart">
                  <PixelIcon name={p.icon} size={72} palette={p.icon === 'scroll' ? { P: '#f3d9f7', p: '#b77fd0', l: '#6a2a9a' } : undefined} />
                </div>
                <b className="bl-store__name">{t(`store.${p.id}`)}</b>
                <span className="bl-label">
                  {p.turboMinutes
                    ? turboLeft(save, now) > 0
                      ? t('store.turboOn', { time: formatTurbo(turboLeft(save, now)) })
                      : t('store.turbo.desc', { n: p.turboMinutes })
                    : t('store.forGems')}
                </span>
                <Button variant="primary" onClick={() => spend(p)} className={`bl-store__robux ${p.ok ? '' : 'is-poor'}`}>
                  <PixelIcon name="gem" size={20} />
                  <span className="bl-num">{formatNumber(p.gems)}</span>
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="bl-label bl-store__note">{t(tab === 'boost' ? 'store.noteGems' : PAYMENTS_ARE_TEST ? 'store.noteTest' : 'store.noteRobux')}</div>
      </Panel>

      {confirm && (
        <Modal title={t('store.confirmTitle')} onClose={() => !busy && setConfirm(null)} width={480}>
          <div className="bl-store__confirm">
            <PixelIcon name={confirm.icon} size={72} />
            <b className="bl-store__name">{t(`store.${confirm.id}`)}</b>
            <span className="bl-store__confirmprice">
              <RobuxPrice n={confirm.robux} />
            </span>
            {PAYMENTS_ARE_TEST && <p>{t('store.testBuy')}</p>}
            <div className="bl-seg">
              <Button variant="neutral" disabled={busy} onClick={() => setConfirm(null)}>
                {t('common.cancel')}
              </Button>
              <Button variant="primary" disabled={busy} onClick={pay}>
                {t('store.buy')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </ScreenFrame>
  );
}

/** Faltou gema ou ouro: diz quanto falta, como ganhar jogando e o menor pacote que resolve. */
export function NeedMoreModal({ currency, missing, save, onStore, onClose }) {
  const pick =
    currency === 'gems'
      ? robuxOffers(save, 'gems').find((p) => p.grant.gems * (p.double ? 2 : 1) >= missing) ?? robuxOffers(save, 'gems').at(-1)
      : STORE.gems.filter((p) => p.grant?.gold).find((p) => p.grant.gold >= missing) ?? STORE.gems.filter((p) => p.grant?.gold).at(-1);
  return (
    <Modal title={t('need.title')} onClose={onClose} width={500}>
      <div className="bl-store__confirm">
        <PixelIcon name={currency === 'gems' ? 'gem' : 'coin'} size={72} />
        <b className="bl-store__name">{t(`need.${currency}`, { n: formatNumber(missing) })}</b>
        <p>{t(`need.${currency}.free`)}</p>
        <div className="bl-seg">
          <Button variant="neutral" onClick={onClose}>
            {t('need.later')}
          </Button>
          <Button variant="primary" onClick={() => onStore(currency === 'gems' ? 'gems' : 'boost')}>
            {t(`store.${pick.id}`)} ·{' '}
            {pick.robux ? <RobuxPrice n={pick.robux} /> : (<><PixelIcon name="gem" size={18} /> <span className="bl-num">{formatNumber(pick.gems)}</span></>)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
