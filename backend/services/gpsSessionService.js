import crypto from 'crypto';
import { GpsSession } from '../models/GpsSession.js';
import { env } from '../config/env.js';
import { formatIstDate, formatIstTime12h, toIstDateString } from '../utils/timeUtils.js';

export function computeGpsSessionStatus(session, nowMs = Date.now()) {
  if (session.isClosed || session.gpsOffAt) {
    return 'Stopped';
  }
  const ageMs = nowMs - new Date(session.lastUpdateAt).getTime();
  return ageMs <= env.gpsStaleThresholdMs ? 'Running' : 'Offline';
}

export function formatBusActivityRow(session, nowMs = Date.now()) {
  const status = computeGpsSessionStatus(session, nowMs);
  return {
    _id: String(session._id),
    sessionId: session.sessionId,
    tripId: String(session.trip),
    busId: String(session.bus),
    routeId: String(session.route),
    driverId: String(session.driver),
    busNumber: session.busNumber,
    driverName: session.driverName,
    routeName: session.routeName,
    shift: session.shift,
    date: formatIstDate(session.gpsOnAt),
    dateIsoIst: toIstDateString(session.gpsOnAt),
    gpsOnTime: formatIstTime12h(session.gpsOnAt),
    gpsOffTime: session.gpsOffAt ? formatIstTime12h(session.gpsOffAt) : '—',
    gpsOnAt: session.gpsOnAt,
    gpsOffAt: session.gpsOffAt,
    lastUpdateAt: session.lastUpdateAt,
    lastActivityAt: session.lastActivityAt,
    status,
    isClosed: Boolean(session.isClosed),
  };
}

/**
 * Record a valid GPS fix into the active GpsSession (or atomically create one on first valid fix).
 * Never duplicates open sessions on retries/concurrent requests.
 */
export async function recordGpsSessionFix({
  trip,
  busNumber,
  driverName,
  routeName,
  driverId,
  timestamp = new Date(),
  sessionId = null,
  isSimulated = false,
}) {
  const existingOpen = await GpsSession.findOne({
    trip: trip._id,
    driver: driverId,
    isClosed: false,
  });

  if (existingOpen) {
    const prevUpdateMs = new Date(existingOpen.lastUpdateAt).getTime();
    const resumedFromOffline =
      Boolean(existingOpen.offlineNotifiedAt) ||
      timestamp.getTime() - prevUpdateMs > env.gpsStaleThresholdMs;
    const updated = await GpsSession.findOneAndUpdate(
      { _id: existingOpen._id, isClosed: false },
      {
        $set: {
          lastUpdateAt: timestamp,
          lastActivityAt: timestamp,
          offlineNotifiedAt: null,
        },
      },
      { new: true }
    );
    if (updated) {
      return { session: updated, created: false, resumedFromOffline };
    }
  }

  const newSessionId = sessionId || crypto.randomUUID();
  try {
    const created = await GpsSession.create({
      sessionId: newSessionId,
      trip: trip._id,
      bus: trip.bus?._id || trip.bus,
      route: trip.route?._id || trip.route,
      driver: driverId,
      shift: trip.shift || 'morning',
      busNumber: busNumber || 'Unknown',
      driverName: driverName || 'Unknown',
      routeName: routeName || 'Unknown',
      gpsOnAt: timestamp,
      gpsOffAt: null,
      lastUpdateAt: timestamp,
      lastActivityAt: timestamp,
      isClosed: false,
      closedReason: null,
      isSimulated: Boolean(isSimulated),
    });
    return { session: created, created: true, resumedFromOffline: false };
  } catch (err) {
    // Handle concurrent first-fix race cleanly by updating the winning open session
    if (err?.code === 11000) {
      const winner = await GpsSession.findOneAndUpdate(
        { trip: trip._id, driver: driverId, isClosed: false },
        {
          $set: {
            lastUpdateAt: timestamp,
            lastActivityAt: timestamp,
            offlineNotifiedAt: null,
          },
        },
        { new: true }
      );
      if (winner) {
        return { session: winner, created: false, resumedFromOffline: false };
      }
    }
    throw err;
  }
}

/**
 * Close an open GPS session on confirmed Stop GPS Sharing, trip end, or driver handover.
 * Never overwrites an already-recorded gpsOffAt timestamp.
 */
export async function closeOpenGpsSession({
  tripId,
  driverId = null,
  reason = 'stopped',
  closedAt = new Date(),
}) {
  const filter = {
    trip: tripId,
    isClosed: false,
    gpsOffAt: null,
  };
  if (driverId) {
    filter.driver = driverId;
  }

  const updated = await GpsSession.findOneAndUpdate(
    filter,
    {
      $set: {
        gpsOffAt: closedAt,
        lastActivityAt: closedAt,
        isClosed: true,
        closedReason: reason,
      },
    },
    { new: true }
  );

  return updated;
}

export async function closeAllOpenSessionsForTrip(tripId, reason = 'trip_ended', closedAt = new Date()) {
  const openSessions = await GpsSession.find({
    trip: tripId,
    isClosed: false,
    gpsOffAt: null,
  });

  if (!openSessions.length) return [];

  await GpsSession.updateMany(
    { _id: { $in: openSessions.map((s) => s._id) } },
    {
      $set: {
        gpsOffAt: closedAt,
        lastActivityAt: closedAt,
        isClosed: true,
        closedReason: reason,
      },
    }
  );

  return GpsSession.find({ _id: { $in: openSessions.map((s) => s._id) } });
}

export async function listRecentBusActivity(limit = 50) {
  const sessions = await GpsSession.find({ isSimulated: { $ne: true } })
    .sort({ lastActivityAt: -1, gpsOnAt: -1 })
    .limit(limit)
    .lean();

  const nowMs = Date.now();
  return sessions.map((s) => formatBusActivityRow(s, nowMs));
}

/**
 * Detect open sessions that crossed the staleness threshold without a confirmed stop,
 * and mark offlineNotifiedAt once so Socket.IO pushes the Offline transition to admins.
 */
export async function sweepStaleGpsSessions(onOfflineDetected) {
  const cutoff = new Date(Date.now() - env.gpsStaleThresholdMs);
  const staleSessions = await GpsSession.find({
    isClosed: false,
    gpsOffAt: null,
    lastUpdateAt: { $lt: cutoff },
    offlineNotifiedAt: null,
  });

  if (!staleSessions.length) return [];

  const now = new Date();
  await GpsSession.updateMany(
    { _id: { $in: staleSessions.map((s) => s._id) } },
    { $set: { offlineNotifiedAt: now, lastActivityAt: now } }
  );

  const refreshed = await GpsSession.find({
    _id: { $in: staleSessions.map((s) => s._id) },
  }).lean();

  const rows = refreshed.map((s) => formatBusActivityRow(s, now.getTime()));
  if (typeof onOfflineDetected === 'function') {
    rows.forEach((row) => onOfflineDetected(row));
  }
  return rows;
}
