import type { Request, Response } from 'express';
import { createApp } from './app.js';

let app: ReturnType<typeof createApp> | null = null;
let initError: unknown = null;

try {
  app = createApp();
} catch (err) {
  initError = err;
  console.error('Express app init failed:', err);
}

export default function handler(req: Request, res: Response) {
  if (initError || !app) {
    res.status(500).json({
      error: {
        code: 'SERVER_INIT_FAILED',
        message: initError instanceof Error ? initError.message : String(initError),
      },
    });
    return;
  }
  return app(req, res);
}
