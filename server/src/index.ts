import { createApp } from './app.js';
import { env } from './config/env.js';
import { getFirebaseAuth, getFirestoreDb } from './config/firebase.js';
import { seedCoreData } from './db/seedCore.js';
import { seedDemoData } from './db/seedDemo.js';

async function bootstrap() {
  const db = getFirestoreDb();
  const auth = getFirebaseAuth();

  if (process.env.AUTO_SEED !== 'false') {
    try {
      await seedCoreData(db, auth);
      if (env.seedDemoData) {
        await seedDemoData(db, auth);
      }
    } catch (err) {
      console.warn(
        'Skipping automatic Firebase seed (configure Firebase credentials or emulator in .env):',
        err instanceof Error ? err.message : err
      );
    }
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`Techlifa CRM Firebase API running on http://localhost:${env.port}`);
  });
}

if (!process.env.VERCEL) {
  bootstrap();
}

export default createApp();
