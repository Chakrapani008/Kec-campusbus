import { env } from '../config/env.js';

const EARTH_RADIUS_METERS = 6371000;
const ROAD_TORTUOSITY_FACTOR = 1.25;
const STALE_GPS_THRESHOLD_MS = 120 * 1000; // 2 minutes

export function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(lat1, lon1, lat2, lon2) {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Evaluate geofencing and determine current stop, next stop, and remaining distance.
 */
export function evaluateStopsAndProgress({
  stops = [],
  latitude,
  longitude,
  currentStopIndex = 0,
  completedStopIndices = [],
  stopVisits = [],
  timestamp = new Date(),
  confirmationSource = 'gps',
}) {
  if (!Array.isArray(stops) || stops.length === 0) {
    return {
      currentStop: null,
      nextStop: null,
      currentStopIndex: 0,
      completedStopIndices,
      geofenceMatchedStopIndex: null,
      distanceToNextStopMeters: null,
      remainingRouteDistanceMeters: null,
    };
  }

  const orderedStops = [...stops].sort((a, b) => a.order - b.order);
  const completedSet = new Set(completedStopIndices);
  let resolvedCurrentIndex = Math.min(Math.max(0, currentStopIndex), orderedStops.length - 1);
  let geofenceMatchedStopIndex = null;
  let reachedStopIndex = null;
  const visits = new Map(
    (Array.isArray(stopVisits) ? stopVisits : []).map((visit) => [Number(visit.stopIndex), visit])
  );
  const reachedEvents = [];
  const departedEvents = [];

  if (typeof latitude === 'number' && typeof longitude === 'number') {
    for (let i = 0; i < orderedStops.length; i += 1) {
      const stop = orderedStops[i];
      const arrivalRadius = stop.geofenceRadiusMeters || 150;
      const exitRadius = Math.max(arrivalRadius * 1.5, arrivalRadius + 50);
      const dist = haversineDistanceMeters(latitude, longitude, stop.latitude, stop.longitude);
      const visit = visits.get(i);

      if ((!visit || visit.status === 'Upcoming') && dist <= arrivalRadius) {
        geofenceMatchedStopIndex = i;
        reachedEvents.push({ stop, stopIndex: i, timestamp });
        visits.set(i, {
          stopId: stop._id || null,
          stopName: stop.name,
          stopIndex: i,
          status: 'Reached',
          scheduledArrivalTime: stop.morningTime || stop.eveningTime || '',
          actualArrivalTime: timestamp,
          actualDepartureTime: null,
          confirmationSource,
        });
        resolvedCurrentIndex = i;
        reachedStopIndex = i;
      } else if (visit?.status === 'Reached' && dist > exitRadius) {
        departedEvents.push({ stop, stopIndex: i, timestamp });
        visits.set(i, {
          ...visit,
          status: 'Passed',
          actualDepartureTime: visit.actualDepartureTime || timestamp,
        });
        completedSet.add(i);
        resolvedCurrentIndex = Math.min(i + 1, orderedStops.length - 1);
      } else if (visit?.status === 'Passed') {
        completedSet.add(i);
      }
    }
  }

  // Manual/GPS geofence fallback for pre-existing trips without stopVisits.
  if (completedStopIndices.length > 0) {
    completedStopIndices.forEach((idx) => completedSet.add(idx));
  }
  if (geofenceMatchedStopIndex !== null && completedSet.size === 0) {
    resolvedCurrentIndex = geofenceMatchedStopIndex;
  }

  const nextSearchIndex =
    reachedStopIndex !== null ? reachedStopIndex + 1 : resolvedCurrentIndex;
  let nextStopIdx = orderedStops.findIndex(
    (_, idx) => idx >= nextSearchIndex && !completedSet.has(idx)
  );
  if (nextStopIdx === -1) nextStopIdx = -1;

  const currentStop = orderedStops[resolvedCurrentIndex] || null;
  const nextStop = nextStopIdx !== -1 ? orderedStops[nextStopIdx] : null;

  let distanceToNextStopMeters = null;
  let remainingRouteDistanceMeters = null;

  if (typeof latitude === 'number' && typeof longitude === 'number' && nextStop) {
    distanceToNextStopMeters = Math.round(
      haversineDistanceMeters(latitude, longitude, nextStop.latitude, nextStop.longitude)
    );
    let total = distanceToNextStopMeters;
    for (let i = nextStopIdx; i < orderedStops.length - 1; i += 1) {
      total += haversineDistanceMeters(
        orderedStops[i].latitude,
        orderedStops[i].longitude,
        orderedStops[i + 1].latitude,
        orderedStops[i + 1].longitude
      );
    }
    remainingRouteDistanceMeters = Math.round(total * ROAD_TORTUOSITY_FACTOR);
  }

  const stopVisitUpdates = orderedStops.map((stop, idx) => {
    const existing = visits.get(idx);
    return existing || {
      stopId: stop._id || null,
      stopName: stop.name,
      stopIndex: idx,
      status: completedSet.has(idx) ? 'Passed' : 'Upcoming',
      scheduledArrivalTime: stop.morningTime || stop.eveningTime || '',
      actualArrivalTime: null,
      actualDepartureTime: null,
      confirmationSource: 'system',
    };
  });

  return {
    currentStop,
    nextStop,
    currentStopIndex: resolvedCurrentIndex,
    completedStopIndices: Array.from(completedSet).sort((a, b) => a - b),
    stopVisitUpdates,
    reachedEvents,
    departedEvents,
    geofenceMatchedStopIndex,
    distanceToNextStopMeters,
    remainingRouteDistanceMeters,
  };
}

/**
 * Optionally queries a configured OSRM routing server if OSRM_BASE_URL is set.
 * Falls back gracefully to road-adjusted Haversine distance.
 */
async function tryOsrmDurationMinutes(fromLat, fromLon, toLat, toLon) {
  if (!env.osrmBaseUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const url = `${env.osrmBaseUrl.replace(/\/$/, '')}/route/v1/driving/${fromLon},${fromLat};${toLon},${toLat}?overview=false`;
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    const durationSec = data?.routes?.[0]?.duration;
    if (typeof durationSec === 'number' && durationSec > 0) {
      return Math.max(1, Math.round(durationSec / 60));
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Calculates ETA honestly. Never fabricates random values.
 * Returns "ETA unavailable" when GPS or speed data is missing or stale.
 */
export async function calculateEta({
  latitude,
  longitude,
  speedKmh,
  lastLocationAt,
  nextStop,
  distanceToNextStopMeters,
}) {
  if (
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !lastLocationAt ||
    !nextStop ||
    typeof distanceToNextStopMeters !== 'number'
  ) {
    return {
      etaMinutes: null,
      etaLabel: 'ETA unavailable',
      isApproximate: true,
      isStale: true,
      reason: 'GPS coordinates or next stop unavailable',
    };
  }

  const ageMs = Date.now() - new Date(lastLocationAt).getTime();
  if (ageMs > STALE_GPS_THRESHOLD_MS) {
    return {
      etaMinutes: null,
      etaLabel: 'ETA unavailable',
      isApproximate: true,
      isStale: true,
      reason: 'GPS signal is stale (> 2 minutes old)',
    };
  }

  // Try configured routing service first
  const osrmMinutes = await tryOsrmDurationMinutes(
    latitude,
    longitude,
    nextStop.latitude,
    nextStop.longitude
  );
  if (osrmMinutes !== null) {
    return {
      etaMinutes: osrmMinutes,
      etaLabel: `~${osrmMinutes} min (approx.)`,
      isApproximate: true,
      isStale: false,
      source: 'routing_service',
    };
  }

  if (typeof speedKmh !== 'number' || speedKmh <= 2) {
    return {
      etaMinutes: null,
      etaLabel: 'ETA unavailable',
      isApproximate: true,
      isStale: false,
      reason: 'Live bus speed unavailable or bus is stationary',
    };
  }

  const roadDistanceKm = (distanceToNextStopMeters * ROAD_TORTUOSITY_FACTOR) / 1000;
  const effectiveSpeedKmh = Math.min(Math.max(speedKmh, 10), 80);
  const etaMinutes = Math.max(1, Math.round((roadDistanceKm / effectiveSpeedKmh) * 60));

  return {
    etaMinutes,
    etaLabel: `~${etaMinutes} min (approx.)`,
    isApproximate: true,
    isStale: false,
    source: 'speed_distance',
  };
}
