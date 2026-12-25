import http from 'http';
import app from './app.js';
import { env, validateStartupEnvironment } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { initSocketServer } from './sockets/socketHandler.js';
import {
  ensureLocationTtlIndex,
  startGpsRetentionCleanupScheduler,
} from './services/gpsRetentionService.js';

async function startServer() {
  const warnings = validateStartupEnvironment();
  warnings.forEach((w) => console.warn(`[KEC CampusBus Config Warning] ${w}`));

  const connection = await connectDatabase();
  try {
    const ttlResult = await ensureLocationTtlIndex(
      connection,
      env.gpsRetentionSeconds,
      'locations'
    );
    console.log(
      `[KEC CampusBus GPS Retention] TTL index "${ttlResult.indexName}" (${ttlResult.expireAfterSeconds}s) status: ${ttlResult.action}`
    );
    if (ttlResult.expiredCount > 0) {
      console.warn(
        `[KEC CampusBus GPS Retention] ${ttlResult.expiredCount} existing GPS record(s) are older than ${ttlResult.expireAfterSeconds}s and queued for MongoDB TTL deletion.`
      );
    }
  } catch (err) {
    console.warn('[KEC CampusBus GPS Retention] Unable to verify TTL index:', err.message);
  }
  startGpsRetentionCleanupScheduler();

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[KEC CampusBus] Server running on http://localhost:${env.port}`);
  });
}

startServer().catch((err) => {
  console.error('[KEC CampusBus] Failed to start server:', err);
  process.exit(1);
});
