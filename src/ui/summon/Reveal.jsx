// Revelação da invocação: caixa de pizza cai → treme/brilha na cor da raridade → abre → cards → resumo.
import { useEffect, useMemo, useState } from 'react';
import { bestRarity } from '../../core/gacha.js';
import { rarityIndex } from '../../core/roster.js';
import { heroSkills } from '../../core/skills.js';
import { t } from '../../i18n/index.js';
import { Button, RarityStars, RarityTag } from '../kit.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { sfx, sfxOpen } from '../../audio/audio.js';
import { VariantTag } from '../VariantArt.jsx';

const ITEM_ICON = { scroll_s: 'scroll', scroll_m: 'scroll', scroll_l: 'scroll' };

export function fallbackLabel(fb) {
  if (!fb) return '';
  const parts = Object.entries(fb.items ?? {}).map(([id, n]) => `${n > 1 ? `${n}× ` : ''}${t(`item.${id}`)}`);
  const coins = fb.brainCoins ?? fb.coins;
  if (coins) parts.push(`${coins} ${t('item.brainCoins')}`);
  return parts.join(' + ');
}

function shortFallback(fb) {
  const id = Object.keys(fb?.items ?? {})[0];
  if (id) return t(`itemShort.${id}`);
  return `+${fb?.coins ?? 0}`;
}

/** Quais resultados ganham card individual (no ×50 só os bons, para não cansar). */
function featuredResults(results, count) {
  if (count <= 10) return results;
  return results.filter((r) => rarityIndex(r.rarity) >= rarityIndex('Epico') || r.isNew || (r.variant && r.variant !== 'normal'));
}

export function Reveal({ reveal, roster, autoRunning, onStopAuto, onAgain, onClose }) {
  const { results, count, auto } = reveal;
  const best = useMemo(() => bestRarity(results), [results]);
  const singles = useMemo(() => featuredResults(results, count), [results, count]);
  const [phase, setPhase] = useState(auto ? 'summary' : 'drop'); // drop | shake | open | card | summary
  const [idx, setIdx] = useState(0);

  // sons de cada fase
  useEffect(() => {
    if (phase === 'drop') sfx('summonDrop');
    else if (phase === 'open') sfxOpen(best);
    else if (phase === 'summary') sfx('claim');
    if (phase !== 'shake') return undefined;
    sfx('summonShake');
    const id = setInterval(() => sfx('summonShake'), 800);
    return () => clearInterval(id);
  }, [phase, best]);
  useEffect(() => {
    if (phase === 'card' || phase === 'done') sfx('star');
  }, [phase, idx]);

  useEffect(() => {
    if (phase === 'drop') {
      const id = setTimeout(() => setPhase('shake'), 700);
      return () => clearTimeout(id);
    }
    if (phase === 'shake') {
      const id = setTimeout(() => setPhase('open'), 2600);
      return () => clearTimeout(id);
    }
    if (phase === 'open') {
      const id = setTimeout(() => setPhase(singles.length ? 'card' : 'summary'), 450);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [phase, singles.length]);

  const advance = () => {
    if (phase === 'shake') setPhase('open');
    else if (phase === 'card') {
      if (idx + 1 < singles.length) setIdx(idx + 1);
      else setPhase(count === 1 ? 'done' : 'summary');
    }
  };

  const heroOf = (r) => (r.heroId ? roster.find((h) => h.id === r.heroId) : null);
  const finished = phase === 'summary' || phase === 'done';

  return (
    <div className={`bl-reveal bl-rarity--${best}`} onClick={advance}>
      {!finished && (
        <button
          type="button"
          className="bl-btn bl-btn--neutral bl-btn--small bl-reveal__skip"
          onClick={(e) => {
            e.stopPropagation();
            setPhase(count === 1 ? 'done' : 'summary');
          }}
        >
          {t('summon.skip')} »
        </button>
      )}

      {(phase === 'drop' || phase === 'shake' || phase === 'open') && (
        <div className={`bl-revealbox is-${phase} ${rarityIndex(best) >= 3 ? 'is-rare' : ''}`}>
          <div className="bl-revealbox__glow" />
          <div className="bl-revealbox__box">
            <div className="bl-revealbox__lid">
              <span className="bl-revealbox__logo">
                <PixelIcon name="pizza" size={64} />
              </span>
            </div>
            <div className="bl-revealbox__base" />
          </div>
          {phase === 'shake' && <div className="bl-reveal__tap bl-outline">{t('summon.tapOpen')}</div>}
          {phase === 'open' && <div className="bl-reveal__flash" />}
        </div>
      )}

      {(phase === 'card' || phase === 'done') && (
        <>
          <BigCard result={phase === 'done' ? results[0] : singles[idx]} hero={heroOf(phase === 'done' ? results[0] : singles[idx])} key={phase === 'done' ? 'done' : idx} />
          {phase === 'card' && (
            <div className="bl-reveal__tap bl-outline">
              {t('summon.tap')}
              {singles.length > 1 && (
                <span className="bl-num" style={{ marginLeft: 10, fontSize: 14 }}>
                  {idx + 1}/{singles.length}
                </span>
              )}
            </div>
          )}
        </>
      )}

      {phase === 'summary' && (
        <div className="bl-reveal__summary" onClick={(e) => e.stopPropagation()}>
          <div className="bl-reveal__summary-title bl-outline">
            {auto ? (autoRunning ? t('summon.autoRunning', { n: reveal.rounds ?? 0 }) : t('summon.summary')) : t('summon.summary')}
          </div>
          <div className={`bl-reveal__grid ${results.length > 10 ? 'is-dense' : ''}`}>
            {results.map((r, i) => (
              <MiniCard key={i} result={r} hero={heroOf(r)} />
            ))}
          </div>
        </div>
      )}

      {finished && (
        <div className="bl-reveal__actions" onClick={(e) => e.stopPropagation()}>
          {auto && autoRunning ? (
            <Button variant="danger" onClick={onStopAuto}>
              {t('summon.stop')}
            </Button>
          ) : (
            <>
              {onAgain && (
                <Button variant="primary" onClick={onAgain}>
                  {t('summon.again')}
                </Button>
              )}
              <Button variant="neutral" onClick={onClose}>
                {t('summon.close')}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function statusLine(r) {
  if (!r.heroId) return null;
  if (r.isNew) return <span className="bl-reveal__status is-new">{t('summon.new')}</span>;
  if (r.seal) return <span className="bl-reveal__status">{t('summon.dupSeal', { n: r.seal })}</span>;
  return <span className="bl-reveal__status">{t('summon.dupCoins', { n: r.coins })}</span>;
}

function BigCard({ result, hero }) {
  const skills = hero ? heroSkills(hero.id) : null;
  const variant = hero && result.variant && result.variant !== 'normal' ? result.variant : null;
  useEffect(() => {
    if (variant) setTimeout(() => sfx('star'), 350);
  }, [variant]);
  return (
    <div className={`bl-bigcard bl-rarity--${result.rarity} ${variant ? `bl-variant bl-variant--${variant}` : ''}`}>
      <div className="bl-bigcard__frame">
        <div className="bl-bigcard__inner">
          {result.featured && <span className="bl-bigcard__feat">{t('summon.featuredTag')}</span>}
          {variant && (
            <div className="bl-bigcard__variant">
              <VariantTag variant={variant} />
              {result.newVariant && <span className="bl-bigcard__vnew bl-outline">{t('variant.new')}</span>}
            </div>
          )}
          <div className="bl-bigcard__art">
            {hero ? (
              <SpriteView id={hero.id} anim="summon" then="idle" restartDelay={null} width="100%" height="100%" variant={variant} />
            ) : (
              <div className="bl-bigcard__item">
                <PixelIcon name={result.fallback?.coins ? 'brainCoin' : ITEM_ICON[Object.keys(result.fallback?.items ?? {})[0]] ?? 'scroll'} size={120} />
              </div>
            )}
          </div>
          <div className="bl-bigcard__info">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <RarityStars rarity={result.rarity} size={20} />
              <RarityTag rarity={result.rarity} />
            </div>
            {hero ? (
              <>
                <div className="bl-bigcard__name">{hero.name}</div>
                <div className="bl-bigcard__class">{t(`class.${hero.class}`)}</div>
                <div className="bl-bigcard__skill">
                  <b>
                    {t('summon.special')}: {skills.special.name}
                  </b>
                  <span>{skills.special.desc}</span>
                </div>
                {statusLine(result)}
              </>
            ) : (
              <>
                <div className="bl-bigcard__name">{fallbackLabel(result.fallback)}</div>
                <div className="bl-bigcard__class">{t('summon.fallbackTitle')}</div>
                <div className="bl-bigcard__skill">
                  <span>{t('summon.fallbackHint', { rarity: t(`rarity.${result.rarity}`) })}</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniCard({ result, hero }) {
  return (
    <div className={`bl-minicard bl-rarity--${result.rarity}`}>
      <div className="bl-minicard__art">
        {hero ? (
          <SpriteView id={hero.id} anim="idle" width="100%" height="100%" variant={result.variant !== 'normal' ? result.variant : null} />
        ) : (
          <PixelIcon name={result.fallback?.coins ? 'brainCoin' : 'scroll'} size={40} />
        )}
      </div>
      <div className="bl-minicard__name">{hero ? hero.name : shortFallback(result.fallback)}</div>
      <RarityStars rarity={result.rarity} size={9} />
      {hero && <VariantTag variant={result.variant} className="bl-minicard__vtag" />}
      {hero && result.isNew && <span className="bl-minicard__tag is-new">{t('summon.new')}</span>}
      {hero && !result.isNew && result.seal && <span className="bl-minicard__tag">{t('summon.sealShort')}</span>}
      {hero && !result.isNew && !result.seal && (
        <span className="bl-minicard__tag">
          +<span className="bl-num">{result.coins}</span> <PixelIcon name="brainCoin" size={10} />
        </span>
      )}
    </div>
  );
}
