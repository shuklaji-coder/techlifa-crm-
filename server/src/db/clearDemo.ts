import { Firestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'url';
import { getFirestoreDb } from '../config/firebase.js';

const COLLECTIONS_TO_CLEAR = [
  'leads',
  'lead_activities',
  'follow_ups',
  'deals',
  'employee_tasks',
  'notifications',
  'audit_logs',
];

async function deleteCollection(db: Firestore, name: string): Promise<number> {
  let deleted = 0;
  while (true) {
    const snap = await db.collection(name).limit(400).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
      deleted += 1;
    }
    await batch.commit();
  }
  return deleted;
}

export async function clearDemoAndResetCounters(db: Firestore): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const col of COLLECTIONS_TO_CLEAR) {
    counts[col] = await deleteCollection(db, col);
  }
  await db.collection('counters').doc('leads').set({ seq: 0 });
  return counts;
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  const db = getFirestoreDb();
  clearDemoAndResetCounters(db)
    .then((counts) => {
      console.log('Cleared demo data & reset TL-00001 counter:', counts);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Failed to clear demo data:', err);
      process.exit(1);
    });
}
