import { Router } from 'express';
import { getFirestoreDb } from '../config/firebase.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { listAuditLogs } from '../services/auditService.js';
import { asyncHandler } from '../utils/errors.js';

export const auditRouter = Router();

auditRouter.use(authenticate, requireRole('SUPER_ADMIN'));

auditRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await listAuditLogs(getFirestoreDb(), {
      actorId: typeof req.query.actorId === 'string' ? req.query.actorId : undefined,
      entityType: typeof req.query.entityType === 'string' ? req.query.entityType : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 60,
      offset: req.query.offset ? Number(req.query.offset) : 0,
    });
    res.json(data);
  })
);
