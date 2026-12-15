import { Router } from 'express';
import { getFirestoreDb } from '../config/firebase.js';
import { authenticate } from '../middleware/auth.js';
import { getFounderDashboard, getTeamPerformance } from '../services/analyticsService.js';
import { asyncHandler } from '../utils/errors.js';

export const analyticsRouter = Router();

analyticsRouter.use(authenticate);

analyticsRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const data = await getFounderDashboard(getFirestoreDb(), req.user!, {
      datePreset: typeof req.query.datePreset === 'string' ? req.query.datePreset : 'all',
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      stageSlug: typeof req.query.stageSlug === 'string' ? req.query.stageSlug : undefined,
    });
    res.json(data);
  })
);

analyticsRouter.get(
  '/performance',
  asyncHandler(async (req, res) => {
    const items = await getTeamPerformance(getFirestoreDb(), req.user!, {
      datePreset: typeof req.query.datePreset === 'string' ? req.query.datePreset : 'all',
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
    });
    res.json({ employees: items });
  })
);
