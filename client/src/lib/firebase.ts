import { initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, getAuth } from 'firebase/auth';

function cleanEnv(val: string | undefined, fallback: string): string {
  const cleaned = (val ?? '').trim().replace(/^["']|["']$/g, '');
  if (!cleaned || cleaned.startsWith('your-')) return fallback;
  return cleaned;
}

// Public Firebase Web App config (safe for browser bundles; backend secrets stay on server)
const firebaseConfig = {
  apiKey: cleanEnv(
    import.meta.env.VITE_FIREBASE_API_KEY,
    'AIzaSyDtAyJPKuyBGW625IpNFItGHSH8RgODVrw'
  ),
  authDomain: cleanEnv(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    'techlifa-crm.firebaseapp.com'
  ),
  projectId: cleanEnv(import.meta.env.VITE_FIREBASE_PROJECT_ID, 'techlifa-crm'),
  appId: cleanEnv(
    import.meta.env.VITE_FIREBASE_APP_ID,
    '1:988051473581:web:67a5b6dc10eb52d933b224'
  ),
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let authInstance: Auth | null = null;

export function getClientAuth(): Auth | null {
  if (!isFirebaseConfigured && import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true') {
    return null;
  }
  if (!authInstance) {
    const app = initializeApp(firebaseConfig);
    authInstance = getAuth(app);
    if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', {
        disableWarnings: true,
      });
    }
  }
  return authInstance;
}
