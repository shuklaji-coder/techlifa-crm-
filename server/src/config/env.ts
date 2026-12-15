import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const currentDir =
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

dotenv.config({ path: path.resolve(currentDir, '../../../.env') });

export const env = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? 'techlifa-crm',
  firebaseServiceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH ?? '',
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? '',
  seedDefaultPassword: process.env.SEED_DEFAULT_PASSWORD ?? 'Techlifa@2026',
  seedDemoData: (process.env.SEED_DEMO_DATA ?? 'true').toLowerCase() === 'true',
};
