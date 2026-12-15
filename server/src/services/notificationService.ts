import { Firestore } from 'firebase-admin/firestore';
import { nowUtcIso } from '../utils/normalize.js';

export type NotificationType =
  | 'NEW_LEAD'
  | 'LEAD_ASSIGNED'
  | 'LEAD_REASSIGNED'
  | 'FOLLOWUP_DUE'
  | 'FOLLOWUP_OVERDUE'
  | 'DEAL_WON'
  | 'DEAL_LOST'
  | 'ADMIN_ANNOUNCEMENT';

export async function createNotification(
  db: Firestore,
  input: {
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    leadId?: string | null;
    leadCode?: string | null;
    createdBy?: string | null;
    createdByName?: string | null;
  }
): Promise<void> {
  await db.collection('notifications').add({
    user_id: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    lead_id: input.leadId ?? null,
    lead_code: input.leadCode ?? null,
    is_read: false,
    created_by: input.createdBy ?? null,
    created_by_name: input.createdByName ?? null,
    created_at: nowUtcIso(),
  });
}

export async function notifySuperAdmins(
  db: Firestore,
  input: {
    type: NotificationType;
    title: string;
    message: string;
    leadId?: string | null;
    leadCode?: string | null;
    createdBy?: string | null;
    createdByName?: string | null;
    excludeUserId?: string;
  }
): Promise<void> {
  const adminsSnap = await db
    .collection('users')
    .where('role', '==', 'SUPER_ADMIN')
    .where('is_active', '==', true)
    .get();

  const tasks: Promise<void>[] = [];
  for (const doc of adminsSnap.docs) {
    if (input.excludeUserId && doc.id === input.excludeUserId) continue;
    tasks.push(
      createNotification(db, {
        userId: doc.id,
        type: input.type,
        title: input.title,
        message: input.message,
        leadId: input.leadId,
        leadCode: input.leadCode,
        createdBy: input.createdBy,
        createdByName: input.createdByName,
      })
    );
  }
  await Promise.all(tasks);
}

export async function listUserNotifications(db: Firestore, userId: string, limit = 50) {
  const snap = await db.collection('notifications').where('user_id', '==', userId).get();

  const items = snap.docs
    .map((doc) => ({
      id: doc.id,
      ...(doc.data() as Record<string, unknown>),
    }) as Record<string, unknown>)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));

  const unreadCount = items.filter((i) => !i.is_read).length;

  return {
    items: items.slice(0, limit).map((i) => ({ ...i, is_read: Boolean(i.is_read) })),
    unreadCount,
  };
}
