import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { createCorsMiddleware } from './middleware/authMiddleware.js';
import { createAccountRouter } from './routes/accountRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createTransactionRouter } from './routes/transactionRoutes.js';
import { getStorageMode, initializeDatastore } from './services/datastoreService.js';

dotenv.config();

export function createApiRouter() {
  const router = express.Router();
  router.use(createCorsMiddleware());
  router.use(express.json({ limit: '256kb' }));

  void initializeDatastore().catch((err) => {
    console.error('Datastore initialization warning:', err instanceof Error ? err.message : err);
  });

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'swara-upi-backend',
      storage: getStorageMode(),
      encryption: 'aes-256-gcm',
      sensitiveCredentialsStored: false,
      voiceTranscriptsStored: false,
      timestamp: new Date().toISOString(),
    });
  });

  router.use('/auth', createAuthRouter());
  router.use('/', createAccountRouter());
  router.use('/transactions', createTransactionRouter());

  return router;
}

export function createApiServer() {
  const app = express();
  app.use('/api', createApiRouter());
  return app;
}

function isRunningDirectly() {
  const currentFile = path.resolve(fileURLToPath(import.meta.url));
  const invokedFile = process.argv[1] ? path.resolve(process.argv[1]) : '';
  return currentFile === invokedFile;
}

if (isRunningDirectly()) {
  const apiPort = Number(process.env.API_PORT || 3001);
  const app = createApiServer();
  app.listen(apiPort, '0.0.0.0', () => {
    console.log(`SwaraUPI standalone backend API listening on http://localhost:${apiPort}/api`);
  });
}
