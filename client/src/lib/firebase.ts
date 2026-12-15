import { initializeApp } from 'firebase/app';
import { Auth, connectAuthEmulator, getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    !firebaseConfig.apiKey.startsWith('your-')
);

let authInstance: Auth | null = null;

export function getClientAuth(): Auth | null {
  if (!isFirebaseConfigured && import.meta.env.VITE_USE_FIREBASE_EMULATOR !== 'true') {
    return null;
  }
  if (!authInstance) {
    const app = initializeApp({
      ...firebaseConfig,
      apiKey: firebaseConfig.apiKey || 'demo-api-key',
      projectId: firebaseConfig.projectId || 'techlifa-crm-dev',
    });
    authInstance = getAuth(app);
    if (import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true') {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', {
        disableWarnings: true,
      });
    }
  }
  return authInstance;
}
