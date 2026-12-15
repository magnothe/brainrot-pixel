// Revelação da invocação: caixa de pizza cai → treme/brilha na cor da raridade → abre → cards → resumo.
import { useEffect, useMemo, useState } from 'react';
import { bestRarity } from '../../core/gacha.js';
import { rarityIndex } from '../../core/roster.js';
import { heroSkills } from '../../core/skills.js';
import { t } from '../../i18n/index.js';
import { Button, RarityStars } from '../kit.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { SpriteView } from '../SpriteView.jsx';
import { assetUrl, loadGameData, loadSheet } from '../../render/assets.js';
import { sfx, sfxOpen } from '../../audio/audio.js';
import { VariantImg, VariantTag } from '../VariantArt.jsx';
import { useGameData } from '../useGameData.js';

const GEM = { Lendario: { a: '#d98a12', A: '#ffd84a' }, Mitico: { a: '#b32a9a', A: '#ff8af0' } };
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

export function Reveal({ reveal, roster, autoRunning, onStopAuto, onAgain, onClose, closeLabel }) {
  const { results, count, auto } = reveal;
  const best = useMemo(() => bestRarity(results), [results]);
  const singles = useMemo(() => featuredResults(results, count), [results, count]);
  const [phase, setPhase] = useState(auto ? 'summary' : 'drop'); // drop | shake | open | card | summary
  const [idx, setIdx] = useState(0);

  // adianta só a carta atual e a próxima: as folhas são grandes e todas juntas travam o jogo
  useEffect(() => {
    if (phase === 'summary') return;
    loadGameData().then(({ manifest }) => singles.slice(idx, idx + 2).forEach((r) => manifest.characters[r.heroId] && loadSheet(manifest.characters[r.heroId]).catch(() => {})));
  }, [singles, idx, phase]);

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
      // ×1 vai direto para 'done': a carta nasce uma vez só e a animação não repete
      const id = setTimeout(() => setPhase(count === 1 ? 'done' : singles.length ? 'card' : 'summary'), 450);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [phase, singles.length, count]);

  const advance = () => {
    if (phase === 'shake') setPhase('open');
    else if (phase === 'card') {
      if (idx + 1 < singles.length) setIdx(idx + 1);
      else setPhase('summary');
    }
  };

  const heroOf = (r) => (r.heroId ? roster.find((h) => h.id === r.heroId) : null);
  const shown = phase === 'done' ? results[0] : phase === 'card' ? singles[idx] : null;
  const finished = phase === 'summary' || phase === 'done';
  const dense = results.length > 10;
  // muitos resultados: os melhores primeiro
  const listed = useMemo(() => (dense ? [...results].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity)) : results), [results, dense]);

  return (
    <div className={`bl-reveal bl-rarity--${shown?.rarity ?? best}`} onClick={advance}>
      {shown && <RarityStage key={`s${idx}`} rarity={shown.rarity} />}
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
          <BigCard result={shown} hero={heroOf(shown)} key={idx} />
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
          <div className={`bl-reveal__grid ${dense ? 'is-dense' : ''}`}>
            {listed.map((r, i) => (
              <MiniCard key={i} result={r} hero={heroOf(r)} still={dense} delay={dense ? 0 : i * 45} />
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
              <Button variant={onAgain ? 'neutral' : 'primary'} onClick={onClose}>
                {closeLabel ?? t('summon.close')}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Fundo da carta: raios girando e confete de pixels. Quanto maior a raridade, mais coisa acontece. */
function RarityStage({ rarity }) {
  const level = rarityIndex(rarity); // 0 Comum … 4 Mítico
  const bits = useMemo(
    () =>
      Array.from({ length: [0, 10, 22, 40, 64][level] }, () => ({
        left: `${Math.random() * 100}%`,
        '--s': `${4 + Math.floor(Math.random() * 3) * 3}px`,
        '--h': Math.floor(Math.random() * 12) * 30,
        animationDuration: `${2.2 + Math.random() * 2.6}s`,
        animationDelay: `${-Math.random() * 4}s`,
      })),
    [level],
  );
  return (
    <div className={`bl-rstage bl-rarity--${rarity}`}>
      {level >= 1 && <span className="bl-rstage__rays" />}
      {level >= 3 && <span className="bl-rstage__rays is-back" />}
      {bits.map((style, i) => (
        <i key={i} style={style} />
      ))}
      {level >= 2 && <span className="bl-rstage__wave" />}
      {level >= 3 && <span className="bl-rstage__wave is-late" />}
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
      {rarityIndex(result.rarity) >= 3 && ['tl', 'tr', 'bl', 'br'].map((c) => <PixelIcon key={c} name="gem" size={34} className={`bl-bigcard__gem is-${c}`} palette={GEM[result.rarity]} />)}
      <div className="bl-bigcard__frame">
        <div className="bl-bigcard__inner">
          <div className="bl-bigcard__banner">
            <RarityStars rarity={result.rarity} size={22} />
            <span className="bl-outline">{t(`rarity.${result.rarity}`)}</span>
            <RarityStars rarity={result.rarity} size={22} />
          </div>
          {result.featured && <span className="bl-bigcard__feat">{t('summon.featuredTag')}</span>}
          {variant && (
            <div className="bl-bigcard__variant">
              <VariantTag variant={variant} />
              {result.newVariant && <span className="bl-bigcard__vnew bl-outline">{t('variant.new')}</span>}
            </div>
          )}
          <div className="bl-bigcard__art">
            <span className="bl-bigcard__shine" />
            {hero ? (
              <SpriteView id={hero.id} anim="summon" then="idle" restartDelay={null} width="100%" height="100%" variant={variant} aura={result.rarity} />
            ) : (
              <div className="bl-bigcard__item">
                <PixelIcon name={result.fallback?.coins ? 'brainCoin' : ITEM_ICON[Object.keys(result.fallback?.items ?? {})[0]] ?? 'scroll'} size={120} />
              </div>
            )}
          </div>
          <div className="bl-bigcard__info">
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

/** Retrato parado (leve): usado quando há muitas cartas na tela. */
function StillArt({ id, variant }) {
  const data = useGameData();
  if (!data) return null;
  const portrait = data.manifest.characters[id]?.portrait;
  if (!portrait) return <SpriteView id={id} anim="idle" still width="100%" height="100%" variant={variant} />;
  if (variant) return <VariantImg src={assetUrl(portrait)} variant={variant} />;
  return <img src={assetUrl(portrait)} alt="" draggable={false} />;
}

function MiniCard({ result, hero, delay, still }) {
  const variant = result.variant !== 'normal' ? result.variant : null;
  return (
    <div className={`bl-minicard bl-rarity--${result.rarity}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="bl-minicard__art">
        {hero ? (
          still ? (
            <StillArt id={hero.id} variant={variant} />
          ) : (
            <SpriteView id={hero.id} anim="idle" width="100%" height="100%" variant={variant} />
          )
        ) : (
          <PixelIcon name={result.fallback?.coins ? 'brainCoin' : 'scroll'} size={40} />
        )}
      </div>
      <div className={`bl-minicard__name ${hero?.name.length > 20 ? 'is-long' : ''}`}>{hero ? hero.name : shortFallback(result.fallback)}</div>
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
