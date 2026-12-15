import { Firestore } from 'firebase-admin/firestore';
import { AuthUser } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { nowUtcIso } from '../utils/normalize.js';

export async function listTasks(
  db: Firestore,
  actor: AuthUser,
  filters: { category?: string; status?: string; assignedTo?: string }
) {
  const snap = await db.collection('employee_tasks').get();
  let items = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Record<string, unknown>),
  })) as Array<Record<string, unknown>>;

  if (actor.role !== 'SUPER_ADMIN') {
    if (actor.canAccessContentTasks) {
      items = items.filter(
        (t) =>
          t.assigned_to === actor.id ||
          t.category === 'CONTENT_CREATION' ||
          t.category === 'CLIENT_COMMUNICATION'
      );
    } else {
      items = items.filter((t) => t.assigned_to === actor.id);
    }
  } else if (filters.assignedTo) {
    items = items.filter((t) => t.assigned_to === filters.assignedTo);
  }

  if (filters.category) {
    items = items.filter((t) => t.category === filters.category);
  }
  if (filters.status) {
    items = items.filter((t) => t.status === filters.status);
  }

  const orderMap: Record<string, number> = { TODO: 0, IN_PROGRESS: 1, DONE: 2 };
  items.sort((a, b) => {
    const oa = orderMap[String(a.status)] ?? 3;
    const ob = orderMap[String(b.status)] ?? 3;
    if (oa !== ob) return oa - ob;
    return String(a.due_at ?? '9999-12-31').localeCompare(String(b.due_at ?? '9999-12-31'));
  });

  return items;
}

export async function createTask(
  db: Firestore,
  actor: AuthUser,
  input: {
    title: string;
    description?: string | null;
    category: string;
    assignedTo?: string;
    leadId?: string | null;
    dueAt?: string | null;
    priority?: string;
  }
) {
  if (
    actor.role !== 'SUPER_ADMIN' &&
    !actor.canAccessContentTasks &&
    input.assignedTo &&
    input.assignedTo !== actor.id
  ) {
    throw new AppError(403, 'FORBIDDEN', 'You can only create tasks assigned to yourself');
  }

  const targetAssignee = input.assignedTo ?? actor.id;
  const assigneeSnap = await db.collection('users').doc(targetAssignee).get();
  if (!assigneeSnap.exists) {
    throw new AppError(400, 'INVALID_ASSIGNEE', 'Target assignee does not exist');
  }
  const assigneeName = String(assigneeSnap.data()!.name);

  let leadCode: string | null = null;
  let businessName: string | null = null;
  if (input.leadId) {
    const leadSnap = await db.collection('leads').doc(input.leadId).get();
    if (leadSnap.exists) {
      leadCode = String(leadSnap.data()!.lead_code);
      businessName = String(leadSnap.data()!.business_name);
    }
  }

  const now = nowUtcIso();
  const dueIso = input.dueAt ? new Date(input.dueAt).toISOString() : null;
  const ref = db.collection('employee_tasks').doc();

  const taskData = {
    id: ref.id,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    category: input.category,
    assigned_to: targetAssignee,
    assigned_to_name: assigneeName,
    created_by: actor.id,
    created_by_name: actor.name,
    lead_id: input.leadId ?? null,
    lead_code: leadCode,
    business_name: businessName,
    due_at: dueIso,
    priority: input.priority ?? 'MEDIUM',
    status: 'TODO',
    completed_at: null,
    created_at: now,
    updated_at: now,
  };

  await ref.set(taskData);
  return taskData;
}

export async function updateTaskStatus(
  db: Firestore,
  actor: AuthUser,
  taskId: string,
  status: 'TODO' | 'IN_PROGRESS' | 'DONE'
) {
  const ref = db.collection('employee_tasks').doc(taskId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }
  const existing = snap.data() as Record<string, unknown>;

  const isOwner = existing.assigned_to === actor.id;
  const isContentTeam =
    actor.canAccessContentTasks &&
    (existing.category === 'CONTENT_CREATION' || existing.category === 'CLIENT_COMMUNICATION');

  if (actor.role !== 'SUPER_ADMIN' && !isOwner && !isContentTeam) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to update this task');
  }

  const now = nowUtcIso();
  const completedAt = status === 'DONE' ? now : null;

  await ref.update({
    status,
    completed_at: completedAt,
    updated_at: now,
  });

  const updated = await ref.get();
  return { id: updated.id, ...updated.data() };
}
