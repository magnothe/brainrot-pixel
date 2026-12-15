// Card de herói com moldura por raridade, estrelas, HP e energia em pizza.
import { assetUrl, lookDef } from '../render/assets.js';
import { visual } from '../render/visual.js';
import { hasSprite } from '../core/roster.js';
import { t } from '../i18n/index.js';
import { Bar, PizzaEnergy, RarityStars } from './kit.jsx';
import { SpriteView } from './SpriteView.jsx';
import { useGameData } from './useGameData.js';
import { VariantImg, VariantTag } from './VariantArt.jsx';
import { WeaponIcon } from './weapons/WeaponIcon.jsx';

/**
 * @param {object} p
 * @param {object} p.hero entrada do roster
 * @param {number} [p.level]
 * @param {number} [p.seals] selos (+1..+5); 0/undefined não mostra
 * @param {number} [p.hp] @param {number} [p.maxHp] — sem hp, a barra de HP some
 * @param {number} [p.energy] 0..100 — sem energy, a pizza some
 * @param {'portrait'|'sprite'} [p.art]
 * @param {boolean} [p.selected] @param {boolean} [p.dead] @param {boolean} [p.locked] não possui (silhueta)
 * @param {boolean} [p.aura] efeito de raridade em volta e por cima do card (time em batalha)
 * @param {string} [p.variant] variante equipada (gold, diamond, rainbow, cosmic)
 * @param {string|null} [p.skin] skin vestida @param {string|null} [p.weapon] tipo da arma equipada
 */
export function HeroCard({ hero, level, seals, hp, maxHp, energy, art = 'portrait', selected, dead, locked, compact = false, onClick, width = 132, style, variant = 'normal', aura = false, skin = null, weapon = null }) {
  const data = useGameData();
  const def = data && lookDef(data.manifest, skin ?? hero.id);
  const pending = !hasSprite(hero) || (data && !def);
  // Míticos aparecem em movimento (se o jogador não desligou); os outros, com o retrato parado
  const portrait = def?.portrait && !(hero.rarity === 'Mitico' && visual.motion) ? assetUrl(def.portrait) : null;
  const ready = energy != null && energy >= 100 && !dead;

  const cls = [
    'bl-card',
    compact ? 'bl-card--compact' : '',
    aura && !dead ? 'has-aura' : '',
    `bl-rarity--${hero.rarity}`,
    onClick ? 'is-clickable' : '',
    selected ? 'is-selected' : '',
    dead ? 'is-dead' : '',
    ready ? 'is-ready' : '',
    locked || pending ? 'is-locked' : '',
    variant && variant !== 'normal' && !locked ? `bl-variant bl-variant--${variant}` : '',
  ].join(' ');
  const showVariant = variant && variant !== 'normal' && !locked && !pending;

  return (
    <div className={cls} style={{ '--card-w': `${width}px`, ...style }} onClick={onClick} role={onClick ? 'button' : undefined}>
      {aura && !dead && <span className="bl-card__halo" />}
      <div className="bl-card__frame">
        <div className="bl-card__inner">
          <div className="bl-card__art">
            {level != null && <span className="bl-card__lv">{t('common.level', { n: level })}</span>}
            {seals > 0 && <span className="bl-card__seals bl-num">+{seals}</span>}
            <span className="bl-card__stars">
              <RarityStars rarity={hero.rarity} size={11} />
            </span>
            {data &&
              (pending ? (
                <Silhouette />
              ) : art === 'portrait' && portrait ? (
                showVariant && !skin ? (
                  <VariantImg src={portrait} variant={variant} />
                ) : (
                  <img src={portrait} alt="" draggable={false} className={def.smooth ? 'is-smooth' : undefined} />
                )
              ) : (
                <SpriteView id={skin ?? hero.id} anim="idle" still={!visual.motion} width="100%" height="100%" variant={showVariant ? variant : null} />
              ))}
            {weapon && (
              <span className="bl-card__weapon">
                <WeaponIcon kind={weapon} size={compact ? 22 : 28} />
              </span>
            )}
            {showVariant && <VariantTag variant={variant} className="bl-card__vtag" />}
            {pending && <span className="bl-card__soon bl-outline">{t('common.soon')}</span>}
          </div>
          <div className={`bl-card__name ${/\S{13}/.test(hero.name) ? 'is-long' : ''}`}>{hero.name}</div>
          <div className="bl-card__meta">
            <div className="bl-card__bars">
              <span className="bl-card__class">{t(`class.${hero.class}`)}</span>
              {hp != null && <Bar className="bl-bar--hp" value={hp} max={maxHp} />}
            </div>
            {energy != null && <PizzaEnergy energy={energy} size={34} ready={ready} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Silhueta genérica em pixel art (para "Em breve" e heróis que você não tem). */
export function Silhouette({ size = 72 }) {
  const rows = [
    '....kkkkk....',
    '..kkkkkkkkk..',
    '.kkkkkkkkkkk.',
    '.kkkkkkkkkkk.',
    '.kkkkkkkkkkk.',
    '..kkkkkkkkk..',
    '....kkkkk....',
    '..kkkkkkkkk..',
    '.kkkkkkkkkkk.',
    'kkkkkkkkkkkkk',
    'kkkkkkkkkkkkk',
    'kkkkkkkkkkkkk',
  ];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 13 13"
      shapeRendering="crispEdges"
      style={{ position: 'absolute', left: '50%', bottom: 0, transform: 'translateX(-50%)' }}
    >
      {rows.map((r, y) => {
        const x0 = r.indexOf('k');
        const x1 = r.lastIndexOf('k');
        return <rect key={y} x={x0} y={y + 1} width={x1 - x0 + 1} height={1} fill="#3b2b22" />;
      })}
    </svg>
  );
}
