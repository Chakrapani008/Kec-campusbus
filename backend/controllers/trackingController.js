import { Trip } from '../models/Trip.js';
import { Bus } from '../models/Bus.js';
import { Location } from '../models/Location.js';
import { Route } from '../models/Route.js';
import { DriverReplacement } from '../models/DriverReplacement.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { evaluateStopsAndProgress, calculateEta } from '../services/etaService.js';
import { buildLiveFleetSnapshot } from '../services/fleetService.js';
import {
  recordGpsSessionFix,
  closeOpenGpsSession,
  formatBusActivityRow,
} from '../services/gpsSessionService.js';
import { emitToAuthorizedRooms, getIo } from '../sockets/socketHandler.js';
import { toIstDateString } from '../utils/timeUtils.js';

async function notifyBusStudents({
  trip,
  busId,
  routeId,
  busNumber,
  eventType,
  stopName,
  timestamp,
}) {
  const students = await User.find({
    role: 'student',
    isActive: true,
    approvalStatus: 'approved',
    deletedAt: null,
    $or: [{ assignedBus: busId }, { assignedRoute: routeId }],
  }).select('_id boardingPoint');

  if (students.length === 0) return;

  const reached = eventType === 'stop:reached';
  const departed = eventType === 'stop:departed';
  const title = reached
    ? `${busNumber} reached ${stopName}`
    : `${busNumber} departed ${stopName}`;
  const timeLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(timestamp);
  const docs = [];

  for (const student of students) {
    const boardingMatch =
      !student.boardingPoint ||
      !stopName ||
      student.boardingPoint.toLowerCase() === String(stopName).toLowerCase();
    const message = reached
      ? `Your bus ${busNumber} has reached ${stopName} at ${timeLabel}.`
      : `Your bus ${busNumber} has departed ${stopName} at ${timeLabel}.`;

    docs.push({
      user: student._id,
      title,
      message,
      category: 'system',
      isRead: false,
    });

    if (boardingMatch) {
      emitToAuthorizedRooms({
        busId,
        routeId,
        userId: student._id,
        event: reached ? 'stop:reached' : 'stop:departed',
        payload: { busId: String(busId), tripId: String(trip._id), stopName, timestamp },
      });
    }
  }

  await Notification.insertMany(docs);
}

export const updateDriverGps = asyncHandler(async (req, res) => {
  const { tripId, busId, latitude, longitude, accuracy, speed, heading, isSimulated, sessionId } =
    req.validated;

  const trip = await Trip.findOne({
    _id: tripId,
    bus: busId,
    driver: req.user._id,
    status: 'active',
  })
    .populate('route')
    .populate('bus', 'busNumber registrationNumber capacity status');

  if (!trip) {
    throw new AppError(
      'Active trip verification failed. Make sure you are assigned to this bus and have an active trip.',
      403
    );
  }

  // Only admin-triggered simulator or explicit demo mode can tag simulated points
  const simulatedFlag = Boolean(isSimulated && req.user.role === 'admin');
  const timestamp = new Date();
  const speedKmh = typeof speed === 'number' ? Number(speed.toFixed(1)) : null;

  const locationDoc = await Location.create({
    bus: busId,
    trip: trip._id,
    driver: req.user._id,
    latitude,
    longitude,
    accuracy: typeof accuracy === 'number' ? accuracy : null,
    speed: speedKmh,
    heading: typeof heading === 'number' ? heading : null,
    timestamp,
    isSimulated: simulatedFlag,
  });

  const stops = trip.route?.stops || [];
  const progress = evaluateStopsAndProgress({
    stops,
    latitude,
    longitude,
    currentStopIndex: trip.currentStopIndex,
    completedStopIndices: trip.completedStopIndices,
    stopVisits: trip.stopVisits,
    timestamp,
    confirmationSource: simulatedFlag ? 'demo' : 'gps',
  });

  await Trip.findByIdAndUpdate(trip._id, {
    $set: {
      lastLatitude: latitude,
      lastLongitude: longitude,
      lastSpeedKmh: speedKmh,
      lastAccuracyMeters: typeof accuracy === 'number' ? accuracy : null,
      lastLocationAt: timestamp,
      currentStopIndex: progress.currentStopIndex,
      completedStopIndices: progress.completedStopIndices,
      stopVisits: progress.stopVisitUpdates,
    },
  });

  const { session, created, resumedFromOffline } = await recordGpsSessionFix({
    trip,
    busNumber: trip.bus?.busNumber,
    driverName: req.user.name,
    routeName: trip.route?.routeName,
    driverId: req.user._id,
    timestamp,
    sessionId,
    isSimulated: simulatedFlag,
  });

  if (created || resumedFromOffline) {
    const io = getIo();
    if (io) {
      io.to('role:admin').emit('bus:activity', formatBusActivityRow(session, timestamp.getTime()));
    }
  }

  const eta = await calculateEta({
    latitude,
    longitude,
    speedKmh,
    lastLocationAt: timestamp,
    nextStop: progress.nextStop,
    distanceToNextStopMeters: progress.distanceToNextStopMeters,
  });

  const livePayload = {
    busId: String(busId),
    busNumber: trip.bus?.busNumber,
    tripId: String(trip._id),
    routeId: String(trip.route?._id),
    driverId: String(req.user._id),
    latitude,
    longitude,
    accuracy: locationDoc.accuracy,
    speed: speedKmh,
    heading: locationDoc.heading,
    timestamp,
    isSimulated: simulatedFlag,
    progress,
    eta,
  };

  for (const reached of progress.reachedEvents || []) {
    await notifyBusStudents({
      trip,
      busId,
      routeId: trip.route?._id,
      busNumber: trip.bus?.busNumber,
      eventType: 'stop:reached',
      stopName: reached.stop.name,
      timestamp,
    });
    emitToAuthorizedRooms({
      busId,
      routeId: trip.route?._id,
      event: 'stop:reached',
      payload: {
        busId: String(busId),
        tripId: String(trip._id),
        stopIndex: reached.stopIndex,
        stopName: reached.stop.name,
        timestamp,
      },
    });
  }

  for (const departed of progress.departedEvents || []) {
    await notifyBusStudents({
      trip,
      busId,
      routeId: trip.route?._id,
      busNumber: trip.bus?.busNumber,
      eventType: 'stop:departed',
      stopName: departed.stop.name,
      timestamp,
    });
    emitToAuthorizedRooms({
      busId,
      routeId: trip.route?._id,
      event: 'stop:departed',
      payload: {
        busId: String(busId),
        tripId: String(trip._id),
        stopIndex: departed.stopIndex,
        stopName: departed.stop.name,
        timestamp,
      },
    });
  }

  emitToAuthorizedRooms({
    busId,
    routeId: trip.route?._id,
    event: 'bus:location',
    payload: livePayload,
  });

  res.status(201).json({
    success: true,
    location: livePayload,
    gpsSessionId: session.sessionId,
  });
});

export const stopDriverGps = asyncHandler(async (req, res) => {
  const { tripId, busId } = req.validated;

  const trip = await Trip.findOne({
    _id: tripId,
    bus: busId,
    driver: req.user._id,
    status: 'active',
  });

  if (!trip) {
    throw new AppError(
      'Active trip verification failed. Make sure you are assigned to this bus and have an active trip.',
      403
    );
  }

  const closedSession = await closeOpenGpsSession({
    tripId: trip._id,
    driverId: req.user._id,
    reason: 'stopped',
    closedAt: new Date(),
  });

  const formatted = closedSession ? formatBusActivityRow(closedSession) : null;
  if (formatted) {
    const io = getIo();
    if (io) {
      io.to('role:admin').emit('bus:activity', formatted);
    }
  }

  res.json({
    success: true,
    session: formatted,
  });
});

export const getLiveTracking = asyncHandler(async (req, res) => {
  const { busId, routeId } = req.query;

  if (req.user.role === 'student') {
    // Students can inspect their assigned bus/route or browse active KEC routes/buses (read-only)
    const fleet = await buildLiveFleetSnapshot({
      busId: busId || null,
      routeId: routeId || null,
    });
    return res.json({ success: true, fleet });
  }

  if (req.user.role === 'driver') {
    const todayIST = toIstDateString();
    const [activeTrip, activeReplacements] = await Promise.all([
      Trip.findOne({ driver: req.user._id, status: 'active' }).select('bus'),
      DriverReplacement.find({
        replacementDriverId: req.user._id,
        status: { $in: ['Active', 'Scheduled'] },
        startDate: { $lte: todayIST },
        endDate: { $gte: todayIST },
      }).select('busId'),
    ]);

    const busIds = new Set();
    const assignedBusId = req.user.assignedBus?._id || req.user.assignedBus;
    if (assignedBusId) busIds.add(String(assignedBusId));
    if (activeTrip?.bus) busIds.add(String(activeTrip.bus));
    activeReplacements.forEach((r) => {
      if (r.busId) busIds.add(String(r.busId));
    });

    if (busIds.size === 0) {
      return res.json({ success: true, fleet: [] });
    }
    const snapshots = await Promise.all(
      Array.from(busIds).map((id) => buildLiveFleetSnapshot({ busId: id }))
    );
    return res.json({ success: true, fleet: snapshots.flat() });
  }

  // Admin gets full fleet
  const fleet = await buildLiveFleetSnapshot({
    busId: busId || null,
    routeId: routeId || null,
  });
  res.json({ success: true, fleet });
});

export const getTripLocationHistory = asyncHandler(async (req, res) => {
  const { tripId } = req.params;
  const trip = await Trip.findById(tripId);
  if (!trip) throw new AppError('Trip not found.', 404);

  if (req.user.role === 'driver' && String(trip.driver) !== String(req.user._id)) {
    throw new AppError('Access denied to another driver trip history.', 403);
  }

  const locations = await Location.find({ trip: tripId })
    .sort({ timestamp: 1 })
    .limit(500);

  res.json({ success: true, locations });
});

/**
 * Isolated demonstration GPS simulator for authorized Admin project demonstrations.
 * Strictly marks trips and locations with isSimulated: true and only operates on demo buses/routes.
 */
export const simulateDemoStep = asyncHandler(async (req, res) => {
  const { busId, stopIndex } = req.validated;

  const bus = await Bus.findById(busId).populate('assignedRoute').populate('assignedDriver');
  if (!bus) throw new AppError('Bus not found.', 404);
  if (!bus.isDemoData) {
    throw new AppError(
      'GPS simulator is isolated to demonstration data only and cannot overwrite live production buses.',
      403
    );
  }
  if (!bus.assignedRoute || !bus.assignedDriver) {
    throw new AppError('Demo bus must have an assigned route and driver.', 400);
  }

  const route = await Route.findById(bus.assignedRoute._id);
  const orderedStops = [...(route?.stops || [])].sort((a, b) => a.order - b.order);
  if (!orderedStops.length) {
    throw new AppError('Route has no stops to simulate.', 400);
  }

  let trip = await Trip.findOne({ bus: bus._id, status: 'active' });
  if (!trip) {
    trip = await Trip.create({
      bus: bus._id,
      route: route._id,
      driver: bus.assignedDriver._id,
      shift: 'morning',
      status: 'active',
      tripCondition: 'on_time',
      startedAt: new Date(),
      currentStopIndex: 0,
      completedStopIndices: [],
      isSimulated: true,
    });
    bus.status = 'active';
    await bus.save();
  }

  const targetIdx =
    typeof stopIndex === 'number'
      ? Math.min(Math.max(0, stopIndex), orderedStops.length - 1)
      : Math.min(trip.currentStopIndex + 1, orderedStops.length - 1);

  const targetStop = orderedStops[targetIdx];
  const prevStop = orderedStops[Math.max(0, targetIdx - 1)];

  // Interpolate slightly before or at the stop so coordinates stay strictly on the real route stops
  const lat = Number(((prevStop.latitude + targetStop.latitude) / 2).toFixed(6));
  const lng = Number(((prevStop.longitude + targetStop.longitude) / 2).toFixed(6));
  const simLat = stopIndex !== undefined ? targetStop.latitude : lat;
  const simLng = stopIndex !== undefined ? targetStop.longitude : lng;
  const speedKmh = 36;
  const timestamp = new Date();

  await Location.create({
    bus: bus._id,
    trip: trip._id,
    driver: bus.assignedDriver._id,
    latitude: simLat,
    longitude: simLng,
    accuracy: 12,
    speed: speedKmh,
    timestamp,
    isSimulated: true,
  });

  const progress = evaluateStopsAndProgress({
    stops: orderedStops,
    latitude: simLat,
    longitude: simLng,
    currentStopIndex: targetIdx,
    completedStopIndices: Array.from({ length: targetIdx + 1 }, (_, i) => i),
    stopVisits: trip.stopVisits,
    timestamp,
    confirmationSource: 'demo',
  });

  trip.lastLatitude = simLat;
  trip.lastLongitude = simLng;
  trip.lastSpeedKmh = speedKmh;
  trip.lastAccuracyMeters = 12;
  trip.lastLocationAt = timestamp;
  trip.currentStopIndex = progress.currentStopIndex;
  trip.completedStopIndices = progress.completedStopIndices;
  trip.stopVisits = progress.stopVisitUpdates;
  trip.isSimulated = true;
  await trip.save();

  const eta = await calculateEta({
    latitude: simLat,
    longitude: simLng,
    speedKmh,
    lastLocationAt: timestamp,
    nextStop: progress.nextStop,
    distanceToNextStopMeters: progress.distanceToNextStopMeters,
  });

  const payload = {
    busId: String(bus._id),
    busNumber: bus.busNumber,
    tripId: String(trip._id),
    routeId: String(route._id),
    latitude: simLat,
    longitude: simLng,
    accuracy: 12,
    speed: speedKmh,
    timestamp,
    isSimulated: true,
    progress,
    eta,
  };

  emitToAuthorizedRooms({
    busId: bus._id,
    routeId: route._id,
    event: 'bus:location',
    payload,
  });

  res.json({ success: true, simulation: payload });
});
