// Peças do HUD da tela principal (seção 7.1).
import { t, formatNumber } from '../i18n/index.js';
import { PixelIcon } from './PixelIcon.jsx';

export function AccountBadge({ level, xp, need }) {
  const p = need > 0 ? Math.min(1, xp / need) : 1;
  return (
    <div className="bl-account" title={`${formatNumber(xp)} / ${formatNumber(need)} XP`}>
      <span className="bl-account__lv bl-outline">{t('common.level', { n: level })}</span>
      <span className="bl-account__bar">
        <span className="bl-account__fill" style={{ width: `${p * 100}%` }} />
        <span className="bl-account__xp">XP</span>
      </span>
    </div>
  );
}

export function MenuRail({ items }) {
  return (
    <nav className="bl-rail">
      <div className="bl-rail__title bl-outline">{t('menu.title')}</div>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          className={`bl-rail__btn ${it.locked ? 'is-locked' : ''} ${it.small ? 'is-small' : ''}`}
          onClick={it.onClick}
          title={it.locked ? t('common.soon') : it.label}
        >
          <PixelIcon name={it.icon} size={it.small ? 20 : 28} />
          {!it.small && <span>{it.label}</span>}
          {it.locked && <PixelIcon className="bl-rail__lock" name="lock" size={14} />}
          {it.badge > 0 && <span className="bl-rail__badge bl-num">{it.badge}</span>}
        </button>
      ))}
    </nav>
  );
}

/** Botão Invocar: uma caixa de pizza. Pisca quando há invocação grátis. */
export function PizzaBoxButton({ free, onClick }) {
  return (
    <button type="button" className={`bl-pizzabox ${free > 0 ? 'is-free' : ''}`} onClick={onClick}>
      <span className="bl-pizzabox__steam" />
      <span className="bl-pizzabox__lid">
        <span className="bl-pizzabox__logo">
          <PixelIcon name="pizza" size={40} />
        </span>
      </span>
      <span className="bl-pizzabox__label bl-outline">{t('btn.summon')}</span>
      {free > 0 && <span className="bl-pizzabox__badge">{t('hud.free', { n: free })}</span>}
    </button>
  );
}

export function IdleChest({ pending, onClick }) {
  if (!pending) return null;
  return (
    <button type="button" className="bl-idlechest" onClick={onClick} title={t('idle.title')}>
      <PixelIcon name="chest" size={44} />
      <span className="bl-idlechest__label bl-outline">{t('idle.short')}</span>
    </button>
  );
}

export function EmptySlot({ onClick, width = 124 }) {
  return (
    <button type="button" className="bl-emptyslot" style={{ width }} onClick={onClick}>
      <span className="bl-emptyslot__plus">+</span>
      <span className="bl-label">{t('hud.emptySlot')}</span>
    </button>
  );
}
