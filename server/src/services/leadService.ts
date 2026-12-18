import { Firestore } from 'firebase-admin/firestore';
import { PIPELINE_STAGES } from '../constants/crm.js';
import { AuthUser } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import {
  formatLeadCode,
  getIstDateBoundsUtc,
  normalizeEmail,
  normalizePhone,
  nowUtcIso,
} from '../utils/normalize.js';
import { writeAuditLog } from './auditService.js';
import { createNotification, notifySuperAdmins } from './notificationService.js';

export interface DuplicateMatch {
  id: string;
  lead_code: string;
  business_name: string;
  contact_person: string | null;
  phone: string;
  email: string | null;
  assigned_to: string;
  assigned_to_name: string;
  stage_name: string;
  is_archived: number;
}

export async function findDuplicateLeads(
  db: Firestore,
  phone: string,
  email?: string | null,
  excludeLeadId?: string
): Promise<DuplicateMatch[]> {
  const normPhone = normalizePhone(phone);
  const normEmail = normalizeEmail(email);

  const matched = new Map<string, DuplicateMatch>();

  if (normPhone && normPhone.length >= 7) {
    const snap = await db
      .collection('leads')
      .where('normalized_phone', '==', normPhone)
      .get();
    for (const doc of snap.docs) {
      if (excludeLeadId && doc.id === excludeLeadId) continue;
      const d = doc.data();
      matched.set(doc.id, {
        id: doc.id,
        lead_code: d.lead_code,
        business_name: d.business_name,
        contact_person: d.contact_person ?? null,
        phone: d.phone,
        email: d.email ?? null,
        assigned_to: d.assigned_to,
        assigned_to_name: d.assigned_to_name,
        stage_name: d.stage_name,
        is_archived: d.is_archived ? 1 : 0,
      });
    }
  }

  if (normEmail) {
    const snap = await db
      .collection('leads')
      .where('normalized_email', '==', normEmail)
      .get();
    for (const doc of snap.docs) {
      if (excludeLeadId && doc.id === excludeLeadId) continue;
      const d = doc.data();
      matched.set(doc.id, {
        id: doc.id,
        lead_code: d.lead_code,
        business_name: d.business_name,
        contact_person: d.contact_person ?? null,
        phone: d.phone,
        email: d.email ?? null,
        assigned_to: d.assigned_to,
        assigned_to_name: d.assigned_to_name,
        stage_name: d.stage_name,
        is_archived: d.is_archived ? 1 : 0,
      });
    }
  }

  return Array.from(matched.values());
}

export interface CreateLeadInput {
  businessName: string;
  contactPerson?: string | null;
  phone: string;
  email?: string | null;
  websiteUrl?: string | null;
  businessCategory?: string | null;
  businessLocation?: string | null;
  leadSource: string;
  serviceRequired: string;
  estimatedBudget?: number;
  assignedTo?: string;
  initialNotes?: string | null;
  nextFollowUpAt?: string | null;
  overrideDuplicate?: boolean;
  duplicateOverrideReason?: string | null;
}

export async function createLead(
  db: Firestore,
  actor: AuthUser,
  input: CreateLeadInput,
  ipAddress?: string
) {
  const duplicates = await findDuplicateLeads(db, input.phone, input.email);

  if (duplicates.length > 0) {
    if (actor.role !== 'SUPER_ADMIN') {
      throw new AppError(
        409,
        'DUPLICATE_LEAD',
        'A lead with this phone number or email already exists. Contact Super Admin to override if genuinely distinct.',
        { duplicates }
      );
    }
    if (!input.overrideDuplicate) {
      throw new AppError(
        409,
        'DUPLICATE_LEAD_WARNING',
        'Potential duplicate lead detected. Provide an override reason to proceed.',
        { duplicates }
      );
    }
    if (!input.duplicateOverrideReason || input.duplicateOverrideReason.trim().length < 5) {
      throw new AppError(
        400,
        'OVERRIDE_REASON_REQUIRED',
        'Admin duplicate override requires a clear reason (at least 5 characters).'
      );
    }
  }

  const assigneeId =
    actor.role === 'SUPER_ADMIN' && input.assignedTo ? input.assignedTo : actor.id;

  const assigneeSnap = await db.collection('users').doc(assigneeId).get();
  if (!assigneeSnap.exists || !assigneeSnap.data()?.is_active) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'Assigned employee not found or inactive');
  }
  const assigneeName = String(assigneeSnap.data()!.name);

  const newStage = PIPELINE_STAGES.find((s) => s.slug === 'new')!;
  const now = nowUtcIso();
  const nextFollowUpAt = input.nextFollowUpAt ? new Date(input.nextFollowUpAt).toISOString() : null;

  const { leadId, leadCode } = await db.runTransaction(async (tx) => {
    const counterRef = db.collection('counters').doc('leads');
    const counterSnap = await tx.get(counterRef);
    const nextSeq = (counterSnap.exists ? Number(counterSnap.data()?.seq ?? 0) : 0) + 1;
    tx.set(counterRef, { seq: nextSeq }, { merge: true });

    const code = formatLeadCode(nextSeq);
    const leadRef = db.collection('leads').doc();
    const id = leadRef.id;

    tx.set(leadRef, {
      id,
      lead_seq: nextSeq,
      lead_code: code,
      business_name: input.businessName.trim(),
      contact_person: input.contactPerson?.trim() || null,
      phone: input.phone.trim(),
      normalized_phone: normalizePhone(input.phone),
      email: input.email?.trim() || null,
      normalized_email: normalizeEmail(input.email),
      website_url: input.websiteUrl?.trim() || null,
      business_category: input.businessCategory?.trim() || null,
      business_location: input.businessLocation?.trim() || null,
      lead_source: input.leadSource,
      service_required: input.serviceRequired,
      estimated_budget: input.estimatedBudget ?? 0,
      stage_slug: newStage.slug,
      stage_name: newStage.name,
      stage_color: newStage.colorHex,
      is_won: 0,
      is_lost: 0,
      lost_reason: null,
      won_at: null,
      created_by: actor.id,
      created_by_name: actor.name,
      assigned_to: assigneeId,
      assigned_to_name: assigneeName,
      initial_notes: input.initialNotes?.trim() || null,
      last_contact_at: null,
      next_follow_up_at: nextFollowUpAt,
      is_archived: 0,
      archived_at: null,
      archived_by: null,
      duplicate_override_reason:
        duplicates.length > 0 ? input.duplicateOverrideReason?.trim() ?? null : null,
      is_demo: 0,
      created_at: now,
      updated_at: now,
    });

    const actRef = db.collection('lead_activities').doc();
    tx.set(actRef, {
      id: actRef.id,
      lead_id: id,
      activity_type: 'Note',
      description: `Lead created by ${actor.name} (${input.leadSource} — ${input.serviceRequired}).${
        input.initialNotes ? ` Notes: ${input.initialNotes.trim()}` : ''
      }`,
      created_by: actor.id,
      created_by_name: actor.name,
      created_by_designation: actor.designation,
      previous_stage_slug: null,
      previous_stage_name: null,
      new_stage_slug: newStage.slug,
      new_stage_name: newStage.name,
      next_follow_up_at: nextFollowUpAt,
      created_at: now,
    });

    if (nextFollowUpAt) {
      const fuRef = db.collection('follow_ups').doc();
      tx.set(fuRef, {
        id: fuRef.id,
        lead_id: id,
        lead_code: code,
        business_name: input.businessName.trim(),
        contact_person: input.contactPerson?.trim() || null,
        phone: input.phone.trim(),
        stage_name: newStage.name,
        stage_color: newStage.colorHex,
        assigned_to: assigneeId,
        assigned_to_name: assigneeName,
        created_by: actor.id,
        created_by_name: actor.name,
        due_at: nextFollowUpAt,
        priority: 'MEDIUM',
        notes: 'Initial follow-up scheduled on lead creation.',
        status: 'PENDING',
        completed_at: null,
        completion_activity_id: null,
        created_at: now,
        updated_at: now,
      });
    }

    const dealRef = db.collection('deals').doc(id);
    tx.set(dealRef, {
      id,
      lead_id: id,
      title: `${input.businessName.trim()} — ${input.serviceRequired}`,
      deal_value: input.estimatedBudget ?? 0,
      stage_slug: newStage.slug,
      closed_by: null,
      closed_by_name: null,
      status: 'OPEN',
      lost_reason: null,
      closed_at: null,
      created_at: now,
      updated_at: now,
    });

    return { leadId: id, leadCode: code };
  });

  if (duplicates.length > 0) {
    await writeAuditLog(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: 'DUPLICATE_LEAD_OVERRIDE',
      entityType: 'LEAD',
      entityId: leadId,
      reason: input.duplicateOverrideReason?.trim(),
      details: { leadCode, matchedLeadIds: duplicates.map((d) => d.id) },
      ipAddress,
    });
  } else {
    await writeAuditLog(db, {
      actorId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: 'LEAD_CREATED',
      entityType: 'LEAD',
      entityId: leadId,
      details: { leadCode, businessName: input.businessName.trim(), assignedTo: assigneeId },
      ipAddress,
    });
  }

  await notifySuperAdmins(db, {
    type: 'NEW_LEAD',
    title: `New Lead Added: ${input.businessName.trim()}`,
    message: `${actor.name} added ${leadCode} (${input.businessName.trim()} — ${input.serviceRequired}).`,
    leadId,
    leadCode,
    createdBy: actor.id,
    createdByName: actor.name,
    excludeUserId: actor.id,
  });

  if (assigneeId !== actor.id) {
    await createNotification(db, {
      userId: assigneeId,
      type: 'LEAD_ASSIGNED',
      title: `New Lead Assigned: ${leadCode}`,
      message: `${actor.name} assigned ${input.businessName.trim()} to you.`,
      leadId,
      leadCode,
      createdBy: actor.id,
      createdByName: actor.name,
    });
  }

  return getLeadDetail(db, actor, leadId);
}

export interface LeadListFilters {
  search?: string;
  stageSlug?: string;
  source?: string;
  service?: string;
  assignedTo?: string;
  createdBy?: string;
  datePreset?: string;
  fromDate?: string;
  toDate?: string;
  includeArchived?: boolean;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export async function listLeads(db: Firestore, actor: AuthUser, filters: LeadListFilters) {
  let query: FirebaseFirestore.Query = db.collection('leads');

  if (actor.role !== 'SUPER_ADMIN') {
    query = query.where('assigned_to', '==', actor.id).where('is_archived', '==', 0);
  } else if (!filters.includeArchived) {
    query = query.where('is_archived', '==', 0);
  }

  const snap = await query.get();
  let items = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter((l) => {
      const hay = [
        l.lead_code,
        l.business_name,
        l.contact_person,
        l.phone,
        l.email,
        l.business_location,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }

  if (filters.stageSlug) {
    items = items.filter((l) => l.stage_slug === filters.stageSlug);
  }
  if (filters.source) {
    items = items.filter((l) => l.lead_source === filters.source);
  }
  if (filters.service) {
    items = items.filter((l) => l.service_required === filters.service);
  }
  if (filters.assignedTo && actor.role === 'SUPER_ADMIN') {
    items = items.filter((l) => l.assigned_to === filters.assignedTo);
  }
  if (filters.createdBy && actor.role === 'SUPER_ADMIN') {
    items = items.filter((l) => l.created_by === filters.createdBy);
  }

  if (filters.datePreset && filters.datePreset !== 'all') {
    const { fromIso, toIso } = getIstDateBoundsUtc(
      filters.datePreset,
      filters.fromDate,
      filters.toDate
    );
    if (fromIso) items = items.filter((l) => String(l.created_at) >= fromIso);
    if (toIso) items = items.filter((l) => String(l.created_at) <= toIso);
  }

  const sortFieldMap: Record<string, string> = {
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    estimatedBudget: 'estimated_budget',
    businessName: 'business_name',
    nextFollowUpAt: 'next_follow_up_at',
    lastContactAt: 'last_contact_at',
    leadCode: 'lead_seq',
  };
  const field = sortFieldMap[filters.sortBy ?? 'createdAt'] ?? 'created_at';
  const dir = filters.sortDir === 'asc' ? 1 : -1;

  items.sort((a, b) => {
    const av = a[field];
    const bv = b[field];
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * dir;
    }
    return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
  });

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 25));
  const total = items.length;
  const offset = (page - 1) * pageSize;

  return {
    items: items.slice(offset, offset + pageSize),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function assertLeadAccess(
  db: Firestore,
  actor: AuthUser,
  leadId: string
): Promise<Record<string, unknown>> {
  const snap = await db.collection('leads').doc(leadId).get();
  if (!snap.exists) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found');
  }

  const lead = { id: snap.id, ...(snap.data() as Record<string, unknown>) } as Record<
    string,
    unknown
  >;

  if (actor.role !== 'SUPER_ADMIN') {
    if (lead.is_archived) {
      throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found');
    }
    if (lead.assigned_to !== actor.id) {
      throw new AppError(
        403,
        'LEAD_ACCESS_DENIED',
        'You do not have permission to access another employee’s assigned lead'
      );
    }
  }

  return lead;
}

export async function getLeadDetail(db: Firestore, actor: AuthUser, leadId: string) {
  const lead = await assertLeadAccess(db, actor, leadId);

  const [actSnap, fuSnap, dealSnap] = await Promise.all([
    db.collection('lead_activities').where('lead_id', '==', leadId).get(),
    db.collection('follow_ups').where('lead_id', '==', leadId).get(),
    db.collection('deals').doc(leadId).get(),
  ]);

  const activities = actSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
    .sort((a, b) => String((b as Record<string, unknown>).created_at).localeCompare(String((a as Record<string, unknown>).created_at)));

  const followUps = fuSnap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
    .sort((a, b) => {
      const ra = a as Record<string, unknown>;
      const rb = b as Record<string, unknown>;
      const pa = ra.status === 'PENDING' ? 0 : 1;
      const pb = rb.status === 'PENDING' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return String(ra.due_at).localeCompare(String(rb.due_at));
    });

  const deal = dealSnap.exists ? { id: dealSnap.id, ...dealSnap.data() } : null;

  return { lead, activities, followUps, deal };
}

export interface UpdateLeadInput {
  businessName?: string;
  contactPerson?: string | null;
  phone?: string;
  email?: string | null;
  websiteUrl?: string | null;
  businessCategory?: string | null;
  businessLocation?: string | null;
  leadSource?: string;
  serviceRequired?: string;
  estimatedBudget?: number;
  initialNotes?: string | null;
  nextFollowUpAt?: string | null;
  assignedTo?: string;
}

export async function updateLead(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  input: UpdateLeadInput,
  ipAddress?: string
) {
  const existing = await assertLeadAccess(db, actor, leadId);

  if (input.assignedTo !== undefined && actor.role !== 'SUPER_ADMIN') {
    throw new AppError(
      403,
      'OWNERSHIP_CHANGE_FORBIDDEN',
      'Employees cannot change lead ownership'
    );
  }

  const nextPhone = input.phone ?? String(existing.phone);
  const nextEmail = input.email !== undefined ? input.email : (existing.email as string | null);

  if (input.phone || input.email !== undefined) {
    const dups = await findDuplicateLeads(db, nextPhone, nextEmail, leadId);
    if (dups.length > 0 && actor.role !== 'SUPER_ADMIN') {
      throw new AppError(
        409,
        'DUPLICATE_LEAD',
        'Updated phone or email conflicts with an existing lead',
        { duplicates: dups }
      );
    }
  }

  const now = nowUtcIso();
  const nextBusiness = input.businessName?.trim() ?? String(existing.business_name);
  const nextService = input.serviceRequired ?? String(existing.service_required);
  const nextBudget = input.estimatedBudget ?? Number(existing.estimated_budget ?? 0);

  await db.collection('leads').doc(leadId).update({
    business_name: nextBusiness,
    contact_person:
      input.contactPerson !== undefined ? input.contactPerson?.trim() || null : existing.contact_person,
    phone: nextPhone.trim(),
    normalized_phone: normalizePhone(nextPhone).length >= 7 ? normalizePhone(nextPhone) : '',
    email: nextEmail ? nextEmail.trim() : null,
    normalized_email: normalizeEmail(nextEmail),
    website_url:
      input.websiteUrl !== undefined ? input.websiteUrl?.trim() || null : existing.website_url,
    business_category:
      input.businessCategory !== undefined
        ? input.businessCategory?.trim() || null
        : existing.business_category,
    business_location:
      input.businessLocation !== undefined
        ? input.businessLocation?.trim() || null
        : existing.business_location,
    lead_source: input.leadSource ?? existing.lead_source,
    service_required: nextService,
    estimated_budget: nextBudget,
    initial_notes:
      input.initialNotes !== undefined ? input.initialNotes?.trim() || null : existing.initial_notes,
    next_follow_up_at:
      input.nextFollowUpAt !== undefined
        ? input.nextFollowUpAt
          ? new Date(input.nextFollowUpAt).toISOString()
          : null
        : existing.next_follow_up_at,
    updated_at: now,
  });

  if (input.estimatedBudget !== undefined || input.businessName || input.serviceRequired) {
    await db.collection('deals').doc(leadId).update({
      title: `${nextBusiness} — ${nextService}`,
      deal_value: nextBudget,
      updated_at: now,
    });
  }

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEAD_UPDATED',
    entityType: 'LEAD',
    entityId: leadId,
    details: { updatedFields: Object.keys(input) },
    ipAddress,
  });

  if (input.assignedTo !== undefined && input.assignedTo !== existing.assigned_to) {
    await assignLead(db, actor, leadId, input.assignedTo, 'Updated during lead edit', ipAddress);
  }

  return getLeadDetail(db, actor, leadId);
}

export async function changeLeadStage(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  input: {
    stageSlug: string;
    lostReason?: string | null;
    dealValue?: number;
    note?: string | null;
  },
  ipAddress?: string
) {
  const existing = await assertLeadAccess(db, actor, leadId);

  const targetStage = PIPELINE_STAGES.find((s) => s.slug === input.stageSlug);
  if (!targetStage) {
    throw new AppError(400, 'INVALID_STAGE', 'Target pipeline stage does not exist');
  }

  if (targetStage.isLost && (!input.lostReason || input.lostReason.trim().length < 3)) {
    throw new AppError(
      400,
      'LOST_REASON_REQUIRED',
      'A lost reason is mandatory when marking a lead as Lost'
    );
  }

  const prevStageSlug = String(existing.stage_slug);
  const prevStageName = String(existing.stage_name);
  const now = nowUtcIso();
  const nextDealValue = input.dealValue ?? Number(existing.estimated_budget ?? 0);
  const lostReason = targetStage.isLost ? input.lostReason!.trim() : null;
  const wonAt = targetStage.isWon ? (existing.won_at as string | null) ?? now : null;

  await db.runTransaction(async (tx) => {
    const leadRef = db.collection('leads').doc(leadId);
    tx.update(leadRef, {
      stage_slug: targetStage.slug,
      stage_name: targetStage.name,
      stage_color: targetStage.colorHex,
      is_won: targetStage.isWon ? 1 : 0,
      is_lost: targetStage.isLost ? 1 : 0,
      estimated_budget: nextDealValue,
      lost_reason: lostReason,
      won_at: wonAt,
      updated_at: now,
    });

    const dealStatus = targetStage.isWon ? 'WON' : targetStage.isLost ? 'LOST' : 'OPEN';
    const closedBy = targetStage.isWon || targetStage.isLost ? actor.id : null;
    const closedByName = targetStage.isWon || targetStage.isLost ? actor.name : null;
    const closedAt = targetStage.isWon || targetStage.isLost ? now : null;

    tx.update(db.collection('deals').doc(leadId), {
      deal_value: nextDealValue,
      stage_slug: targetStage.slug,
      status: dealStatus,
      closed_by: closedBy,
      closed_by_name: closedByName,
      lost_reason: lostReason,
      closed_at: closedAt,
      updated_at: now,
    });

    const description =
      `Stage changed from ${prevStageName} to ${targetStage.name}.` +
      (lostReason ? ` Reason: ${lostReason}` : '') +
      (input.note ? ` Note: ${input.note.trim()}` : '');

    const actRef = db.collection('lead_activities').doc();
    tx.set(actRef, {
      id: actRef.id,
      lead_id: leadId,
      activity_type: 'Status Change',
      description,
      created_by: actor.id,
      created_by_name: actor.name,
      created_by_designation: actor.designation,
      previous_stage_slug: prevStageSlug,
      previous_stage_name: prevStageName,
      new_stage_slug: targetStage.slug,
      new_stage_name: targetStage.name,
      next_follow_up_at: null,
      created_at: now,
    });
  });

  // Update cached stage info on pending follow-ups for this lead
  const fuSnap = await db.collection('follow_ups').where('lead_id', '==', leadId).get();
  if (!fuSnap.empty) {
    const batch = db.batch();
    for (const doc of fuSnap.docs) {
      batch.update(doc.ref, { stage_name: targetStage.name, stage_color: targetStage.colorHex });
    }
    await batch.commit();
  }

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEAD_STAGE_CHANGED',
    entityType: 'LEAD',
    entityId: leadId,
    details: {
      leadCode: existing.lead_code,
      from: prevStageName,
      to: targetStage.name,
      dealValue: nextDealValue,
    },
    reason: lostReason ?? input.note ?? null,
    ipAddress,
  });

  if (targetStage.isWon) {
    await notifySuperAdmins(db, {
      type: 'DEAL_WON',
      title: `Deal Won: ${existing.business_name}`,
      message: `${actor.name} closed ${existing.lead_code} (${existing.business_name}) for ₹${nextDealValue.toLocaleString('en-IN')}.`,
      leadId,
      leadCode: String(existing.lead_code),
      createdBy: actor.id,
      createdByName: actor.name,
    });
  } else if (targetStage.isLost) {
    await notifySuperAdmins(db, {
      type: 'DEAL_LOST',
      title: `Deal Lost: ${existing.business_name}`,
      message: `${actor.name} marked ${existing.lead_code} as Lost (${lostReason}).`,
      leadId,
      leadCode: String(existing.lead_code),
      createdBy: actor.id,
      createdByName: actor.name,
    });
  }

  return getLeadDetail(db, actor, leadId);
}

export async function assignLead(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  newAssigneeId: string,
  reason?: string,
  ipAddress?: string
) {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only Super Admin can assign or reassign leads');
  }

  const lead = await assertLeadAccess(db, actor, leadId);
  const userSnap = await db.collection('users').doc(newAssigneeId).get();
  if (!userSnap.exists || !userSnap.data()?.is_active) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'Target employee not found or inactive');
  }
  const newUser = userSnap.data() as { name: string };
  const prevAssigneeName = String(lead.assigned_to_name);
  const now = nowUtcIso();

  await db.collection('leads').doc(leadId).update({
    assigned_to: newAssigneeId,
    assigned_to_name: newUser.name,
    updated_at: now,
  });

  const pendingFu = await db
    .collection('follow_ups')
    .where('lead_id', '==', leadId)
    .where('status', '==', 'PENDING')
    .get();
  if (!pendingFu.empty) {
    const batch = db.batch();
    for (const doc of pendingFu.docs) {
      batch.update(doc.ref, {
        assigned_to: newAssigneeId,
        assigned_to_name: newUser.name,
        updated_at: now,
      });
    }
    await batch.commit();
  }

  const actRef = db.collection('lead_activities').doc();
  await actRef.set({
    id: actRef.id,
    lead_id: leadId,
    activity_type: 'Note',
    description: `Lead reassigned from ${prevAssigneeName} to ${newUser.name} by ${actor.name}.${
      reason ? ` Reason: ${reason}` : ''
    }`,
    created_by: actor.id,
    created_by_name: actor.name,
    created_by_designation: actor.designation,
    previous_stage_slug: null,
    previous_stage_name: null,
    new_stage_slug: null,
    new_stage_name: null,
    next_follow_up_at: null,
    created_at: now,
  });

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEAD_REASSIGNED',
    entityType: 'LEAD',
    entityId: leadId,
    details: {
      leadCode: lead.lead_code,
      fromUserId: lead.assigned_to,
      toUserId: newAssigneeId,
    },
    reason: reason ?? null,
    ipAddress,
  });

  await createNotification(db, {
    userId: newAssigneeId,
    type: 'LEAD_REASSIGNED',
    title: `Lead Assigned to You: ${lead.lead_code}`,
    message: `${actor.name} assigned ${lead.business_name} to you.`,
    leadId,
    leadCode: String(lead.lead_code),
    createdBy: actor.id,
    createdByName: actor.name,
  });

  return getLeadDetail(db, actor, leadId);
}

export async function bulkAssignLeads(
  db: Firestore,
  actor: AuthUser,
  leadIds: string[],
  newAssigneeId: string,
  reason?: string,
  ipAddress?: string
) {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only Super Admin can bulk assign leads');
  }
  const uniqueIds = [...new Set(leadIds)];
  for (const id of uniqueIds) {
    await assignLead(db, actor, id, newAssigneeId, reason ?? 'Bulk assignment', ipAddress);
  }
  return { reassignedCount: uniqueIds.length };
}

export async function archiveLead(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  reason?: string,
  ipAddress?: string
) {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Employees cannot delete or archive leads');
  }
  const lead = await assertLeadAccess(db, actor, leadId);
  const now = nowUtcIso();

  await db.collection('leads').doc(leadId).update({
    is_archived: 1,
    archived_at: now,
    archived_by: actor.id,
    updated_at: now,
  });

  const actRef = db.collection('lead_activities').doc();
  await actRef.set({
    id: actRef.id,
    lead_id: leadId,
    activity_type: 'Note',
    description: `Lead archived by ${actor.name}.${reason ? ` Reason: ${reason}` : ''}`,
    created_by: actor.id,
    created_by_name: actor.name,
    created_by_designation: actor.designation,
    previous_stage_slug: null,
    previous_stage_name: null,
    new_stage_slug: null,
    new_stage_name: null,
    next_follow_up_at: null,
    created_at: now,
  });

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEAD_ARCHIVED',
    entityType: 'LEAD',
    entityId: leadId,
    details: { leadCode: lead.lead_code, businessName: lead.business_name },
    reason: reason ?? null,
    ipAddress,
  });

  return { archived: true, leadId };
}

export async function restoreLead(
  db: Firestore,
  actor: AuthUser,
  leadId: string,
  ipAddress?: string
) {
  if (actor.role !== 'SUPER_ADMIN') {
    throw new AppError(403, 'FORBIDDEN', 'Only Super Admin can restore archived leads');
  }
  const lead = await assertLeadAccess(db, actor, leadId);
  const now = nowUtcIso();

  await db.collection('leads').doc(leadId).update({
    is_archived: 0,
    archived_at: null,
    archived_by: null,
    updated_at: now,
  });

  await writeAuditLog(db, {
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    action: 'LEAD_RESTORED',
    entityType: 'LEAD',
    entityId: leadId,
    details: { leadCode: lead.lead_code },
    ipAddress,
  });

  return getLeadDetail(db, actor, leadId);
}
