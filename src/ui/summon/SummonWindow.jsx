// Janela de Invocação: abre sobre a batalha (a luta continua por trás).
import { funds } from '../../core/wallet.js';
import { useEffect, useRef, useState } from 'react';
import balance from '../../core/data/balance.json';
import { freeBatch, beginnerCfg, canSummon, ensureGachaState, featuredBanner, isBeginner, luckyRates, oddsTable, pullCost, shouldStopAuto, summon } from '../../core/gacha.js';
import { RARITIES, rarityIndex, summonablePool } from '../../core/roster.js';
import { formatNumber, t } from '../../i18n/index.js';
import { Button, Panel, RarityStars, RarityTag, TitleBand } from '../kit.jsx';
import { HeroCard } from '../HeroCard.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { NeedGemsModal } from '../economy/StoreScreen.jsx';
import { Reveal, fallbackLabel } from './Reveal.jsx';
import './summon.css';

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

function countdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d ? `${d}d ` : ''}${pad(h)}:${pad(m)}:${pad(sec)}`;
}

/**
 * @param {object} p
 * @param {object} p.save save do jogador (é alterado aqui)
 * @param {{roster:object[], manifestIds:Set<string>}} p.data
 * @param {() => void} p.onChange chamado depois de alterar o save (salvar + redesenhar)
 * @param {(text:string, kind?:string) => void} p.toast
 * @param {() => void} p.onClose
 */
export function SummonWindow({ save, data, onChange, toast, onStore, onClose }) {
  const [need, setNeed] = useState(0);
  const [luck, setLuck] = useState(1);
  const [tab, setTab] = useState('featured');
  const [reveal, setReveal] = useState(null); // { results, count, banner, auto }
  const [showOdds, setShowOdds] = useState(false);
  const [auto, setAuto] = useState(false);
  const [, force] = useState(0);
  const autoRef = useRef({ running: false, rounds: 0 });
  const now = useNow();
  const pool = summonablePool(data.roster, data.manifestIds);
  const banner = tab === 'standard' ? 'standard' : 'featured';
  const feat = featuredBanner(pool, now, balance);
  const g = ensureGachaState(save);
  const ctx = { roster: data.roster, manifestIds: data.manifestIds, balance };

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !reveal && !need && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, reveal, need]);

  const doSummon = (count, free = false) => {
    const err = canSummon(save, count, { free, luck: free ? 1 : luck }, balance);
    if (err) {
      if (err === 'noGems') setNeed(pullCost(count, balance, luck) - funds(save, 'gems', balance));
      else toast(t('summon.noFree'));
      return;
    }
    if (auto && count === 10 && !free) {
      startAuto();
      return;
    }
    const res = summon(save, { banner, count, free, luck: free ? 1 : luck }, { ...ctx, now: Date.now() });
    onChange();
    setReveal({ results: res.results, count, banner, free });
  };

  // ---------- invocação automática: ×10 em sequência até sair Lendário+ ou acabar as gemas
  const startAuto = () => {
    autoRef.current = { running: true, rounds: 0 };
    const all = [];
    const step = () => {
      if (!autoRef.current.running) {
        setReveal((r) => (r ? { ...r, autoDone: true } : r));
        return;
      }
      const res = summon(save, { banner, count: 10, luck }, { ...ctx, now: Date.now() });
      if (!res.ok) {
        autoRef.current.running = false;
        setReveal((r) => (r ? { ...r, autoDone: true, autoStop: 'noGems' } : r));
        return;
      }
      autoRef.current.rounds += 1;
      all.push(...res.results);
      onChange();
      const stop = shouldStopAuto(save, res.results, balance, luck);
      setReveal({
        results: [...all],
        count: all.length,
        banner,
        auto: true,
        rounds: autoRef.current.rounds,
        autoDone: !!stop,
        autoStop: stop,
      });
      if (stop) {
        autoRef.current.running = false;
        toast(t(stop === 'gotRare' ? 'summon.autoStopRare' : 'summon.autoStopGems'), stop === 'gotRare' ? 'good' : undefined);
        return;
      }
      setTimeout(step, 700);
    };
    step();
  };
  const stopAuto = () => {
    autoRef.current.running = false;
    force((x) => x + 1);
  };

  // bônus de iniciante: até o 1º Mítico, chance maior e garantia mais cedo (mostrado aqui e em Ver chances)
  const beginner = isBeginner(save, data.roster);
  const pityMax = beginner ? beginnerCfg(balance.gacha).pityMythic : balance.gacha.pityMythic;
  const pityM = Math.max(1, pityMax - g.pityMythic);
  const pityL = balance.gacha.pityLegendary - g.pityLegendary;

  return (
    <div className="bl-modal">
      <Panel style={{ width: 1060, height: 640, position: 'relative' }} bodyStyle={{ display: 'flex', flexDirection: 'column', paddingTop: 0 }}>
        <TitleBand>{t('summon.title')}</TitleBand>
        <button type="button" className="bl-modal__close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>

        <div className="bl-summon__top">
          <div className="bl-tabs">
            {['featured', 'standard', 'list'].map((id) => (
              <button key={id} type="button" className={`bl-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
                {t(`summon.tab.${id}`)}
              </button>
            ))}
          </div>
          <div className="bl-pity" title={t('summon.sharedPity')}>
            <div className="bl-pity__label">
              <span>{t('summon.pityMythic', { n: '' })}</span>
              <b className="bl-num">{pityM}</b>
            </div>
            <div className="bl-pity__bar">
              <span
                className="bl-pity__fill bl-rainbow"
                style={{
                  width: `${Math.min(100, (g.pityMythic / pityMax) * 100)}%`,
                }}
              />
            </div>
            <div className="bl-pity__sub">
              {t('summon.pityLegendary', { n: '' })}
              <b className="bl-num">{pityL}</b>
            </div>
            {beginner && <div className="bl-pity__beginner">{t('summon.beginner', { n: balance.gacha.firstMythic.mult })}</div>}
          </div>
        </div>

        <div className="bl-summon__body">
          {tab === 'featured' && (
            <div className="bl-banner bl-banner--featured">
              <div className="bl-banner__heroes">
                {feat.heroes.map((h) => (
                  <div key={h.id} className="bl-banner__hero">
                    <SpriteView id={h.id} anim="idle" width={300} height={240} />
                    <div className="bl-banner__name bl-outline">{h.name}</div>
                    <div
                      style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <RarityStars rarity={h.rarity} size={16} />
                      <RarityTag rarity={h.rarity} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="bl-banner__info">
                <div className="bl-banner__title bl-outline">{t('summon.featuredTitle')}</div>
                <div className="bl-banner__hint">{t('summon.featuredHint')}</div>
                <LuckPicker luck={luck} onPick={setLuck} />
                <div className="bl-banner__timer">
                  {t('summon.endsIn')} <b className="bl-num">{countdown(feat.endsAt - now)}</b>
                </div>
              </div>
            </div>
          )}

          {tab === 'standard' && (
            <div className="bl-banner bl-banner--standard">
              <div className="bl-banner__heroes">
                {pool.slice(0, 4).map((h) => (
                  <div key={h.id} className="bl-banner__hero is-small">
                    <SpriteView id={h.id} anim="idle" width={220} height={190} />
                    <div className="bl-banner__name bl-outline">{h.name}</div>
                  </div>
                ))}
              </div>
              <div className="bl-banner__info">
                <div className="bl-banner__title bl-outline">{t('summon.standardTitle')}</div>
                <div className="bl-banner__hint">{t('summon.standardHint')}</div>
                <LuckPicker luck={luck} onPick={setLuck} />
              </div>
            </div>
          )}

          {tab === 'list' && <ListTab pool={pool} />}
        </div>

        {tab !== 'list' && (
          <div className="bl-summon__actions">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Button small variant="neutral" onClick={() => setShowOdds(true)}>
                {t('summon.odds')}
              </Button>
              <label className="bl-control" title={t('summon.autoHint')}>
                <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {t('summon.auto')}
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              {save.freeSummons > 1 && luck === 1 && (
                <PullButton label={t('summon.freeAll')} sub={t('summon.freeAllSub', { n: freeBatch(save) })} variant="primary" blink onClick={() => doSummon(freeBatch(save), true)} />
              )}
              {save.freeSummons > 0 && luck === 1 ? (
                <PullButton label={t('summon.free')} sub={t('summon.freeLeft', { n: save.freeSummons })} variant="primary" blink onClick={() => doSummon(1, true)} />
              ) : (
                <PullButton label={t('summon.x1')} cost={pullCost(1, balance, luck)} gems={funds(save, 'gems', balance)} onClick={() => doSummon(1)} />
              )}
              <PullButton
                label={t('summon.x10')}
                cost={pullCost(10, balance, luck)}
                gems={funds(save, 'gems', balance)}
                sub={t('summon.tenGuarantee')}
                variant="primary"
                onClick={() => doSummon(10)}
              />
              <PullButton label={t('summon.x50')} cost={pullCost(50, balance, luck)} gems={funds(save, 'gems', balance)} variant="danger" onClick={() => doSummon(50)} />
            </div>
          </div>
        )}
      </Panel>

      {need > 0 && <NeedGemsModal missing={need} save={save} onStore={onStore} onClose={() => setNeed(0)} />}
      {showOdds && <OddsModal pool={pool} banner={banner} now={now} luck={luck} beginner={beginner} onClose={() => setShowOdds(false)} />}

      {reveal && (
        <Reveal
          key={reveal.auto ? 'auto' : `${reveal.count}-${reveal.results.length}-${g.total}`}
          reveal={reveal}
          roster={data.roster}
          autoRunning={autoRef.current.running}
          onStopAuto={stopAuto}
          onAgain={
            reveal.auto || (reveal.free && reveal.count > 1 && save.freeSummons === 0)
              ? null
              : () => {
                  setReveal(null);
                  // "Abrir todas" de novo abre as grátis que sobraram (acima de 50 por vez)
                  const all = reveal.free && reveal.count > 1;
                  setTimeout(() => doSummon(all ? freeBatch(save) : reveal.free ? 1 : reveal.count, reveal.free && save.freeSummons > 0), 0);
                }
          }
          onClose={() => {
            stopAuto();
            setReveal(null);
          }}
        />
      )}
    </div>
  );
}

const pct = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** Sorte: multiplica a chance de Lendário e Mítico e encarece a invocação. Mostra a chance real. */
function LuckPicker({ luck, onPick }) {
  const rates = luckyRates(balance.gacha.rates, luck);
  return (
    <div className="bl-luck">
      <b>{t('luck.title')}</b>
      <div className="bl-luck__opts">
        {balance.gacha.luck.map((l) => (
          <button key={l.mult} type="button" className={`bl-luck__opt bl-num ${luck === l.mult ? 'is-on' : ''}`} onClick={() => onPick(l.mult)}>
            ×{l.mult}
          </button>
        ))}
      </div>
      {['Mitico', 'Lendario'].map((r) => (
        <div key={r} className="bl-luck__rate">
          <span>{t(`rarity.${r}`)}</span>
          <b className="bl-num">{pct(rates[r])}%</b>
        </div>
      ))}
    </div>
  );
}

function PullButton({ label, cost, gems, sub, variant = 'neutral', blink, onClick }) {
  const poor = cost != null && gems < cost;
  return (
    <button type="button" className={`bl-btn bl-btn--${variant} bl-pull ${blink ? 'is-blink' : ''} ${poor ? 'is-poor' : ''}`} onClick={onClick}>
      <span className="bl-pull__label">{label}</span>
      {cost != null && (
        <span className="bl-pull__cost">
          <PixelIcon name="gem" size={16} />
          <span className="bl-num">{formatNumber(cost)}</span>
        </span>
      )}
      {sub && <span className="bl-pull__sub">{sub}</span>}
    </button>
  );
}

function ListTab({ pool }) {
  const odds = oddsTable(pool, balance).sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity));
  const heroes = [...pool].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity));
  return (
    <div className="bl-summon__list">
      <p className="bl-label" style={{ margin: '0 0 8px' }}>
        {t('summon.listHint')}
      </p>
      <div className="bl-row" style={{ gap: 10 }}>
        {heroes.map((h) => (
          <HeroCard key={h.id} hero={h} width={120} />
        ))}
      </div>
      <h3 style={{ margin: '16px 0 8px' }}>{t('summon.listRates')}</h3>
      <div className="bl-rates">
        {odds.map((o) => (
          <div key={o.rarity} className="bl-rates__row">
            <RarityTag rarity={o.rarity} />
            <b className="bl-num">{pct(o.rate)}%</b>
            <span className="bl-label">
              {o.fallback ? t('summon.oddsNone', { item: fallbackLabel(o.fallback) }) : o.heroes.map((h) => h.name).join(', ')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OddsModal({ pool, banner, now, luck, beginner, onClose }) {
  const odds = oddsTable(pool, balance, banner, now, luck, beginner);
  return (
    <div className="bl-modal" style={{ zIndex: 70 }} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <Panel title={luck > 1 ? t('luck.oddsTitle', { n: luck }) : t('summon.oddsTitle')} style={{ width: 620, position: 'relative' }}>
        <button type="button" className="bl-modal__close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
        <div className="bl-odds__scroll">
          <table className="bl-odds">
            <thead>
              <tr>
                <th>{t('summon.oddsRarity')}</th>
                <th>{t('summon.oddsRate')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {RARITIES.slice()
                .reverse()
                .map((r) => {
                  const o = odds.find((x) => x.rarity === r);
                  return (
                    <tr key={r}>
                      <td>
                        <RarityTag rarity={r} />
                      </td>
                      <td className="bl-num">{pct(o.rate)}%</td>
                      <td>
                        {o.fallback ? (
                          <span className="bl-label">
                            {t('summon.oddsNone', {
                              item: fallbackLabel(o.fallback),
                            })}
                          </span>
                        ) : (
                          o.heroes.map((h) => (
                            <div key={h.id} className="bl-odds__hero">
                              {h.name} {h.featured && <span className="bl-odds__feat">{t('summon.featuredTag')}</span>}
                              <span className="bl-num">{pct(h.rate)}%</span>
                            </div>
                          ))
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <p className="bl-label" style={{ marginBottom: 0 }}>
          {t('summon.oddsPity')}
        </p>
      </Panel>
    </div>
  );
}
