import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreDb } from '../config/firebase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import {
  createNotification,
  listUserNotifications,
} from '../services/notificationService.js';
import { asyncHandler } from '../utils/errors.js';

export const notificationRouter = Router();

notificationRouter.use(authenticate);

notificationRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await listUserNotifications(getFirestoreDb(), req.user!.id);
    res.json(data);
  })
);

notificationRouter.patch(
  '/:id/read',
  asyncHandler(async (req, res) => {
    const db = getFirestoreDb();
    const ref = db.collection('notifications').doc(String(req.params.id));
    const snap = await ref.get();
    if (snap.exists && snap.data()?.user_id === req.user!.id) {
      await ref.update({ is_read: true });
    }
    res.json({ success: true });
  })
);

notificationRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    const db = getFirestoreDb();
    const snap = await db
      .collection('notifications')
      .where('user_id', '==', req.user!.id)
      .where('is_read', '==', false)
      .get();
    if (!snap.empty) {
      const batch = db.batch();
      for (const doc of snap.docs) {
        batch.update(doc.ref, { is_read: true });
      }
      await batch.commit();
    }
    res.json({ success: true });
  })
);

const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Title is required'),
  message: z.string().trim().min(5, 'Announcement message is required'),
  targetUserIds: z.array(z.string().min(1)).optional(),
});

notificationRouter.post(
  '/announcements',
  requireRole('SUPER_ADMIN'),
  asyncHandler(async (req, res) => {
    const parsed = announcementSchema.parse(req.body);
    const db = getFirestoreDb();

    let recipients = parsed.targetUserIds;
    if (!recipients || recipients.length === 0) {
      const snap = await db.collection('users').where('is_active', '==', true).get();
      recipients = snap.docs.map((d) => d.id);
    }

    await Promise.all(
      recipients.map((userId) =>
        createNotification(db, {
          userId,
          type: 'ADMIN_ANNOUNCEMENT',
          title: parsed.title,
          message: parsed.message,
          createdBy: req.user!.id,
          createdByName: req.user!.name,
        })
      )
    );

    await writeAuditLog(db, {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorEmail: req.user!.email,
      action: 'ANNOUNCEMENT_SENT',
      entityType: 'NOTIFICATION',
      entityId: 'BROADCAST',
      details: { title: parsed.title, recipientCount: recipients.length },
      ipAddress: req.ip,
    });

    res.status(201).json({ sentCount: recipients.length });
  })
);
