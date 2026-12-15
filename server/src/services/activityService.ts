import { Firestore } from 'firebase-admin/firestore';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { AuthUser } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { nowUtcIso } from '../utils/normalize.js';
import { assertLeadAccess, changeLeadStage, getLeadDetail } from './leadService.js';

const OUTREACH_TYPES = new Set([
  'Phone Call',
  'WhatsApp Message',
  'Email',
  'Meeting',
  'Proposal Sent',
  'Follow-up',
]);

export async function addLeadActivity(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  input: {
    activityType: string;
    description: string;
    newStageSlug?: string;
    lostReason?: string;
    dealValue?: number;
    nextFollowUpAt?: string | null;
    followUpPriority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    followUpNotes?: string;
  },
  ipAddress?: string
) {
  const lead = await assertLeadAccess(db, actor, leadId);
  const now = nowUtcIso();
  const nextFollowUpIso = input.nextFollowUpAt
    ? new Date(input.nextFollowUpAt).toISOString()
    : null;

  if (input.newStageSlug && input.newStageSlug !== lead.stage_slug) {
    await changeLeadStage(
      db,
      actor,
      leadId,
      {
        stageSlug: input.newStageSlug,
        lostReason: input.lostReason,
        dealValue: input.dealValue,
      },
      ipAddress
    );
  }

  const targetStage = input.newStageSlug
    ? PIPELINE_STAGES.find((s) => s.slug === input.newStageSlug) ?? null
    : null;

  const actRef = db.collection('lead_activities').doc();
  await actRef.set({
    id: actRef.id,
    lead_id: leadId,
    activity_type: input.activityType,
    description: input.description.trim(),
    created_by: actor.id,
    created_by_name: actor.name,
    created_by_designation: actor.designation,
    previous_stage_slug: targetStage ? String(lead.stage_slug) : null,
    previous_stage_name: targetStage ? String(lead.stage_name) : null,
    new_stage_slug: targetStage ? targetStage.slug : null,
    new_stage_name: targetStage ? targetStage.name : null,
    next_follow_up_at: nextFollowUpIso,
    created_at: now,
  });

  const updateLastContact = OUTREACH_TYPES.has(input.activityType);
  const leadUpdates: Record<string, unknown> = { updated_at: now };
  if (updateLastContact) leadUpdates.last_contact_at = now;
  if (nextFollowUpIso) leadUpdates.next_follow_up_at = nextFollowUpIso;

  await db.collection('leads').doc(leadId).update(leadUpdates);

  if (nextFollowUpIso) {
    const fuRef = db.collection('follow_ups').doc();
    await fuRef.set({
      id: fuRef.id,
      lead_id: leadId,
      lead_code: lead.lead_code,
      business_name: lead.business_name,
      contact_person: lead.contact_person ?? null,
      phone: lead.phone,
      stage_name: targetStage?.name ?? lead.stage_name,
      stage_color: targetStage?.colorHex ?? lead.stage_color,
      assigned_to: lead.assigned_to,
      assigned_to_name: lead.assigned_to_name,
      created_by: actor.id,
      created_by_name: actor.name,
      due_at: nextFollowUpIso,
      priority: input.followUpPriority ?? 'MEDIUM',
      notes: input.followUpNotes?.trim() || input.description.trim(),
      status: 'PENDING',
      completed_at: null,
      completion_activity_id: null,
      created_at: now,
      updated_at: now,
    });
  }

  return getLeadDetail(db, actor, leadId);
}

export async function listFollowUps(
  db: Firestore,
  actor: AuthUser,
  filters: {
    bucket?: 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';
    assignedTo?: string;
    priority?: string;
  }
) {
  let q: FirebaseFirestore.Query = db.collection('follow_ups');
  if (actor.role !== 'SUPER_ADMIN') {
    q = q.where('assigned_to', '==', actor.id);
  } else if (filters.assignedTo) {
    q = q.where('assigned_to', '==', filters.assignedTo);
  }

  const [fuSnap, leadsSnap] = await Promise.all([
    q.get(),
    db.collection('leads').where('is_archived', '==', 0).get(),
  ]);

  const activeLeadIds = new Set(leadsSnap.docs.map((d) => d.id));
  const nowIso = nowUtcIso();

  const IST_MS = 5.5 * 3600 * 1000;
  const istNow = new Date(Date.now() + IST_MS);
  const startTodayUtc = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 0, 0, 0, 0) -
      IST_MS
  ).toISOString();
  const endTodayUtc = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate(), 23, 59, 59, 999) -
      IST_MS
  ).toISOString();

  let items = fuSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>)
    .filter((f) => activeLeadIds.has(String(f.lead_id)));

  if (filters.priority) {
    items = items.filter((f) => f.priority === filters.priority);
  }

  if (filters.bucket === 'overdue') {
    items = items.filter((f) => f.status === 'PENDING' && String(f.due_at) < nowIso);
  } else if (filters.bucket === 'today') {
    items = items.filter(
      (f) =>
        f.status === 'PENDING' &&
        String(f.due_at) >= startTodayUtc &&
        String(f.due_at) <= endTodayUtc
    );
  } else if (filters.bucket === 'upcoming') {
    items = items.filter((f) => f.status === 'PENDING' && String(f.due_at) > endTodayUtc);
  } else if (filters.bucket === 'completed') {
    items = items.filter((f) => f.status === 'COMPLETED');
  }

  items.sort((a, b) => {
    const pa = a.status === 'PENDING' ? 0 : 1;
    const pb = b.status === 'PENDING' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return String(a.due_at).localeCompare(String(b.due_at));
  });

  return items.map((item) => ({
    ...item,
    is_overdue: item.status === 'PENDING' && String(item.due_at) < nowIso,
  }));
}

export async function createFollowUp(
  db: Firestore,
  actor: AuthUser,
  input: {
    leadId: string;
    dueAt: string;
    priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    notes?: string;
  }
) {
  const lead = await assertLeadAccess(db, actor, input.leadId);
  const dueIso = new Date(input.dueAt).toISOString();
  const now = nowUtcIso();

  const fuRef = db.collection('follow_ups').doc();
  const fuData = {
    id: fuRef.id,
    lead_id: input.leadId,
    lead_code: lead.lead_code,
    business_name: lead.business_name,
    contact_person: lead.contact_person ?? null,
    phone: lead.phone,
    stage_name: lead.stage_name,
    stage_color: lead.stage_color,
    assigned_to: lead.assigned_to,
    assigned_to_name: lead.assigned_to_name,
    created_by: actor.id,
    created_by_name: actor.name,
    due_at: dueIso,
    priority: input.priority,
    notes: input.notes?.trim() || null,
    status: 'PENDING',
    completed_at: null,
    completion_activity_id: null,
    created_at: now,
    updated_at: now,
  };

  await fuRef.set(fuData);
  await db.collection('leads').doc(input.leadId).update({
    next_follow_up_at: dueIso,
    updated_at: now,
  });

  const actRef = db.collection('lead_activities').doc();
  await actRef.set({
    id: actRef.id,
    lead_id: input.leadId,
    activity_type: 'Follow-up',
    description: `Follow-up scheduled for ${dueIso}${input.notes ? `: ${input.notes.trim()}` : '.'}`,
    created_by: actor.id,
    created_by_name: actor.name,
    created_by_designation: actor.designation,
    previous_stage_slug: null,
    previous_stage_name: null,
    new_stage_slug: null,
    new_stage_name: null,
    next_follow_up_at: dueIso,
    created_at: now,
  });

  return fuData;
}

export async function completeFollowUp(
  db: Firestore,
  actor: AuthUser,
  followUpId: string,
  input: {
    activityType: string;
    outcomeDescription: string;
    nextFollowUpAt?: string | null;
    nextFollowUpPriority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  }
) {
  const fuSnap = await db.collection('follow_ups').doc(followUpId).get();
  if (!fuSnap.exists) {
    throw new AppError(404, 'FOLLOWUP_NOT_FOUND', 'Follow-up not found');
  }
  const fu = fuSnap.data() as Record<string, unknown>;
  const lead = await assertLeadAccess(db, actor, String(fu.lead_id));

  if (!input.outcomeDescription || input.outcomeDescription.trim().length < 3) {
    throw new AppError(
      400,
      'ACTIVITY_REQUIRED',
      'Cannot mark a follow-up completed without an activity record description'
    );
  }

  const now = nowUtcIso();
  const nextIso = input.nextFollowUpAt ? new Date(input.nextFollowUpAt).toISOString() : null;

  await db.runTransaction(async (tx) => {
    const actRef = db.collection('lead_activities').doc();
    tx.set(actRef, {
      id: actRef.id,
      lead_id: String(fu.lead_id),
      activity_type: input.activityType,
      description: `[Follow-up Completed] ${input.outcomeDescription.trim()}`,
      created_by: actor.id,
      created_by_name: actor.name,
      created_by_designation: actor.designation,
      previous_stage_slug: null,
      previous_stage_name: null,
      new_stage_slug: null,
      new_stage_name: null,
      next_follow_up_at: nextIso,
      created_at: now,
    });

    tx.update(db.collection('follow_ups').doc(followUpId), {
      status: 'COMPLETED',
      completed_at: now,
      completion_activity_id: actRef.id,
      updated_at: now,
    });

    if (nextIso) {
      const nextFuRef = db.collection('follow_ups').doc();
      tx.set(nextFuRef, {
        id: nextFuRef.id,
        lead_id: String(fu.lead_id),
        lead_code: lead.lead_code,
        business_name: lead.business_name,
        contact_person: lead.contact_person ?? null,
        phone: lead.phone,
        stage_name: lead.stage_name,
        stage_color: lead.stage_color,
        assigned_to: fu.assigned_to,
        assigned_to_name: fu.assigned_to_name,
        created_by: actor.id,
        created_by_name: actor.name,
        due_at: nextIso,
        priority: input.nextFollowUpPriority ?? 'MEDIUM',
        notes: input.outcomeDescription.trim(),
        status: 'PENDING',
        completed_at: null,
        completion_activity_id: null,
        created_at: now,
        updated_at: now,
      });
    }
  });

  const remaining = await db
    .collection('follow_ups')
    .where('lead_id', '==', String(fu.lead_id))
    .where('status', '==', 'PENDING')
    .get();

  const sortedRemaining = remaining.docs
    .map((d) => String(d.data().due_at))
    .sort((a, b) => a.localeCompare(b));

  await db
    .collection('leads')
    .doc(String(fu.lead_id))
    .update({
      last_contact_at: now,
      next_follow_up_at: sortedRemaining[0] ?? null,
      updated_at: now,
    });

  const updated = await db.collection('follow_ups').doc(followUpId).get();
  return { id: updated.id, ...updated.data() };
}

export async function rescheduleFollowUp(
  db: Firestore,
  actor: AuthUser,
  followUpId: string,
  input: {
    dueAt: string;
    priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
    notes?: string;
  }
) {
  const fuSnap = await db.collection('follow_ups').doc(followUpId).get();
  if (!fuSnap.exists) {
    throw new AppError(404, 'FOLLOWUP_NOT_FOUND', 'Follow-up not found');
  }
  const fu = fuSnap.data() as Record<string, unknown>;
  await assertLeadAccess(db, actor, String(fu.lead_id));

  const dueIso = new Date(input.dueAt).toISOString();
  const now = nowUtcIso();

  await db.collection('follow_ups').doc(followUpId).update({
    due_at: dueIso,
    priority: input.priority ?? fu.priority,
    notes: input.notes?.trim() ?? fu.notes,
    status: 'PENDING',
    updated_at: now,
  });

  const actRef = db.collection('lead_activities').doc();
  await actRef.set({
    id: actRef.id,
    lead_id: String(fu.lead_id),
    activity_type: 'Follow-up',
    description: `Follow-up rescheduled to ${dueIso}.${input.notes ? ` Note: ${input.notes.trim()}` : ''}`,
    created_by: actor.id,
    created_by_name: actor.name,
    created_by_designation: actor.designation,
    previous_stage_slug: null,
    previous_stage_name: null,
    new_stage_slug: null,
    new_stage_name: null,
    next_follow_up_at: dueIso,
    created_at: now,
  });

  const remaining = await db
    .collection('follow_ups')
    .where('lead_id', '==', String(fu.lead_id))
    .where('status', '==', 'PENDING')
    .get();
  const sortedRemaining = remaining.docs
    .map((d) => String(d.data().due_at))
    .sort((a, b) => a.localeCompare(b));

  await db
    .collection('leads')
    .doc(String(fu.lead_id))
    .update({
      next_follow_up_at: sortedRemaining[0] ?? dueIso,
      updated_at: now,
    });

  const updated = await db.collection('follow_ups').doc(followUpId).get();
  return { id: updated.id, ...updated.data() };
}
