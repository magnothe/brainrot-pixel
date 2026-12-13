// /debug — cada personagem tocando cada animação (inclusive fallbacks).
import { useEffect, useState } from 'react';
import { ANIM_NAMES, resolveAnim } from '../render/anim.js';
import { loadSheet } from '../render/assets.js';
import { countByRarity, hasSprite, summonablePool, validateRoster, RARITIES } from '../core/roster.js';
import { t } from '../i18n/index.js';
import { Panel, RarityTag, RarityStars, Button } from '../ui/kit.jsx';
import { SpriteView } from '../ui/SpriteView.jsx';
import { useGameData } from '../ui/useGameData.js';

const CORRUPT_TINT = 'rgba(70, 18, 96, 0.45)';

export function DebugPage() {
  const data = useGameData();
  const [scale, setScale] = useState(0.6);
  const [mirror, setMirror] = useState(false);
  const [flash, setFlash] = useState(false);
  const [tint, setTint] = useState(false);
  const [light, setLight] = useState(false);

  if (!data) return <div className="bl-page bl-tablecloth">{t('common.loading')}</div>;
  const { manifest, roster, manifestIds } = data;
  const withSprite = roster.filter((e) => hasSprite(e) && manifest.characters[e.id]);
  const pending = roster.filter((e) => !hasSprite(e));
  const issues = validateRoster(roster, manifest);
  const counts = countByRarity(roster);

  return (
    <div className="bl-page bl-tablecloth">
      <h1 className="bl-outline">{t('debug.title')}</h1>
      <nav className="bl-nav">
        <Button small variant="neutral" onClick={() => (window.location.href = '/')}>Início</Button>
        <Button small variant="neutral" onClick={() => (window.location.href = '/ui-kit')}>{t('home.uikit')}</Button>
      </nav>

      <Panel tight style={{ marginBottom: 20, position: 'sticky', top: 8, zIndex: 5 }}>
        <div className="bl-row" style={{ alignItems: 'center', gap: 20 }}>
          <label className="bl-control">
            {t('debug.scale')} {scale.toFixed(2)}
            <input type="range" min="0.3" max="1.2" step="0.05" value={scale} onChange={(e) => setScale(Number(e.target.value))} />
          </label>
          <label className="bl-control">
            <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> {t('debug.mirror')}
          </label>
          <label className="bl-control">
            <input type="checkbox" checked={flash} onChange={(e) => setFlash(e.target.checked)} /> {t('debug.flash')}
          </label>
          <label className="bl-control">
            <input type="checkbox" checked={tint} onChange={(e) => setTint(e.target.checked)} /> {t('debug.tint')}
          </label>
          <label className="bl-control">
            <input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> {t('debug.lightBg')}
          </label>
        </div>
      </Panel>

      {withSprite.map((hero) => (
        <CharacterRow
          key={hero.id}
          hero={hero}
          def={manifest.characters[hero.id]}
          scale={scale}
          mirror={mirror}
          flash={flash}
          tint={tint ? CORRUPT_TINT : null}
          light={light}
        />
      ))}

      <Panel title={t('debug.pending')} style={{ marginTop: 24 }}>
        <div className="bl-row" style={{ gap: 10 }}>
          {pending.map((hero) => (
            <div key={hero.id} style={{ width: 96 }}>
              <SpriteView id={hero.id} fallbackHero={hero} width={96} height={130} />
              <div className="bl-label" style={{ textAlign: 'center' }}>#{hero.num}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title={t('debug.issues')} style={{ marginTop: 24 }}>
        <p className="bl-mono">
          {roster.length} no roster ·{' '}
          {RARITIES.map((r) => `${t(`rarity.${r}`)} ${counts[r]}`).join(' · ')} ·{' '}
          {t('debug.pool', { n: summonablePool(roster, manifestIds).length })}
        </p>
        {issues.length === 0 ? (
          <p className="bl-mono">{t('debug.noIssues')}</p>
        ) : (
          <ul className="bl-mono">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function CharacterRow({ hero, def, scale, mirror, flash, tint, light }) {
  const [sheetInfo, setSheetInfo] = useState(null);
  useEffect(() => {
    loadSheet(def).then(
      (img) => setSheetInfo({ w: img.naturalWidth, h: img.naturalHeight }),
      () => setSheetInfo({ w: 0, h: 0 }),
    );
  }, [def]);

  const rows = Object.values(def.anims);
  const expW = def.cellW * Math.max(...rows.map((a) => a.frames));
  const expH = def.cellH * (Math.max(...rows.map((a) => a.row)) + 1);
  const ok = sheetInfo && sheetInfo.w >= expW && sheetInfo.h >= expH;
  const cellW = Math.round(def.cellW * scale);
  const cellH = Math.round(def.cellH * scale);

  return (
    <Panel style={{ marginBottom: 16 }}>
      <div className="bl-row" style={{ alignItems: 'center', marginBottom: 10, gap: 10 }}>
        <h2 style={{ margin: 0 }}>{hero.name}</h2>
        <RarityStars rarity={hero.rarity} size={14} />
        <RarityTag rarity={hero.rarity} />
        <span className="bl-mono">{t(`class.${hero.class}`)} · {t(`sprite.${hero.sprites}`)} · célula {def.cellW}×{def.cellH} · altura na tela {cellH}px</span>
        {sheetInfo && (
          <span className="bl-mono" style={{ color: ok ? 'var(--basil-dark)' : 'var(--tomato)' }}>
            {ok ? t('debug.sheetOk', sheetInfo) : t('debug.sheetBad', { ...sheetInfo, ew: expW, eh: expH })}
          </span>
        )}
      </div>
      <div className="bl-row" style={{ gap: 8 }}>
        {ANIM_NAMES.map((name) => {
          const a = resolveAnim(def, name);
          return (
            <div key={name} style={{ width: cellW, minWidth: 90 }}>
              <div
                style={{
                  background: light ? '#e9dccb' : '#3b2418',
                  border: '2px solid var(--ink)',
                  backgroundImage: light ? undefined : 'repeating-linear-gradient(0deg, transparent 0 7px, rgba(255,255,255,0.04) 7px 8px)',
                }}
              >
                <SpriteView
                  id={hero.id}
                  anim={name}
                  scale={scale}
                  flip={mirror}
                  flashEvery={flash}
                  tint={tint}
                  restartDelay={name === 'summon' || name === 'death' ? 1.2 : 0.6}
                  width="100%"
                  height={cellH + 8}
                />
              </div>
              <div className="bl-label" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3 }}>
                <span>
                  {name} {a.fallback && <b style={{ color: 'var(--tomato)' }}>({t('debug.fallback')})</b>}
                </span>
                <span>
                  {a.frames}f·{a.fps}fps{a.loop ? '·∞' : ''}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
