import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreDb } from '../config/firebase.js';
import { ACTIVITY_TYPES, FOLLOW_UP_PRIORITIES } from '../constants/crm.js';
import { authenticate } from '../middleware/auth.js';
import {
  completeFollowUp,
  createFollowUp,
  listFollowUps,
  rescheduleFollowUp,
} from '../services/activityService.js';
import { asyncHandler } from '../utils/errors.js';

export const followUpRouter = Router();

followUpRouter.use(authenticate);

followUpRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const bucket =
      typeof req.query.bucket === 'string'
        ? (req.query.bucket as 'today' | 'upcoming' | 'overdue' | 'completed' | 'all')
        : 'all';
    const assignedTo = typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined;
    const priority = typeof req.query.priority === 'string' ? req.query.priority : undefined;

    const items = await listFollowUps(getFirestoreDb(), req.user!, {
      bucket,
      assignedTo,
      priority,
    });
    res.json({ items });
  })
);

const createFollowUpSchema = z.object({
  leadId: z.string().min(1),
  dueAt: z.string().min(1, 'Due date and time is required'),
  priority: z.enum(FOLLOW_UP_PRIORITIES).default('MEDIUM'),
  notes: z.string().trim().optional(),
});

followUpRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createFollowUpSchema.parse(req.body);
    const created = await createFollowUp(getFirestoreDb(), req.user!, parsed);
    res.status(201).json({ followUp: created });
  })
);

const completeSchema = z.object({
  activityType: z.enum(ACTIVITY_TYPES).default('Phone Call'),
  outcomeDescription: z
    .string()
    .trim()
    .min(3, 'Please record what happened during this follow-up'),
  nextFollowUpAt: z.string().optional().nullable(),
  nextFollowUpPriority: z.enum(FOLLOW_UP_PRIORITIES).optional(),
});

followUpRouter.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    const parsed = completeSchema.parse(req.body);
    const updated = await completeFollowUp(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed
    );
    res.json({ followUp: updated });
  })
);

const rescheduleSchema = z.object({
  dueAt: z.string().min(1, 'New date and time is required'),
  priority: z.enum(FOLLOW_UP_PRIORITIES).optional(),
  notes: z.string().trim().optional(),
});

followUpRouter.patch(
  '/:id/reschedule',
  asyncHandler(async (req, res) => {
    const parsed = rescheduleSchema.parse(req.body);
    const updated = await rescheduleFollowUp(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed
    );
    res.json({ followUp: updated });
  })
);
