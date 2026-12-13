// Janela sobre o jogo: fundo de toalha escurecida + painel com faixa tricolor.
import { useEffect } from 'react';
import { Panel } from './kit.jsx';

export function Modal({ title, children, onClose, width = 520 }) {
  useEffect(() => {
    if (!onClose) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="bl-modal" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <Panel title={title} style={{ width, maxWidth: '94%', position: 'relative' }}>
        {onClose && (
          <button type="button" className="bl-modal__close" onClick={onClose} aria-label="Fechar">
            ×
          </button>
        )}
        <div className="bl-modal__content">{children}</div>
      </Panel>
    </div>
  );
}

/** Avisos rápidos empilhados no centro da tela. */
export function Toasts({ items }) {
  return (
    <div className="bl-toasts">
      {items.map((t) => (
        <div key={t.id} className={`bl-toast ${t.kind ? `bl-toast--${t.kind}` : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
