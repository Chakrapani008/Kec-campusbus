import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { evaluateStopsAndProgress, calculateEta } from './etaService.js';
import { resolveEffectiveDriverForBus } from './driverResolutionService.js';
import { getCurrentIstShift, toIstDateString } from '../utils/timeUtils.js';
import { env } from '../config/env.js';

export async function buildLiveFleetSnapshot({ busId = null, routeId = null } = {}) {
  const busFilter = { isActive: true };
  if (busId) busFilter._id = busId;
  if (routeId) busFilter.assignedRoute = routeId;

  const buses = await Bus.find(busFilter)
    .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .populate('assignedRoute')
    .sort({ busNumber: 1 });

  const busIds = buses.map((b) => b._id);
  const activeTrips = await Trip.find({
    bus: { $in: busIds },
    status: 'active',
  })
    .populate('driver', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .populate('route')
    .populate('replacement');

  const tripByBus = new Map(activeTrips.map((t) => [t.bus.toString(), t]));
  const dateIST = toIstDateString();
  const currentShift = getCurrentIstShift();

  const items = await Promise.all(
    buses.map(async (bus) => {
      const trip = tripByBus.get(bus._id.toString()) || null;
      const route = trip?.route || bus.assignedRoute || null;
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
      if (trip) {
        progress = evaluateStopsAndProgress({
          stops,
          latitude: trip.lastLatitude,
          longitude: trip.lastLongitude,
          currentStopIndex: trip.currentStopIndex,
          completedStopIndices: trip.completedStopIndices,
        });

        if (trip.lastLocationAt) {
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

      const trackingStatus = !trip
        ? bus.status === 'maintenance'
          ? 'maintenance'
          : 'idle'
        : isGpsStale
          ? 'offline_stale'
          : 'live';

      return {
        bus: {
          _id: bus._id,
          busNumber: bus.busNumber,
          registrationNumber: bus.registrationNumber,
          capacity: bus.capacity,
          status: bus.status,
          requiresDriverAssignment: Boolean(bus.requiresDriverAssignment || !effective.driver),
          isDemoData: bus.isDemoData,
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
              isDemoData: route.isDemoData,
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
              isSimulated: trip.isSimulated,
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
