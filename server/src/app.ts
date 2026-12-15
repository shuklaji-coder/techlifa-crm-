import cors from 'cors';
import express from 'express';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { auditRouter } from './routes/auditRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { followUpRouter } from './routes/followUpRoutes.js';
import { leadRouter } from './routes/leadRoutes.js';
import { notificationRouter } from './routes/notificationRoutes.js';
import { reportRouter } from './routes/reportRoutes.js';
import { taskRouter } from './routes/taskRoutes.js';
import { userRouter } from './routes/userRoutes.js';

const currentDir =
  typeof import.meta !== 'undefined' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

export function createApp() {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  const allowedOrigins = new Set(
    env.clientOrigin
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.VERCEL_URL) {
    allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowedOrigins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  }

  app.use(
    cors({
      origin: Array.from(allowedOrigins),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'techlifa-crm-firebase-api',
      database: 'Cloud Firestore',
      hasServiceAccountEnv: Boolean(env.firebaseServiceAccountJson.trim()),
      timezone: 'Asia/Kolkata',
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/leads', leadRouter);
  app.use('/api/follow-ups', followUpRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/reports', reportRouter);
  app.use('/api/notifications', notificationRouter);
  app.use('/api/tasks', taskRouter);
  app.use('/api/audit-logs', auditRouter);

  // Serve built frontend in self-hosted mode if present
  const clientDist = path.resolve(currentDir, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
