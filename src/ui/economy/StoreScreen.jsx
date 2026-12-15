// Loja Premium (Robux) e compras com gemas. As regras ficam em core/store.js; o pagamento, em storage/payments.js.
import { useEffect, useState } from 'react';
import balance from '../../core/data/balance.json';
import { buyWithGems, cardReady, claimCard, ensureStore, gemOffers, grantRobux, offerSaving, robuxOffers, turboLeft } from '../../core/store.js';
import { funds } from '../../core/wallet.js';
import { SKIN_PROMO, buySkin, equipSkin, isDailySkin, skinDef, skinPrice, wornSkin } from '../../core/skins.js';
import { DAY } from '../../core/daily.js';
import { canPurchase, purchase } from '../../storage/payments.js';
import { sfx } from '../../audio/audio.js';
import { formatNumber, t } from '../../i18n/index.js';
import { heroInfo } from '../../core/heroes.js';
import { variantMult } from '../../core/variants.js';
import { Button, CurrencyChip, Panel, RarityTag } from '../kit.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { VariantTag } from '../VariantArt.jsx';
import { Modal } from '../Modal.jsx';
import { ItemIcon, PixelIcon } from '../PixelIcon.jsx';
import { ScreenFrame, currentDay } from './EconomyScreens.jsx';
import './store.css';

const TABS = ['vip', 'offers', 'combos', 'skins', 'heroes', 'gems', 'gold', 'boost'];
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
    ...Object.entries(grant.items ?? {}).map(([id, n]) => [id, n, t(`item.${id}`), true]),
  ];
  return (
    <ul className="bl-store__grant">
      {rows.map(([icon, n, label, item]) => (
        <li key={label}>
          {item ? <ItemIcon id={icon} size={18} /> : <PixelIcon name={icon} size={18} />} <b className="bl-num">{formatNumber(n)}</b> {label}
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

/** Desconto de verdade: o valor riscado é quanto custaria comprar tudo separado na própria loja. */
function Saving({ p }) {
  const s = !p.owned && offerSaving(p, balance);
  if (!s) return null;
  return (
    <span className="bl-store__saving">
      <span className="bl-store__worth">
        {t('store.worth')} <PixelIcon name="robux" size={14} />
        <s className="bl-num">{formatNumber(s.value)}</s>
      </span>
      <span className="bl-store__off bl-num">-{s.pct}%</span>
    </span>
  );
}

/** Personagem à venda: o jogador vê exatamente o que leva (nada de sorteio). */
function HeroOffer({ p, hero, onBuy }) {
  const { variant, level } = p.hero;
  const info = heroInfo({ heroes: { [hero.id]: { level, seals: 0, variant } } }, hero, balance);
  return (
    <div className={`bl-store__pack bl-store__hero bl-rarity--${hero.rarity} is-${variant}`}>
      <VariantTag variant={variant} className="bl-store__vtag" />
      <SpriteView id={hero.id} anim="idle" variant={variant} width="100%" height={220} />
      <b className="bl-store__name">{hero.name}</b>
      <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <RarityTag rarity={hero.rarity} />
        <span className="bl-num">{t('common.level', { n: level })}</span>
      </span>
      <span className="bl-label">
        {t('store.heroDesc', { class: t(`class.${hero.class}`), mult: String(variantMult(variant, balance)).replace('.', ',') })}
      </span>
      <span className="bl-store__power">
        {t('heroes.power')} <b className="bl-num">{formatNumber(info.power)}</b>
      </span>
      <Button variant="danger" className="bl-store__robux" disabled={p.owned} onClick={onBuy}>
        {p.owned ? t('store.owned') : <RobuxPrice n={p.robux} />}
      </Button>
    </div>
  );
}

/** Skin à venda: por Robux ou por moeda do jogo. Comprada, dá para vestir e tirar aqui mesmo. */
function SkinOffer({ p, save, hero, onBuy, onSpend, onWear }) {
  const own = save.heroes[hero.id];
  const { coin, price: full } = skinPrice(skinDef(p.skinId));
  const price = p.promo ? Math.floor(full * SKIN_PROMO) : full;
  const worn = wornSkin(own) === p.skinId;
  return (
    <div className={`bl-store__pack bl-store__hero bl-store__skin bl-rarity--${hero.rarity} ${p.promo ? 'is-promo' : ''}`}>
      {p.promo && !p.owned && <span className="bl-store__double">{t('skin.dailyTag')}</span>}
      <SpriteView id={p.skinId} anim="idle" width="100%" height="100%" />
      <div className="bl-store__skinbody">
        <b className="bl-store__name">{t(`store.${p.skinId}`)}</b>
        <span className="bl-label">{hero.name}</span>
        {p.promo && own && <Saving p={p} />}
        {p.owned ? (
          <Button variant={worn ? 'neutral' : 'primary'} className="bl-store__robux" disabled={!own} onClick={() => onWear(worn ? null : p.skinId)}>
            {t(worn ? 'skin.takeOff' : 'skin.use')}
          </Button>
        ) : own ? (
          <>
            <Button variant="danger" className="bl-store__robux" onClick={onBuy}>
              <RobuxPrice n={p.robux} />
            </Button>
            <span className="bl-label">{t('skin.or')}</span>
            <Button variant="primary" className={`bl-store__robux ${funds(save, coin, balance) < price ? 'is-poor' : ''}`} onClick={onSpend}>
              <PixelIcon name={coin === 'gems' ? 'gem' : 'coin'} size={20} />
              <span className="bl-num">{formatNumber(price)}</span>
            </Button>
          </>
        ) : (
          <span className="bl-store__skinlock">{t('skin.needHero')}</span>
        )}
      </div>
    </div>
  );
}

/** Combos: vários itens juntos, com o desconto de verdade em destaque. */
function CombosTab({ offers, onBuy }) {
  const best = offers.reduce((a, p) => ((offerSaving(p, balance)?.pct ?? 0) > (offerSaving(a, balance)?.pct ?? 0) ? p : a), offers[0]);
  return (
    <div className="bl-store__offers is-combos">
      {offers.map((p) => (
        <div key={p.id} className={`bl-store__big is-${p.id}`}>
          {p === best && <span className="bl-store__double">{t('store.bestDeal')}</span>}
          <div className="bl-store__bigart">
            <PixelIcon name={p.icon} size={88} />
          </div>
          <div className="bl-store__bigbody">
            <b className="bl-store__name">{t(`store.${p.id}`)}</b>
            <p>{t(`store.${p.id}.desc`)}</p>
            <GrantList grant={p.grant} />
          </div>
          <div className="bl-store__buy">
            <Saving p={p} />
            <Button variant="danger" className="bl-store__robux" onClick={() => onBuy(p)}>
              <RobuxPrice n={p.robux} />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function StoreScreen({ save, roster, tab: firstTab = 'offers', onChange, toast, onClose }) {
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
  const done = (msg, id) => {
    toast(msg, 'good');
    sfx('buy');
    onChange(id);
    setNow(Date.now());
  };

  const offerName = (p) =>
    p.hero ? `${roster.find((h) => h.id === p.hero.id).name} (${t(`variant.${p.hero.variant}`)})` : t(`store.${p.skinId ?? p.id}`);
  // as skins do dia trocam à meia-noite (horário do aparelho)
  const dayEndsIn = (day + 1) * DAY + new Date(now).getTimezoneOffset() * 60_000 - now;

  // sem compra de verdade na web: só a conta de teste abre a confirmação
  const ask = (p) => (canPurchase() ? setConfirm(p) : toast(t('store.onlyRoblox')));
  const pay = async () => {
    const p = confirm;
    setBusy(true);
    const r = await purchase(p);
    setBusy(false);
    setConfirm(null);
    if (!r.ok) return;
    const got = grantRobux(save, p.id, r.receiptId, Date.now(), currentDay());
    if (got.ok) done(t('store.thanks', { name: offerName(p) }), p.id);
  };
  const spend = (p) => {
    const r = buyWithGems(save, p.id, balance, Date.now());
    if (r.ok) done(t('store.thanks', { name: t(`store.${p.id}`) }));
    else {
      toast(t('need.gems', { n: formatNumber(r.missing) }));
      setTab('gems');
    }
  };
  const spendSkin = (p) => {
    const r = buySkin(save, p.skinId, balance, currentDay());
    if (r.ok) done(t('store.thanks', { name: offerName(p) }), p.id);
    else if (r.reason === 'noFunds') {
      toast(t(`need.${r.coin}`, { n: formatNumber(r.missing) }));
      setTab(r.coin);
    }
  };
  const wear = (heroId, id) => {
    if (!equipSkin(save, heroId, id)) return;
    sfx('claim');
    onChange();
    setNow(Date.now());
  };
  const skinCard = (p) => {
    const hero = roster.find((h) => h.id === skinDef(p.skinId).hero);
    return <SkinOffer key={p.id} p={p} save={save} hero={hero} onBuy={() => ask(p)} onSpend={() => spendSkin(p)} onWear={(id) => wear(hero.id, id)} />;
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
                <div className="bl-store__buy">
                  <Saving p={p} />
                  <Button variant="danger" className="bl-store__robux" disabled={p.owned} onClick={() => ask(p)}>
                    {p.owned ? t('store.owned') : <RobuxPrice n={p.robux} />}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'combos' && <CombosTab offers={robuxOffers(save, 'combos')} onBuy={ask} />}

        {tab === 'vip' &&
          robuxOffers(save, 'vip').map((p) => (
            <div key={p.id} className={`bl-store__vip ${p.owned ? 'is-owned' : ''}`}>
              <PixelIcon name={p.icon} size={180} />
              <div>
                <b className="bl-store__name">{t(`store.${p.id}`)}</b>
                <p>{t(`store.${p.id}.desc`)}</p>
                <ul>
                  {[1, 2, 3].map((n) => (
                    <li key={n}>{t(`store.vip.b${n}`)}</li>
                  ))}
                </ul>
                <Button variant="danger" className="bl-store__robux" disabled={p.owned} onClick={() => ask(p)}>
                  {p.owned ? t('store.owned') : <RobuxPrice n={p.robux} />}
                </Button>
              </div>
            </div>
          ))}

        {tab === 'heroes' && (
          <div className="bl-store__packs is-heroes">
            {robuxOffers(save, 'heroes').map((p) => (
              <HeroOffer key={p.id} p={p} hero={roster.find((h) => h.id === p.hero.id)} onBuy={() => ask(p)} />
            ))}
          </div>
        )}

        {tab === 'skins' && (
          <>
            <div className="bl-store__daily">
              <b>{t('skin.dailyTitle')}</b>
              <span className="bl-num">{t('skin.dailyEnds', { time: formatTurbo(dayEndsIn) })}</span>
            </div>
            <div className="bl-store__packs is-skins is-daily">
              {robuxOffers(save, 'skins')
                .filter((p) => p.promo && isDailySkin(p.skinId, day))
                .map((p) => skinCard(p))}
            </div>
            <div className="bl-store__packs is-skins">
              {robuxOffers(save, 'skins')
                .filter((p) => !p.promo && !isDailySkin(p.skinId, day))
                .map((p) => skinCard(p))}
            </div>
            <div className="bl-label bl-store__note">{t('skin.note')}</div>
          </>
        )}

        {['gems', 'gold', 'boost'].includes(tab) && (
          <div className={`bl-store__packs is-${tab}`}>
            {robuxOffers(save, tab).map((p, i) => (
              <div key={p.id} className={`bl-store__pack ${p.pass ? 'is-turbo' : `is-tier${i + 1}`}`}>
                {p.double && <span className="bl-store__double">{t('store.double')}</span>}
                <div className="bl-store__gemart">
                  <PixelIcon name={p.icon} size={tab === 'gems' ? 56 + i * 14 : 56 + i * 6} />
                </div>
                {p.pass ? (
                  <b className="bl-store__name">{t(`store.${p.id}`)}</b>
                ) : (
                  <b className="bl-store__amount bl-num">{formatNumber(p.grant[tab] * (p.double ? 2 : 1))}</b>
                )}
                <span className="bl-label">
                  {p.pass ? t(`store.${p.id}.desc`) : p.double ? t('store.afterDouble', { n: formatNumber(p.grant.gems) }) : t(`store.grant.${tab}`)}
                </span>
                <Saving p={p} />
                <Button variant="danger" className="bl-store__robux" disabled={p.owned} onClick={() => ask(p)}>
                  {p.owned ? t('store.owned') : <RobuxPrice n={p.robux} />}
                </Button>
              </div>
            ))}
            {gemOffers(save, balance, tab).map((p) => (
              <div key={p.id} className={`bl-store__pack ${p.turboMinutes ? 'is-turbo' : ''}`}>
                <div className="bl-store__gemart">
                  <PixelIcon name={p.icon} size={64} palette={p.icon === 'scroll' ? { P: '#f3d9f7', p: '#b77fd0', l: '#6a2a9a' } : undefined} />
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
        <div className="bl-label bl-store__note">{t(canPurchase() ? 'store.noteTest' : 'store.onlyRoblox')}</div>
      </Panel>

      {confirm && (
        <Modal title={t('store.confirmTitle')} onClose={() => !busy && setConfirm(null)} width={480}>
          <div className="bl-store__confirm">
            {confirm.skin ? (
              <SpriteView id={confirm.skinId} anim="victory" then="idle" width={240} height={180} />
            ) : confirm.hero ? (
              <SpriteView id={confirm.hero.id} anim="victory" then="idle" variant={confirm.hero.variant} width={220} height={150} />
            ) : (
              <PixelIcon name={confirm.icon} size={72} />
            )}
            <b className="bl-store__name">{offerName(confirm)}</b>
            <span className="bl-store__confirmprice">
              <RobuxPrice n={confirm.robux} />
            </span>
            <p>{t('store.testBuy')}</p>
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

/** Faltou gema: diz quanto falta, como ganhar jogando e o menor pacote que resolve. */
export function NeedGemsModal({ missing, save, onStore, onClose }) {
  const packs = robuxOffers(save, 'gems');
  const pick = packs.find((p) => p.grant.gems * (p.double ? 2 : 1) >= missing) ?? packs.at(-1);
  return (
    <Modal title={t('need.title')} onClose={onClose} width={500}>
      <div className="bl-store__confirm">
        <PixelIcon name="gem" size={72} />
        <b className="bl-store__name">{t('need.gems', { n: formatNumber(missing) })}</b>
        <p>{t('need.gems.free')}</p>
        <div className="bl-seg">
          <Button variant="neutral" onClick={onClose}>
            {t('need.later')}
          </Button>
          <Button variant="primary" onClick={() => onStore('gems')}>
            {t(`store.${pick.id}`)} · <RobuxPrice n={pick.robux} />
          </Button>
        </div>
      </div>
    </Modal>
  );
}
