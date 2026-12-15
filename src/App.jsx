import { useEffect, useState } from 'react';
import { BattleScreen } from './pages/BattleScreen.jsx';
import { DebugPage } from './pages/DebugPage.jsx';
import { LoginScreen } from './pages/LoginScreen.jsx';
import { UiKitPage } from './pages/UiKitPage.jsx';
import { firebaseReady, logout, playerStore, watchUser } from './storage/firebase.js';
import { setCloudStorage } from './storage/index.js';
import { setTestAccount } from './storage/testMode.js';
import { t } from './i18n/index.js';
import { Stage } from './ui/Stage.jsx';
import './ui/auth.css';

const ROUTES = {
  '/debug': DebugPage,
  '/ui-kit': UiKitPage,
};

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const Page = ROUTES[path];
  if (Page) return <Page />;
  // sem Firebase configurado (.env.local), o jogo segue no modo local, sem login
  return firebaseReady ? <AccountGate /> : <BattleScreen />;
}

/** Só abre o jogo com uma conta logada; o save passa a ser o da conta, no Firestore. */
function AccountGate() {
  const [user, setUser] = useState(undefined); // undefined = ainda verificando

  useEffect(() => {
    let last = 0;
    return watchUser(async (u) => {
      const turn = ++last;
      await setTestAccount(u?.email); // recursos infinitos só na conta liberada
      if (turn !== last) return; // trocou de conta enquanto conferia
      if (u) setCloudStorage(u.uid, playerStore(u.uid));
      setUser(u ?? null);
    });
  }, []);

  if (user === undefined)
    return (
      <Stage>
        <div className="bl-auth__splash bl-outline">{t('common.loading')}</div>
      </Stage>
    );
  if (!user) return <LoginScreen />;
  return <BattleScreen key={user.uid} account={{ email: user.email, logout }} />;
}
