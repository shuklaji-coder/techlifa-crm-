import { Router } from 'express';
import { getFirestoreDb } from '../config/firebase.js';
import { authenticate } from '../middleware/auth.js';
import { writeAuditLog } from '../services/auditService.js';
import { asyncHandler } from '../utils/errors.js';

export const authRouter = Router();

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post(
  '/session-log',
  authenticate,
  asyncHandler(async (req, res) => {
    await writeAuditLog(getFirestoreDb(), {
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorEmail: req.user!.email,
      action: 'USER_LOGIN',
      entityType: 'USER',
      entityId: req.user!.id,
      ipAddress: req.ip,
    });
    res.json({ ok: true });
  })
);
