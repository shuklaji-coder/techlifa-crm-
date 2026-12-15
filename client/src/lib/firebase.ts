import { initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, getAuth } from 'firebase/auth';

function pickValid(val: string | undefined, pattern: RegExp, fallback: string): string {
  const cleaned = (val ?? '').trim().replace(/^["']|["']$/g, '');
  return pattern.test(cleaned) ? cleaned : fallback;
}

// Public Firebase Web App config (safe for browser bundles; backend secrets stay on server)
const firebaseConfig = {
  apiKey: pickValid(
    import.meta.env.VITE_FIREBASE_API_KEY,
    /^AIza[0-9A-Za-z_-]{35}$/,
    'AIzaSyDtAyJPKuyBGW625IpNFItGHSH8RgODVrw'
  ),
  authDomain: pickValid(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    /^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/,
    'techlifa-crm.firebaseapp.com'
  ),
  projectId: pickValid(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    /^[a-z0-9-]+$/,
    'techlifa-crm'
  ),
  appId: pickValid(
    import.meta.env.VITE_FIREBASE_APP_ID,
    /^1:\d+:web:[a-f0-9]+$/i,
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
    try {
      const app = initializeApp(firebaseConfig);
      authInstance = getAuth(app);
      if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
        connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', {
          disableWarnings: true,
        });
      }
    } catch (err) {
      console.error('Firebase initialization error:', err);
      return null;
    }
  }
  return authInstance;
}
