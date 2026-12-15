import { cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { Auth, getAuth } from 'firebase-admin/auth';
import { Firestore, getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const currentDir =
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

export interface AuthVerifier {
  verifyIdToken(idToken: string): Promise<{ uid: string; email?: string }>;
  createUser(props: {
    email: string;
    password: string;
    displayName: string;
    disabled?: boolean;
  }): Promise<{ uid: string }>;
  getUserByEmail(email: string): Promise<{ uid: string }>;
  updateUser(
    uid: string,
    props: { displayName?: string; disabled?: boolean; password?: string }
  ): Promise<unknown>;
  setCustomUserClaims(uid: string, claims: Record<string, unknown>): Promise<void>;
}

let customDb: Firestore | null = null;
let customAuth: AuthVerifier | null = null;

function ensureAppInitialized(): void {
  if (getApps().length > 0) return;

  if (env.firebaseServiceAccountJson.trim()) {
    let raw = env.firebaseServiceAccountJson.trim();
    if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) {
      try {
        raw = JSON.parse(raw);
      } catch {
        raw = raw.slice(1, -1);
      }
    }
    const parsed = JSON.parse(raw) as ServiceAccount & { private_key?: string };
    if (parsed.privateKey && parsed.privateKey.includes('\\n')) {
      parsed.privateKey = parsed.privateKey.replace(/\\n/g, '\n');
    }
    if (parsed.private_key && parsed.private_key.includes('\\n')) {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    initializeApp({
      credential: cert(parsed),
      projectId: parsed.projectId ?? env.firebaseProjectId,
    });
    return;
  }

  if (env.firebaseServiceAccountPath.trim()) {
    const resolved = path.isAbsolute(env.firebaseServiceAccountPath)
      ? env.firebaseServiceAccountPath
      : path.resolve(currentDir, '../../..', env.firebaseServiceAccountPath);
    if (fs.existsSync(resolved)) {
      const parsed = JSON.parse(fs.readFileSync(resolved, 'utf8')) as ServiceAccount;
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.projectId ?? env.firebaseProjectId,
      });
      return;
    }
  }

  // Works automatically in Firebase Cloud Functions, Cloud Run, GOOGLE_APPLICATION_CREDENTIALS,
  // or local Firebase Emulators (FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST)
  initializeApp({ projectId: env.firebaseProjectId });
}

export function getFirestoreDb(): Firestore {
  if (customDb) return customDb;
  ensureAppInitialized();
  return getFirestore();
}

export function getFirebaseAuth(): AuthVerifier {
  if (customAuth) return customAuth;
  ensureAppInitialized();
  return getAuth() as Auth;
}

export function setFirebaseForTesting(db: Firestore, auth: AuthVerifier): void {
  customDb = db;
  customAuth = auth;
}
