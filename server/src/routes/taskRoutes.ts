import { Router } from 'express';
import { z } from 'zod';
import { getFirestoreDb } from '../config/firebase.js';
import { FOLLOW_UP_PRIORITIES, TASK_CATEGORIES, TASK_STATUSES } from '../constants/crm.js';
import { authenticate } from '../middleware/auth.js';
import { createTask, listTasks, updateTaskStatus } from '../services/taskService.js';
import { asyncHandler } from '../utils/errors.js';

export const taskRouter = Router();

taskRouter.use(authenticate);

taskRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const items = await listTasks(getFirestoreDb(), req.user!, {
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      assignedTo: typeof req.query.assignedTo === 'string' ? req.query.assignedTo : undefined,
    });
    res.json({ items });
  })
);

const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Task title is required'),
  description: z.string().trim().optional().nullable(),
  category: z.enum(TASK_CATEGORIES).default('GENERAL'),
  assignedTo: z.string().min(1).optional(),
  leadId: z.string().min(1).optional().nullable(),
  dueAt: z.string().optional().nullable(),
  priority: z.enum(FOLLOW_UP_PRIORITIES).default('MEDIUM'),
});

taskRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = createTaskSchema.parse(req.body);
    const task = await createTask(getFirestoreDb(), req.user!, parsed);
    res.status(201).json({ task });
  })
);

const statusSchema = z.object({
  status: z.enum(TASK_STATUSES),
});

taskRouter.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const parsed = statusSchema.parse(req.body);
    const task = await updateTaskStatus(
      getFirestoreDb(),
      req.user!,
      String(req.params.id),
      parsed.status
    );
    res.json({ task });
  })
);
