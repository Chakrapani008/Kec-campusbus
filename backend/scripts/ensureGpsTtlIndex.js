import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import {
  countExpiredLocations,
  ensureLocationTtlIndex,
} from '../services/gpsRetentionService.js';

function maskMongoUri(uri) {
  try {
    const parsed = new URL(uri);
    if (parsed.password) parsed.password = '***';
    if (parsed.username) parsed.username = '***';
    return parsed.toString();
  } catch {
    return '(configured MONGODB_URI)';
  }
}

async function run() {
  const retentionSeconds = env.gpsRetentionSeconds;
  console.log('[KEC CampusBus TTL Migration] Target:', maskMongoUri(env.mongodbUri));
  console.log(`[KEC CampusBus TTL Migration] Retention duration: ${retentionSeconds} seconds`);

  const connection = await connectDatabase(env.mongodbUri);
  try {
    const expiredBefore = await countExpiredLocations(connection, retentionSeconds, 'locations');
    if (expiredBefore > 0) {
      console.warn(
        `[KEC CampusBus TTL Migration] Warning: ${expiredBefore} existing GPS record(s) in "locations" are older than ${retentionSeconds}s and will become eligible for automatic MongoDB TTL deletion.`
      );
    } else {
      console.log('[KEC CampusBus TTL Migration] No existing expired GPS records found.');
    }

    const result = await ensureLocationTtlIndex(connection, retentionSeconds, 'locations');
    console.log('[KEC CampusBus TTL Migration] Result:', JSON.stringify(result));

    const indexes = await connection.db.collection('locations').indexes();
    console.log('[KEC CampusBus TTL Migration] Verified "locations" indexes:');
    for (const idx of indexes) {
      console.log(
        `  - ${idx.name}: key=${JSON.stringify(idx.key)}${
          idx.expireAfterSeconds !== undefined
            ? ` expireAfterSeconds=${idx.expireAfterSeconds}`
            : ''
        }`
      );
    }
  } finally {
    await disconnectDatabase();
  }
}

run().catch((err) => {
  console.error('[KEC CampusBus TTL Migration] Failed:', err.message);
  process.exit(1);
});
