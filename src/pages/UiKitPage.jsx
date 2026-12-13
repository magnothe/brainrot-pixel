// /ui-kit — vitrine de todos os componentes visuais.
import { useEffect, useState } from 'react';
import { RARITIES } from '../core/roster.js';
import { t } from '../i18n/index.js';
import { Button, CurrencyChip, Panel, PizzaEnergy, RarityStars, RarityTag, TitleBand, Bar } from '../ui/kit.jsx';
import { HeroCard } from '../ui/HeroCard.jsx';
import { ICONS, PixelIcon } from '../ui/PixelIcon.jsx';
import { useGameData } from '../ui/useGameData.js';

function useCycle(speed = 25) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setV((x) => (x >= 130 ? 0 : x + dt * speed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed]);
  return Math.min(100, v);
}

export function UiKitPage() {
  const data = useGameData();
  const [energy, setEnergy] = useState(65);
  const cycling = useCycle();
  const [selected, setSelected] = useState('tralalero');

  if (!data) return <div className="bl-page bl-tablecloth">{t('common.loading')}</div>;
  const { roster } = data;
  const byId = (id) => roster.find((h) => h.id === id);
  const oneOfEach = RARITIES.map((r) => roster.find((h) => h.rarity === r)).filter(Boolean);

  return (
    <div className="bl-page bl-tablecloth">
      <h1 className="bl-outline">{t('uikit.title')}</h1>
      <nav className="bl-nav">
        <Button small variant="neutral" onClick={() => (window.location.href = '/')}>Início</Button>
        <Button small variant="neutral" onClick={() => (window.location.href = '/debug')}>{t('home.debug')}</Button>
      </nav>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 520px), 1fr))', gap: 24 }}>
        <Panel title={t('uikit.panels')}>
          <p style={{ marginTop: 18 }}>
            Painel de pergaminho com borda terracota de 3 px, cantos chanfrados e sombra dura. A faixa de título é um toldo tricolor.
          </p>
          <div className="bl-row">
            <Panel tight style={{ width: 200 }}>
              <span className="bl-label">Painel compacto</span>
              <div style={{ marginTop: 6 }}>
                <Bar value={70} max={100} />
              </div>
            </Panel>
            <Panel tight style={{ width: 200 }}>
              <span className="bl-label">Barra de HP baixa</span>
              <div style={{ marginTop: 6 }}>
                <Bar className="bl-bar--hp" value={18} max={100} />
              </div>
            </Panel>
          </div>
        </Panel>

        <Panel title={t('uikit.buttons')}>
          <div className="bl-row" style={{ marginTop: 18 }}>
            <Button variant="primary">{t('btn.play')}</Button>
            <Button variant="danger">{t('btn.remove')}</Button>
            <Button variant="neutral">{t('btn.details')}</Button>
            <Button variant="primary" className="is-pressed">Pressionado</Button>
            <Button variant="neutral" locked>
              Guilda
            </Button>
          </div>
          <div className="bl-row" style={{ marginTop: 14, alignItems: 'center' }}>
            <Button small variant="primary" icon="scroll">
              {t('btn.evolve')}
            </Button>
            <Button small variant="neutral" icon="chest">
              {t('btn.bag')}
            </Button>
            <Button variant="neutral" icon="gear" aria-label="Configurações" />
            <CurrencyChip icon="coin" value={12400} />
            <CurrencyChip icon="gem" value={860} onAdd={() => {}} />
            <CurrencyChip icon="brainCoin" value={35} />
          </div>
        </Panel>

        <Panel title={t('uikit.pizza')}>
          <div className="bl-row" style={{ marginTop: 18, alignItems: 'center' }}>
            {[0, 12.5, 37.5, 62.5, 87.5, 100].map((e) => (
              <div key={e} style={{ textAlign: 'center' }}>
                <PizzaEnergy energy={e} size={54} />
                <div className="bl-label">{e}%</div>
              </div>
            ))}
          </div>
          <label className="bl-control" style={{ marginTop: 12 }}>
            {t('uikit.energy')} {Math.round(energy)}
            <input type="range" min="0" max="100" value={energy} onChange={(e) => setEnergy(Number(e.target.value))} />
          </label>
          <div style={{ marginTop: 8 }}>
            <PizzaEnergy energy={energy} size={90} />
          </div>
        </Panel>

        <Panel title={t('uikit.rarity')}>
          <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
            {RARITIES.map((r) => (
              <div key={r} className="bl-row" style={{ alignItems: 'center', gap: 12 }}>
                <span style={{ width: 90 }}>
                  <RarityTag rarity={r} />
                </span>
                <RarityStars rarity={r} size={18} />
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel title={t('uikit.cards')} style={{ marginTop: 24 }}>
        <p style={{ marginTop: 18 }}>
          Toque num card para selecionar. A pizza enche com a energia; quando fecha, o card pulsa (ultimate pronta).
        </p>
        <div className="bl-row">
          <HeroCard hero={byId('tralalero')} level={8} hp={620} maxHp={1460} energy={cycling} selected={selected === 'tralalero'} onClick={() => setSelected('tralalero')} />
          <HeroCard hero={byId('tungtung')} level={12} hp={2100} maxHp={2700} energy={100} selected={selected === 'tungtung'} onClick={() => setSelected('tungtung')} />
          <HeroCard hero={byId('bombardiro')} level={5} hp={300} maxHp={1500} energy={40} selected={selected === 'bombardiro'} onClick={() => setSelected('bombardiro')} />
          <HeroCard hero={byId('bombardiro')} level={5} hp={0} maxHp={1500} energy={0} dead />
          <HeroCard hero={byId('tralalero')} art="sprite" level={1} />
        </div>
        <h2 style={{ marginTop: 20 }}>Molduras por raridade</h2>
        <div className="bl-row">
          {oneOfEach.map((h) => (
            <HeroCard key={h.id} hero={h} />
          ))}
        </div>
      </Panel>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 520px), 1fr))', gap: 24, marginTop: 24 }}>
        <Panel title={t('uikit.icons')}>
          <div className="bl-row" style={{ marginTop: 18 }}>
            {Object.keys(ICONS).map((name) => (
              <div key={name} style={{ textAlign: 'center', width: 72 }}>
                <PixelIcon name={name} size={48} />
                <div className="bl-label">{name}</div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title={t('uikit.fonts')}>
          <div style={{ marginTop: 18 }}>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: 28, fontWeight: 700 }}>Pixelify Sans — Títulos</div>
            <div style={{ fontFamily: 'var(--font-title)', fontSize: 18 }}>O Grande Esquecimento começou na Praia Tralala…</div>
            <div style={{ fontFamily: 'var(--font-num)', fontSize: 22, marginTop: 8 }}>Silkscreen 0123456789 — 12.400</div>
            <div style={{ marginTop: 12 }}>
              <TitleBandDemo />
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

function TitleBandDemo() {
  return (
    <div style={{ margin: '0 14px' }}>
      <TitleBand>Invocar</TitleBand>
    </div>
  );
}
