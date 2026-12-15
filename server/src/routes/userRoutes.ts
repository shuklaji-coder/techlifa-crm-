import { Router } from 'express';
import { z } from 'zod';
import { getFirebaseAuth, getFirestoreDb } from '../config/firebase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { AppError, asyncHandler } from '../utils/errors.js';
import { nowUtcIso } from '../utils/normalize.js';

export const userRouter = Router();

userRouter.use(authenticate);

userRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const db = getFirestoreDb();
    const snap = await db.collection('users').get();
    const allUsers: Array<Record<string, unknown>> = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as Record<string, unknown>)
      .sort((a, b) => {
        const ra = a.role === 'SUPER_ADMIN' ? 0 : 1;
        const rb = b.role === 'SUPER_ADMIN' ? 0 : 1;
        if (ra !== rb) return ra - rb;
        return String(a.name).localeCompare(String(b.name));
      });

    if (req.user!.role === 'SUPER_ADMIN') {
      res.json({
        users: allUsers.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          designation: u.designation,
          canAccessContentTasks: Boolean(u.can_access_content_tasks),
          isActive: Boolean(u.is_active),
          created_at: u.created_at,
        })),
      });
      return;
    }

    res.json({
      users: allUsers
        .filter((u) => Boolean(u.is_active))
        .map((u) => ({
          id: u.id,
          name: u.name,
          designation: u.designation,
          role: u.role,
        })),
    });
  })
);

const createUserSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['SUPER_ADMIN', 'EMPLOYEE']).default('EMPLOYEE'),
  designation: z.string().min(2, 'Designation is required'),
  canAccessContentTasks: z.boolean().default(false),
});

userRouter.post(
  '/',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const parsed = createUserSchema.parse(req.body);
    const db = getFirestoreDb();
    const auth = getFirebaseAuth();
    const email = parsed.email.trim().toLowerCase();

    const existingSnap = await db.collection('users').where('email', '==', email).limit(1).get();
    if (!existingSnap.empty) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An employee with this email already exists');
    }

    let uid: string;
    try {
      const existingAuth = await auth.getUserByEmail(email);
      uid = existingAuth.uid;
    } catch {
      const createdAuth = await auth.createUser({
        email,
        password: parsed.password,
        displayName: parsed.name.trim(),
        disabled: false,
      });
      uid = createdAuth.uid;
    }

    await auth.setCustomUserClaims(uid, { role: parsed.role });
    const now = nowUtcIso();

    const userDoc = {
      id: uid,
      name: parsed.name.trim(),
      email,
      role: parsed.role,
      designation: parsed.designation.trim(),
      can_access_content_tasks: parsed.canAccessContentTasks,
      is_active: true,
      created_at: now,
      updated_at: now,
    };

    await db.collection('users').doc(uid).set(userDoc);
    await writeAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorEmail: req.user!.email,
      action: 'USER_CREATED',
      entityType: 'USER',
      entityId: uid,
      details: { name: parsed.name.trim(), email, role: parsed.role },
      ipAddress: req.ip,
    });

    res.status(201).json({
      user: {
        id: uid,
        name: userDoc.name,
        email: userDoc.email,
        role: userDoc.role,
        designation: userDoc.designation,
        canAccessContentTasks: userDoc.can_access_content_tasks,
        isActive: userDoc.is_active,
        created_at: userDoc.created_at,
      },
    });
  })
);

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  designation: z.string().min(2).optional(),
  role: z.enum(['SUPER_ADMIN', 'EMPLOYEE']).optional(),
  canAccessContentTasks: z.boolean().optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).optional(),
});

userRouter.patch(
  '/:id',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const userId = String(req.params.id);
    const parsed = updateUserSchema.parse(req.body);
    const db = getFirestoreDb();
    const auth = getFirebaseAuth();

    const ref = db.collection('users').doc(userId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Employee not found');
    }
    const existing = snap.data() as Record<string, unknown>;
    const now = nowUtcIso();

    const authUpdates: { displayName?: string; disabled?: boolean; password?: string } = {};
    if (parsed.name) authUpdates.displayName = parsed.name.trim();
    if (parsed.isActive !== undefined) authUpdates.disabled = !parsed.isActive;
    if (parsed.newPassword) authUpdates.password = parsed.newPassword;

    if (Object.keys(authUpdates).length > 0) {
      await auth.updateUser(userId, authUpdates).catch(() => undefined);
    }
    if (parsed.role) {
      await auth.setCustomUserClaims(userId, { role: parsed.role }).catch(() => undefined);
    }

    await ref.update({
      name: parsed.name?.trim() ?? existing.name,
      designation: parsed.designation?.trim() ?? existing.designation,
      role: parsed.role ?? existing.role,
      can_access_content_tasks:
        parsed.canAccessContentTasks !== undefined
          ? parsed.canAccessContentTasks
          : existing.can_access_content_tasks,
      is_active: parsed.isActive !== undefined ? parsed.isActive : existing.is_active,
      updated_at: now,
    });

    await writeAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorEmail: req.user!.email,
      action: 'USER_UPDATED',
      entityType: 'USER',
      entityId: userId,
      details: { updatedFields: Object.keys(parsed).filter((k) => k !== 'newPassword') },
      ipAddress: req.ip,
    });

    const updated = (await ref.get()).data() as Record<string, unknown>;
    res.json({
      user: {
        id: userId,
        name: updated.name,
        email: updated.email,
        role: updated.role,
        designation: updated.designation,
        canAccessContentTasks: Boolean(updated.can_access_content_tasks),
        isActive: Boolean(updated.is_active),
        created_at: updated.created_at,
      },
    });
  })
);
