import { Firestore } from 'firebase-admin/firestore';
import { nowUtcIso } from '../utils/normalize.js';

export interface AuditEntryInput {
  actorId: string;
  actorName: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown> | null;
  reason?: string | null;
  ipAddress?: string | null;
}

export async function writeAuditLog(db: Firestore, input: AuditEntryInput): Promise<void> {
  await db.collection('audit_logs').add({
    actor_id: input.actorId,
    actor_name: input.actorName,
    actor_email: input.actorEmail,
    action: input.action,
    entity_type: input.entityType,
    entity_id: String(input.entityId),
    details: input.details ?? null,
    reason: input.reason ?? null,
    ip_address: input.ipAddress ?? null,
    created_at: nowUtcIso(),
  });
}

export async function listAuditLogs(
  db: Firestore,
  filters: {
    actorId?: string;
    entityType?: string;
    action?: string;
    limit?: number;
    offset?: number;
  }
) {
  const snap = await db.collection('audit_logs').orderBy('created_at', 'desc').get();

  let items = snap.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;

  if (filters.actorId) {
    items = items.filter((i) => i.actor_id === filters.actorId);
  }
  if (filters.entityType) {
    items = items.filter((i) => i.entity_type === filters.entityType);
  }
  if (filters.action) {
    items = items.filter((i) => i.action === filters.action);
  }

  const total = items.length;
  const offset = filters.offset ?? 0;
  const limit = Math.min(filters.limit ?? 60, 200);

  return {
    items: items.slice(offset, offset + limit),
    total,
  };
}
