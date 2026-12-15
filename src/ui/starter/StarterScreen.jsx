// Primeira tela de uma conta nova: giros grátis que decidem o time inicial.
import { useState } from 'react';
import balance from '../../core/data/balance.json';
import { findHero } from '../../core/roster.js';
import { finishStarter, spinStarter, starterLeft } from '../../core/starter.js';
import { t } from '../../i18n/index.js';
import { HeroCard } from '../HeroCard.jsx';
import { PixelIcon } from '../PixelIcon.jsx';
import { Button } from '../kit.jsx';
import { Reveal } from '../summon/Reveal.jsx';
import '../summon/summon.css';
import './starter.css';

/**
 * @param {object} p
 * @param {object} p.save save do jogador (é alterado aqui)
 * @param {{roster:object[], manifestIds:Set<string>}} p.data
 * @param {() => void} p.onChange chamado a cada giro, para gravar na hora
 * @param {() => void} p.onDone time montado: pode começar a batalha
 */
export function StarterScreen({ save, data, onChange, onDone }) {
  const [reveal, setReveal] = useState(null);
  const left = starterLeft(save, balance);
  const total = balance.start.starterSpins;
  // o giro que está sendo revelado só aparece na mesa depois que a caixa abre
  const shown = save.starter.results.slice(0, reveal ? -1 : undefined);

  const spin = () => {
    const r = spinStarter(save, { ...data, balance, now: Date.now() });
    if (!r) return;
    onChange();
    setReveal(r);
  };
  const start = () => {
    finishStarter(save, data.roster, balance);
    onChange();
    onDone();
  };

  return (
    <div className="bl-starter">
      <h1 className="bl-starter__title bl-outline">{t(left ? 'starter.title' : 'starter.ready')}</h1>
      <p className="bl-starter__hint bl-outline">{t(left ? 'starter.hint' : 'starter.readyHint', { n: left })}</p>
      <div className="bl-starter__slots">
        {Array.from({ length: total }, (_, i) => {
          const r = shown[i];
          const hero = r && findHero(data.roster, r.heroId);
          return hero ? (
            <HeroCard key={i} hero={hero} level={1} variant={r.variant} width={210} aura />
          ) : (
            <button key={i} type="button" className={`bl-starter__box ${i === shown.length ? 'is-next' : ''}`} disabled={i !== shown.length} onClick={spin}>
              <PixelIcon name="pizza" size={96} />
              <span className="bl-num bl-outline">{i + 1}</span>
            </button>
          );
        })}
      </div>
      <Button variant="primary" className="bl-starter__go" onClick={left ? spin : start}>
        {left ? t('starter.spin', { n: left }) : t('starter.play')}
      </Button>
      {reveal && (
        <Reveal
          key={save.starter.results.length}
          reveal={{ results: [reveal], count: 1 }}
          roster={data.roster}
          closeLabel={t(left ? 'starter.next' : 'starter.seeTeam')}
          onClose={() => setReveal(null)}
        />
      )}
    </div>
  );
}
