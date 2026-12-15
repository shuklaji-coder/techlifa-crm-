import { onRequest } from 'firebase-functions/v2/https';
import { createApp } from './app.js';

export const api = onRequest(
  {
    region: 'asia-south1',
    memory: '512MiB',
    timeoutSeconds: 60,
  },
  createApp()
);
