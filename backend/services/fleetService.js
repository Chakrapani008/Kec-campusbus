import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { evaluateStopsAndProgress, calculateEta } from './etaService.js';
import { resolveEffectiveDriverForBus } from './driverResolutionService.js';
import { getCurrentIstShift, toIstDateString } from '../utils/timeUtils.js';
import { env } from '../config/env.js';

export async function buildLiveFleetSnapshot({ busId = null, routeId = null } = {}) {
  const busFilter = { isActive: true, isDemoData: { $ne: true } };
  if (busId) busFilter._id = busId;
  if (routeId) busFilter.assignedRoute = routeId;

  const buses = await Bus.find(busFilter)
    .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .populate('assignedRoute')
    .sort({ busNumber: 1 });

  const busIds = buses.map((b) => b._id);
  const [activeTrips, latestCompletedTrips] = await Promise.all([
    Trip.find({
      bus: { $in: busIds },
      status: 'active',
      isSimulated: { $ne: true },
    })
      .populate('driver', 'name driverId phone profilePhotoUrl isActive deletedAt')
      .populate('route')
      .populate('replacement'),
    Trip.find({
      bus: { $in: busIds },
      status: 'completed',
      isSimulated: { $ne: true },
    })
      .sort({ endedAt: -1, updatedAt: -1 })
      .select('bus status endedAt'),
  ]);

  const tripByBus = new Map(activeTrips.map((t) => [t.bus.toString(), t]));
  const completedByBus = new Map();
  for (const t of latestCompletedTrips) {
    const key = t.bus.toString();
    if (!completedByBus.has(key)) {
      completedByBus.set(key, t);
    }
  }
  const dateIST = toIstDateString();
  const currentShift = getCurrentIstShift();

  const items = await Promise.all(
    buses.map(async (bus) => {
      const trip = tripByBus.get(bus._id.toString()) || null;
      const lastCompleted = completedByBus.get(bus._id.toString()) || null;
      const rawRoute = trip?.route || bus.assignedRoute || null;
      const route = rawRoute && !rawRoute.isDemoData ? rawRoute : null;
      const stops = route?.stops || [];

      const effective = await resolveEffectiveDriverForBus({
        bus,
        shift: trip?.shift || currentShift,
        dateIST,
        activeTrip: trip,
      });

      let progress = {
        currentStop: null,
        nextStop: null,
        currentStopIndex: trip?.currentStopIndex ?? 0,
        completedStopIndices: trip?.completedStopIndices ?? [],
        distanceToNextStopMeters: null,
        remainingRouteDistanceMeters: null,
      };

      let eta = {
        etaMinutes: null,
        etaLabel: 'ETA unavailable',
        isApproximate: true,
        isStale: true,
      };

      let isGpsStale = true;
      const hasValidLocation = Boolean(
        trip &&
          typeof trip.lastLatitude === 'number' &&
          typeof trip.lastLongitude === 'number' &&
          trip.lastLocationAt
      );

      if (trip) {
        progress = evaluateStopsAndProgress({
          stops,
          latitude: trip.lastLatitude,
          longitude: trip.lastLongitude,
          currentStopIndex: trip.currentStopIndex,
          completedStopIndices: trip.completedStopIndices,
          stopVisits: trip.stopVisits,
        });

        if (hasValidLocation) {
          isGpsStale =
            Date.now() - new Date(trip.lastLocationAt).getTime() > env.gpsStaleThresholdMs;
        }

        eta = await calculateEta({
          latitude: trip.lastLatitude,
          longitude: trip.lastLongitude,
          speedKmh: trip.lastSpeedKmh,
          lastLocationAt: trip.lastLocationAt,
          nextStop: progress.nextStop,
          distanceToNextStopMeters: progress.distanceToNextStopMeters,
        });
      }

      const todayIst = toIstDateString();
      const completedToday = Boolean(
        !trip &&
          lastCompleted?.endedAt &&
          toIstDateString(lastCompleted.endedAt) === todayIst
      );

      let trackingStatus = 'idle';
      if (!effective.driver) {
        trackingStatus = 'needs_driver';
      } else if (trip) {
        if (!hasValidLocation) {
          trackingStatus = 'waiting_for_gps';
        } else if (isGpsStale) {
          trackingStatus = 'offline_stale';
        } else {
          trackingStatus = 'live';
        }
      } else if (bus.status === 'maintenance') {
        trackingStatus = 'maintenance';
      } else if (completedToday) {
        trackingStatus = 'completed';
      }

      return {
        bus: {
          _id: bus._id,
          busNumber: bus.busNumber,
          registrationNumber: bus.registrationNumber,
          capacity: bus.capacity,
          status: bus.status,
          requiresDriverAssignment: Boolean(bus.requiresDriverAssignment || !effective.driver),
        },
        driver: effective.driver,
        driverAssignmentStatus: effective.assignmentStatus,
        route: route
          ? {
              _id: route._id,
              routeCode: route.routeCode,
              routeName: route.routeName,
              origin: route.origin,
              destination: route.destination,
              stops: route.stops,
            }
          : null,
        activeTrip: trip
          ? {
              _id: trip._id,
              status: trip.status,
              tripCondition: trip.tripCondition,
              delayMinutes: trip.delayMinutes,
              shift: trip.shift,
              startedAt: trip.startedAt,
              lastLatitude: trip.lastLatitude,
              lastLongitude: trip.lastLongitude,
              lastSpeedKmh: trip.lastSpeedKmh,
              lastAccuracyMeters: trip.lastAccuracyMeters,
              lastLocationAt: trip.lastLocationAt,
              stopVisits: trip.stopVisits || [],
              currentStopIndex: trip.currentStopIndex,
              completedStopIndices: trip.completedStopIndices || [],
            }
          : null,
        trackingStatus,
        isGpsStale,
        progress,
        eta,
      };
    })
  );

  return items;
}
