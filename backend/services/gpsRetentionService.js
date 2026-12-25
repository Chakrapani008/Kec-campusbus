import { env } from '../config/env.js';
import { Trip } from '../models/Trip.js';

export const DEFAULT_GPS_RETENTION_SECONDS = 86400;
export const GPS_TTL_INDEX_NAME = 'timestamp_ttl_24h';

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isValidGpsFix({
  latitude,
  longitude,
  accuracy = null,
  maxAccuracyMeters = env.gpsMaxAccuracyMeters,
}) {
  if (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return { valid: false, reason: 'Invalid GPS latitude coordinate.' };
  }
  if (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return { valid: false, reason: 'Invalid GPS longitude coordinate.' };
  }
  if (accuracy !== null && accuracy !== undefined) {
    if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy < 0) {
      return { valid: false, reason: 'Invalid GPS accuracy value.' };
    }
    if (maxAccuracyMeters > 0 && accuracy > maxAccuracyMeters) {
      return {
        valid: false,
        reason: `GPS signal accuracy (${Math.round(accuracy)}m) exceeds the allowed threshold (${maxAccuracyMeters}m).`,
      };
    }
  }
  return { valid: true };
}

/**
 * Determines whether an incoming valid GPS fix should be persisted as a history document
 * in the TTL-managed `locations` collection. Socket.IO broadcasts, ETA calculations,
 * GpsSession heartbeats, and stop arrival/departure detection always run regardless.
 */
export function shouldPersistLocationFix({
  prevLat = null,
  prevLng = null,
  prevAt = null,
  nextLat,
  nextLng,
  speedKmh = null,
  now = new Date(),
  intervalSeconds = env.gpsHistoryIntervalSeconds,
  hasStopEvent = false,
  minMoveMeters = 5,
  stationaryIntervalSeconds = 60,
}) {
  if (hasStopEvent) return true;
  if (
    prevAt === null ||
    prevAt === undefined ||
    typeof prevLat !== 'number' ||
    typeof prevLng !== 'number'
  ) {
    return true;
  }

  const prevMs = prevAt instanceof Date ? prevAt.getTime() : new Date(prevAt).getTime();
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();
  const elapsedSeconds = (nowMs - prevMs) / 1000;

  // Always allow if interval is explicitly set to 0
  if (intervalSeconds <= 0) return true;

  const movedMeters = haversineMeters(prevLat, prevLng, nextLat, nextLng);
  const isStationary =
    movedMeters < minMoveMeters || (typeof speedKmh === 'number' && speedKmh < 1 && movedMeters < 10);

  if (isStationary) {
    // Suppress duplicate/identical stationary records, keeping a low-frequency heartbeat
    return elapsedSeconds >= Math.max(intervalSeconds, stationaryIntervalSeconds);
  }

  return elapsedSeconds >= intervalSeconds;
}

export async function countExpiredLocations(
  connection,
  retentionSeconds = env.gpsRetentionSeconds,
  collectionName = 'locations'
) {
  const db = connection.db;
  const collections = await db.listCollections({ name: collectionName }).toArray();
  if (collections.length === 0) return 0;
  const cutoff = new Date(Date.now() - retentionSeconds * 1000);
  return db.collection(collectionName).countDocuments({ timestamp: { $lt: cutoff } });
}

/**
 * Safely ensures a single-field TTL index on `{ timestamp: 1 }` with `expireAfterSeconds`.
 * If a conflicting non-TTL index or a TTL index with a different duration exists on `{ timestamp: 1 }`,
 * it is replaced atomically without deleting any documents immediately.
 */
export async function ensureLocationTtlIndex(
  connection,
  expireAfterSeconds = env.gpsRetentionSeconds,
  collectionName = 'locations'
) {
  const ttlSeconds = Number(expireAfterSeconds) > 0
    ? Number(expireAfterSeconds)
    : DEFAULT_GPS_RETENTION_SECONDS;
  const db = connection.db;
  const collection = db.collection(collectionName);
  const collections = await db.listCollections({ name: collectionName }).toArray();
  const expiredCount = await countExpiredLocations(connection, ttlSeconds, collectionName);

  if (collections.length === 0) {
    await collection.createIndex(
      { timestamp: 1 },
      { expireAfterSeconds: ttlSeconds, name: GPS_TTL_INDEX_NAME }
    );
    return {
      action: 'created',
      indexName: GPS_TTL_INDEX_NAME,
      expireAfterSeconds: ttlSeconds,
      expiredCount: 0,
    };
  }

  const indexes = await collection.indexes();
  const singleTimestampIndexes = indexes.filter((idx) => {
    const keys = Object.keys(idx.key || {});
    return keys.length === 1 && idx.key.timestamp === 1;
  });

  const exactMatch = singleTimestampIndexes.find(
    (idx) => idx.expireAfterSeconds === ttlSeconds
  );

  if (exactMatch && singleTimestampIndexes.length === 1) {
    return {
      action: 'unchanged',
      indexName: exactMatch.name,
      expireAfterSeconds: ttlSeconds,
      expiredCount,
    };
  }

  let migrated = false;
  for (const idx of singleTimestampIndexes) {
    if (idx.name && idx.name !== '_id_') {
      await collection.dropIndex(idx.name);
      migrated = true;
    }
  }

  await collection.createIndex(
    { timestamp: 1 },
    { expireAfterSeconds: ttlSeconds, name: GPS_TTL_INDEX_NAME }
  );

  // Verify the TTL index exists with the expected duration
  const verifiedIndexes = await collection.indexes();
  const verified = verifiedIndexes.find(
    (idx) =>
      Object.keys(idx.key || {}).length === 1 &&
      idx.key.timestamp === 1 &&
      idx.expireAfterSeconds === ttlSeconds
  );

  if (!verified) {
    throw new Error(
      `Failed to verify TTL index on ${collectionName}.timestamp with expireAfterSeconds=${ttlSeconds}`
    );
  }

  return {
    action: migrated ? 'migrated' : 'created',
    indexName: verified.name,
    expireAfterSeconds: verified.expireAfterSeconds,
    expiredCount,
  };
}

/**
 * Clears expired temporary GPS coordinate snapshot fields from completed/cancelled Trip documents
 * without deleting the trip document itself or touching active/scheduled trips or newer coordinates.
 */
export async function cleanupExpiredTripCoordinates(
  retentionSeconds = env.gpsRetentionSeconds
) {
  const cutoff = new Date(Date.now() - retentionSeconds * 1000);
  const result = await Trip.updateMany(
    {
      status: { $in: ['completed', 'cancelled'] },
      lastLocationAt: { $ne: null, $lt: cutoff },
    },
    {
      $set: {
        lastLatitude: null,
        lastLongitude: null,
        lastSpeedKmh: null,
        lastAccuracyMeters: null,
        lastLocationAt: null,
      },
    }
  );
  return {
    matchedCount: result.matchedCount ?? 0,
    modifiedCount: result.modifiedCount ?? 0,
    cutoff,
  };
}

export function startGpsRetentionCleanupScheduler(intervalMs = 60 * 60 * 1000) {
  // Run once shortly after startup without blocking server listen
  cleanupExpiredTripCoordinates()
    .then((res) => {
      if (res.modifiedCount > 0) {
        console.log(
          `[KEC CampusBus GPS Retention] Cleared expired coordinate fields on ${res.modifiedCount} completed/cancelled trip(s).`
        );
      }
    })
    .catch((err) => {
      console.warn('[KEC CampusBus GPS Retention] Initial trip coordinate cleanup failed:', err.message);
    });

  const timer = setInterval(() => {
    cleanupExpiredTripCoordinates()
      .then((res) => {
        if (res.modifiedCount > 0) {
          console.log(
            `[KEC CampusBus GPS Retention] Cleared expired coordinate fields on ${res.modifiedCount} completed/cancelled trip(s).`
          );
        }
      })
      .catch((err) => {
        console.warn('[KEC CampusBus GPS Retention] Scheduled trip coordinate cleanup failed:', err.message);
      });
  }, intervalMs);

  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  return timer;
}
