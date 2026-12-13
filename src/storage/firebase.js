// Firebase (Auth + Firestore). A configuração vem do .env.local (veja .env.example).
// Sem configuração, o jogo roda no modo local de antes (sem login).
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, setDoc } from 'firebase/firestore';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const firebaseReady = Boolean(config.apiKey && config.projectId && config.appId);

let fb = null;
function firebase() {
  if (!fb) {
    const app = initializeApp(config);
    const auth = getAuth(app);
    auth.languageCode = 'pt-BR'; // e-mail de "esqueci a senha" em português
    // cache local do Firestore: o jogo abre offline e as gravações sobem quando a rede volta
    const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    fb = { app, auth, db };
  }
  return fb;
}

/** Documento players/{uid} com o save do jogador (as regras do Firestore só liberam o dono). */
export function playerStore(uid) {
  const ref = doc(firebase().db, 'players', uid);
  return {
    async read() {
      const snap = await getDoc(ref);
      return snap.exists() ? snap.data() : null;
    },
    write: (rec) => setDoc(ref, rec),
    remove: () => deleteDoc(ref),
  };
}

export const watchUser = (cb) => onAuthStateChanged(firebase().auth, cb);
export const login = (email, password) => signInWithEmailAndPassword(firebase().auth, email.trim(), password);
export const register = (email, password) => createUserWithEmailAndPassword(firebase().auth, email.trim(), password);
export const resetPassword = (email) => sendPasswordResetEmail(firebase().auth, email.trim());
export const logout = () => signOut(firebase().auth);

const ERRORS = {
  'auth/invalid-email': 'auth.err.email',
  'auth/missing-email': 'auth.err.email',
  'auth/missing-password': 'auth.err.password',
  'auth/invalid-credential': 'auth.err.credential',
  'auth/wrong-password': 'auth.err.credential',
  'auth/user-not-found': 'auth.err.credential',
  'auth/user-disabled': 'auth.err.disabled',
  'auth/email-already-in-use': 'auth.err.inUse',
  'auth/weak-password': 'auth.err.weak',
  'auth/too-many-requests': 'auth.err.tooMany',
  'auth/network-request-failed': 'auth.err.network',
  'auth/operation-not-allowed': 'auth.err.disabledProvider',
};

/** Chave de i18n para um erro do Firebase Auth. */
export function authErrorKey(err) {
  const code = err?.code ?? '';
  if (ERRORS[code]) return ERRORS[code];
  // chave/projeto errados no .env.local
  if (code.startsWith('auth/api-key') || code === 'auth/invalid-api-key' || code === 'auth/configuration-not-found') return 'auth.err.config';
  return 'auth.err.generic';
}
