import { Firestore } from 'firebase-admin/firestore';
import { pathToFileURL } from 'url';
import { env } from '../config/env.js';
import { AuthVerifier, getFirebaseAuth, getFirestoreDb } from '../config/firebase.js';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { nowUtcIso } from '../utils/normalize.js';

export interface SeededUsers {
  rohanId: string;
  atharvId: string;
  ayaanId: string;
  ashwiniId: string;
}

export async function seedCoreData(db: Firestore, auth: AuthVerifier): Promise<SeededUsers> {
  // Fast-path: if core users and stages already exist in Firestore, skip Firebase Auth round-trips on startup
  const existingUsersSnap = await db.collection('users').get();
  const byEmail = new Map<string, string>();
  for (const doc of existingUsersSnap.docs) {
    const email = doc.data()?.email;
    if (typeof email === 'string') byEmail.set(email.toLowerCase(), doc.id);
  }
  const rohanExisting = byEmail.get('rohan@techlifa.com');
  const atharvExisting = byEmail.get('atharv@techlifa.com');
  const ayaanExisting = byEmail.get('ayaan@techlifa.com');
  const ashwiniExisting = byEmail.get('ashwini@techlifa.com');

  if (rohanExisting && atharvExisting && ayaanExisting && ashwiniExisting) {
    return {
      rohanId: rohanExisting,
      atharvId: atharvExisting,
      ayaanId: ayaanExisting,
      ashwiniId: ashwiniExisting,
    };
  }

  const now = nowUtcIso();

  // Seed pipeline stages in Firestore
  const batch = db.batch();
  for (const s of PIPELINE_STAGES) {
    batch.set(
      db.collection('pipeline_stages').doc(s.slug),
      {
        slug: s.slug,
        name: s.name,
        sort_order: s.sortOrder,
        is_won: s.isWon,
        is_lost: s.isLost,
        color_hex: s.colorHex,
      },
      { merge: true }
    );
  }
  batch.set(
    db.collection('roles').doc('SUPER_ADMIN'),
    { name: 'SUPER_ADMIN', description: 'Founder / Super Admin with full company visibility' },
    { merge: true }
  );
  batch.set(
    db.collection('roles').doc('EMPLOYEE'),
    { name: 'EMPLOYEE', description: 'Sales, Lead Gen, or Client Communication Employee' },
    { merge: true }
  );
  await batch.commit();

  const counterRef = db.collection('counters').doc('leads');
  const counterSnap = await counterRef.get();
  if (!counterSnap.exists) {
    await counterRef.set({ seq: 0 });
  }

  const upsertTeamMember = async (
    name: string,
    email: string,
    role: 'SUPER_ADMIN' | 'EMPLOYEE',
    designation: string,
    canAccessContentTasks: boolean
  ): Promise<string> => {
    let uid: string;
    try {
      const existingAuth = await auth.getUserByEmail(email);
      uid = existingAuth.uid;
    } catch {
      const created = await auth.createUser({
        email,
        password: env.seedDefaultPassword,
        displayName: name,
        disabled: false,
      });
      uid = created.uid;
    }

    await auth.setCustomUserClaims(uid, { role }).catch(() => undefined);

    const userRef = db.collection('users').doc(uid);
    const existingDoc = await userRef.get();
    if (!existingDoc.exists) {
      await userRef.set({
        id: uid,
        name,
        email,
        role,
        designation,
        can_access_content_tasks: canAccessContentTasks,
        is_active: true,
        created_at: now,
        updated_at: now,
      });
    }

    return uid;
  };

  const rohanId = await upsertTeamMember(
    'Rohan Shukla',
    'rohan@techlifa.com',
    'SUPER_ADMIN',
    'Founder / Super Admin',
    true
  );
  const atharvId = await upsertTeamMember(
    'Atharv',
    'atharv@techlifa.com',
    'EMPLOYEE',
    'Lead Generation & Cold Calling',
    false
  );
  const ayaanId = await upsertTeamMember(
    'Ayaan',
    'ayaan@techlifa.com',
    'EMPLOYEE',
    'Lead Generation & Outreach',
    false
  );
  const ashwiniId = await upsertTeamMember(
    'Ashwini Soni',
    'ashwini@techlifa.com',
    'EMPLOYEE',
    'Content Creation & Client Communication',
    true
  );

  return { rohanId, atharvId, ayaanId, ashwiniId };
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  const db = getFirestoreDb();
  const auth = getFirebaseAuth();
  seedCoreData(db, auth)
    .then((users) => {
      console.log('Core Firebase Auth & Firestore data seeded:', users);
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
