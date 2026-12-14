// Tela de entrada: login, cadastro e "esqueci a senha" (Firebase Auth, e-mail e senha).
import { useState } from 'react';
import { t } from '../i18n/index.js';
import { Button, Panel } from '../ui/kit.jsx';
import { Stage } from '../ui/Stage.jsx';
import { authErrorKey, login, register, resetPassword } from '../storage/firebase.js';
import '../ui/auth.css';

const MIN_PASSWORD = 6; // mínimo do Firebase Auth

export function LoginScreen() {
  const [mode, setMode] = useState('login'); // login | register | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { kind: 'error'|'ok', text }

  const go = (m) => {
    setMode(m);
    setMsg(null);
    setPassword('');
    setConfirm('');
  };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setMsg(null);
    if (mode === 'register') {
      if (password.length < MIN_PASSWORD) return setMsg({ kind: 'error', text: t('auth.err.weak') });
      if (password !== confirm) return setMsg({ kind: 'error', text: t('auth.err.mismatch') });
    }
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else if (mode === 'register') await register(email, password);
      else {
        await resetPassword(email);
        setMsg({ kind: 'ok', text: t('auth.resetSent', { email: email.trim() }) });
      }
      // login/cadastro ok: o App percebe a conta e abre o jogo
    } catch (err) {
      setMsg({ kind: 'error', text: t(authErrorKey(err)) });
    } finally {
      setBusy(false);
    }
  };

  const title = { login: t('auth.login'), register: t('auth.register'), reset: t('auth.reset') }[mode];

  return (
    <Stage>
      <div className="bl-auth">
        <h1 className="bl-auth__logo">
          <img src="/logo.webp" alt={t('game.title')} width="1000" height="643" />
        </h1>
        <Panel title={title} style={{ width: 460 }}>
          {mode !== 'reset' && (
            <div className="bl-seg bl-auth__tabs">
              <Button small variant={mode === 'login' ? 'primary' : 'neutral'} onClick={() => go('login')}>
                {t('auth.login')}
              </Button>
              <Button small variant={mode === 'register' ? 'primary' : 'neutral'} onClick={() => go('register')}>
                {t('auth.register')}
              </Button>
            </div>
          )}
          <form className="bl-auth__form" onSubmit={submit} noValidate>
            <label htmlFor="auth-email">{t('auth.email')}</label>
            <input
              id="auth-email"
              className="bl-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
            {mode !== 'reset' && (
              <>
                <label htmlFor="auth-pass">{t('auth.password')}</label>
                <input
                  id="auth-pass"
                  className="bl-input"
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </>
            )}
            {mode === 'register' && (
              <>
                <label htmlFor="auth-confirm">{t('auth.confirm')}</label>
                <input
                  id="auth-confirm"
                  className="bl-input"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
                <span className="bl-label">{t('auth.passwordHint', { n: MIN_PASSWORD })}</span>
              </>
            )}
            {mode === 'reset' && <span className="bl-label">{t('auth.resetHint')}</span>}

            {msg && (
              <div className={`bl-auth__msg bl-auth__msg--${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>
                {msg.text}
              </div>
            )}

            <button type="submit" className="bl-btn bl-btn--primary bl-auth__submit" disabled={busy || !email.trim()}>
              {busy ? t('auth.wait') : { login: t('auth.enter'), register: t('auth.create'), reset: t('auth.send') }[mode]}
            </button>
          </form>
          <div className="bl-auth__links">
            {mode === 'login' && (
              <button type="button" className="bl-auth__link" onClick={() => go('reset')}>
                {t('auth.forgot')}
              </button>
            )}
            {mode === 'reset' && (
              <button type="button" className="bl-auth__link" onClick={() => go('login')}>
                {t('auth.backToLogin')}
              </button>
            )}
          </div>
        </Panel>
      </div>
    </Stage>
  );
}
