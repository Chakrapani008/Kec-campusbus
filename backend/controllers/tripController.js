import { Trip } from '../models/Trip.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { User } from '../models/User.js';
import { DriverReplacement } from '../models/DriverReplacement.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { resolveEffectiveDriverForBus, syncReplacementStatuses } from '../services/driverResolutionService.js';
import {
  closeOpenGpsSession,
  closeAllOpenSessionsForTrip,
  formatBusActivityRow,
} from '../services/gpsSessionService.js';
import { emitToAuthorizedRooms, getIo } from '../sockets/socketHandler.js';
import { getCurrentIstShift, toIstDateString } from '../utils/timeUtils.js';

export const listTrips = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.busId) filter.bus = req.query.busId;
  if (req.user.role === 'driver') {
    filter.driver = req.user._id;
  }

  const trips = await Trip.find(filter)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route', 'routeCode routeName origin destination stops')
    .populate('driver', 'name driverId phone')
    .sort({ createdAt: -1 })
    .limit(100);

  res.json({ success: true, trips });
});

export const adminCreateTrip = asyncHandler(async (req, res) => {
  const { bus, route, driver, shift, schedule, notes } = req.validated;

  const [busDoc, routeDoc, driverDoc] = await Promise.all([
    Bus.findById(bus),
    Route.findById(route),
    User.findOne({ _id: driver, role: 'driver', isActive: true, deletedAt: null }),
  ]);

  if (!busDoc) throw new AppError('Bus not found.', 400);
  if (!routeDoc) throw new AppError('Route not found.', 400);
  if (!driverDoc) throw new AppError('Driver not found, inactive, or deleted.', 400);

  const trip = await Trip.create({
    bus,
    route,
    driver,
    shift,
    schedule: schedule || null,
    status: 'scheduled',
    notes,
  });

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName origin destination')
    .populate('driver', 'name driverId');

  res.status(201).json({ success: true, trip: populated });
});

export const startTrip = asyncHandler(async (req, res) => {
  const driverId = req.user._id;
  const { shift = getCurrentIstShift(), scheduleId = null, notes = '', busId = null } = req.body || {};
  const todayIST = toIstDateString();

  await syncReplacementStatuses(todayIST);

  let bus = null;

  if (busId) {
    bus = await Bus.findOne({ _id: busId, isActive: true })
      .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
      .populate('assignedRoute');
    if (!bus) {
      throw new AppError('Selected bus is not found or inactive.', 404);
    }
  } else {
    const activeReplacementForDriver = await DriverReplacement.findOne({
      replacementDriverId: driverId,
      status: { $in: ['Active', 'Scheduled'] },
      startDate: { $lte: todayIST },
      endDate: { $gte: todayIST },
      shift: { $in: [shift, 'full_day'] },
    }).sort({ createdAt: -1 });

    if (activeReplacementForDriver) {
      bus = await Bus.findOne({ _id: activeReplacementForDriver.busId, isActive: true })
        .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
        .populate('assignedRoute');
    }

    if (!bus) {
      bus = await Bus.findOne({
        $or: [{ _id: req.user.assignedBus?._id || req.user.assignedBus }, { assignedDriver: driverId }],
        isActive: true,
      })
        .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
        .populate('assignedRoute');
    }
  }

  if (!bus) {
    throw new AppError('You do not have an active assigned or replacement bus. Contact KEC transport admin.', 400);
  }

  const existingActiveTrip = await Trip.findOne({
    $or: [{ driver: driverId, status: 'active' }, { bus: bus._id, status: 'active' }],
  });

  if (existingActiveTrip) {
    throw new AppError('An active trip is already running for you or this bus.', 409);
  }

  const effective = await resolveEffectiveDriverForBus({
    bus,
    shift,
    dateIST: todayIST,
  });

  if (!effective.driver || String(effective.driver._id) !== String(driverId)) {
    if (effective.assignmentStatus === 'Temporary' && effective.driver) {
      throw new AppError(
        `Access denied. Bus ${bus.busNumber} (${shift} shift) is currently assigned to temporary replacement driver ${effective.driver.name}.`,
        403
      );
    }
    throw new AppError(
      `You are not authorized to start a ${shift} shift trip for bus ${bus.busNumber}.`,
      403
    );
  }

  const routeId =
    effective.activeReplacement?.routeId ||
    bus.assignedRoute?._id ||
    bus.assignedRoute ||
    req.user.assignedRoute?._id ||
    req.user.assignedRoute;

  if (!routeId) {
    throw new AppError('No route is assigned to this bus yet. Contact KEC transport admin.', 400);
  }

  const trip = await Trip.create({
    bus: bus._id,
    route: routeId,
    driver: driverId,
    schedule: scheduleId || null,
    replacement: effective.activeReplacement?._id || null,
    shift,
    status: 'active',
    tripCondition: 'on_time',
    startedAt: new Date(),
    currentStopIndex: 0,
    completedStopIndices: [],
    notes,
  });

  bus.status = 'active';
  await bus.save();

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route')
    .populate('driver', 'name driverId phone')
    .populate('replacement');

  await recordAudit({
    actor: driverId,
    actorRole: 'driver',
    action: 'TRIP_STARTED',
    entityType: 'Trip',
    entityId: trip._id,
    details: {
      busNumber: bus.busNumber,
      shift,
      isReplacement: Boolean(effective.activeReplacement),
    },
    ipAddress: req.ip,
  });

  emitToAuthorizedRooms({
    busId: bus._id,
    routeId,
    event: 'trip:started',
    payload: { trip: populated },
  });

  res.status(201).json({ success: true, trip: populated });
});

export const confirmStopArrival = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.id).populate('route');
  if (!trip) throw new AppError('Trip not found.', 404);

  if (req.user.role === 'driver' && String(trip.driver) !== String(req.user._id)) {
    throw new AppError('You can only update your own assigned trips.', 403);
  }
  if (trip.status !== 'active') {
    throw new AppError('Stop confirmation is only valid for active trips.', 400);
  }

  const stops = trip.route?.stops || [];
  const requestedIndex =
    typeof req.body?.stopIndex === 'number' ? req.body.stopIndex : trip.currentStopIndex;

  if (requestedIndex < 0 || requestedIndex >= stops.length) {
    throw new AppError('Invalid stop index for this route.', 400);
  }

  const completed = new Set(trip.completedStopIndices || []);
  for (let i = 0; i <= requestedIndex; i += 1) {
    completed.add(i);
  }

  trip.completedStopIndices = Array.from(completed).sort((a, b) => a - b);
  trip.currentStopIndex = Math.min(requestedIndex + 1, Math.max(0, stops.length - 1));
  const manualVisits = new Map((trip.stopVisits || []).map((visit) => [visit.stopIndex, visit]));
  for (let i = 0; i <= requestedIndex; i += 1) {
    const stop = [...stops].sort((a, b) => a.order - b.order)[i];
    const existing = manualVisits.get(i);
    manualVisits.set(i, {
      ...(existing?.toObject?.() || existing || {}),
      stopId: stop?._id || null,
      stopName: stop?.name || existing?.stopName || '',
      stopIndex: i,
      status: i < requestedIndex ? 'Passed' : 'Reached',
      scheduledArrivalTime: stop?.morningTime || stop?.eveningTime || '',
      actualArrivalTime: existing?.actualArrivalTime || new Date(),
      actualDepartureTime: i < requestedIndex ? (existing?.actualDepartureTime || new Date()) : null,
      confirmationSource: 'manual',
    });
  }
  trip.stopVisits = Array.from(manualVisits.values()).sort((a, b) => a.stopIndex - b.stopIndex);
  await trip.save();

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route')
    .populate('driver', 'name driverId phone');

  emitToAuthorizedRooms({
    busId: trip.bus,
    routeId: trip.route?._id,
    event: 'trip:updated',
    payload: { trip: populated },
  });

  res.json({ success: true, trip: populated });
});

export const updateTripStatus = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.id);
  if (!trip) throw new AppError('Trip not found.', 404);

  if (req.user.role === 'driver' && String(trip.driver) !== String(req.user._id)) {
    throw new AppError('You can only update your own trips.', 403);
  }

  const { tripCondition, delayMinutes, status, notes } = req.validated;
  if (tripCondition) trip.tripCondition = tripCondition;
  if (typeof delayMinutes === 'number') trip.delayMinutes = delayMinutes;
  if (typeof notes === 'string') trip.notes = notes;
  let closedSessions = [];
  if (status && req.user.role === 'admin') {
    trip.status = status;
    if (status === 'completed' || status === 'cancelled') {
      const closedAt = new Date();
      trip.endedAt = closedAt;
      await Bus.findByIdAndUpdate(trip.bus, { status: 'idle' });
      closedSessions = await closeAllOpenSessionsForTrip(trip._id, 'trip_ended', closedAt);
    }
  }

  await trip.save();

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route')
    .populate('driver', 'name driverId phone');

  const io = getIo();
  if (io && closedSessions.length > 0) {
    closedSessions.forEach((s) => {
      io.to('role:admin').emit('bus:activity', formatBusActivityRow(s));
    });
  }

  emitToAuthorizedRooms({
    busId: trip.bus,
    routeId: trip.route,
    event: 'trip:updated',
    payload: { trip: populated },
  });

  res.json({ success: true, trip: populated });
});

export const handoverTrip = asyncHandler(async (req, res) => {
  const { newDriverId, reason = '' } = req.validated;
  const trip = await Trip.findById(req.params.id).populate('bus', 'busNumber');
  if (!trip) throw new AppError('Trip not found.', 404);
  if (trip.status !== 'active') {
    throw new AppError('Driver handover is only allowed on active trips.', 400);
  }

  if (String(trip.driver) === String(newDriverId)) {
    throw new AppError('New driver is already operating this trip.', 400);
  }

  const newDriver = await User.findOne({
    _id: newDriverId,
    role: 'driver',
    isActive: true,
    deletedAt: null,
  });
  if (!newDriver) {
    throw new AppError('Target driver must be an active, non-deleted driver.', 404);
  }

  const conflictingTrip = await Trip.findOne({
    _id: { $ne: trip._id },
    driver: newDriver._id,
    status: 'active',
  });
  if (conflictingTrip) {
    throw new AppError('Target driver is already operating another active trip.', 409);
  }

  const now = new Date();
  const previousDriverId = trip.driver;

  const closedSession = await closeOpenGpsSession({
    tripId: trip._id,
    driverId: previousDriverId,
    reason: 'handover',
    closedAt: now,
  });

  trip.handovers = trip.handovers || [];
  trip.handovers.push({
    fromDriver: previousDriverId,
    toDriver: newDriver._id,
    handedOverBy: req.user._id,
    handedOverAt: now,
    reason,
  });
  trip.driver = newDriver._id;
  await trip.save();

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route')
    .populate('driver', 'name driverId phone profilePhotoUrl');

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'TRIP_DRIVER_HANDOVER',
    entityType: 'Trip',
    entityId: trip._id,
    details: {
      busNumber: trip.bus?.busNumber,
      fromDriver: String(previousDriverId),
      toDriver: String(newDriver._id),
      reason,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    if (closedSession) {
      io.to('role:admin').emit('bus:activity', formatBusActivityRow(closedSession));
    }
    io.to(`user:${previousDriverId}`)
      .to(`user:${newDriver._id}`)
      .to('role:admin')
      .emit('driver:replacement-updated', {
        busId: String(trip.bus?._id || trip.bus),
        tripId: String(trip._id),
        type: 'handover',
      });
  }

  emitToAuthorizedRooms({
    busId: trip.bus?._id || trip.bus,
    routeId: trip.route?._id || trip.route,
    event: 'trip:updated',
    payload: { trip: populated },
  });

  res.json({ success: true, trip: populated });
});

export const endTrip = asyncHandler(async (req, res) => {
  const trip = await Trip.findById(req.params.id);
  if (!trip) throw new AppError('Trip not found.', 404);

  if (req.user.role === 'driver' && String(trip.driver) !== String(req.user._id)) {
    throw new AppError('You can only end your own trips.', 403);
  }
  if (trip.status !== 'active') {
    throw new AppError('Only active trips can be ended.', 400);
  }

  const endedAt = new Date();
  trip.status = 'completed';
  trip.tripCondition = 'completed';
  trip.endedAt = endedAt;
  await trip.save();

  await Bus.findByIdAndUpdate(trip.bus, { status: 'idle' });

  const closedSessions = await closeAllOpenSessionsForTrip(trip._id, 'trip_ended', endedAt);

  await recordAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'TRIP_ENDED',
    entityType: 'Trip',
    entityId: trip._id,
    ipAddress: req.ip,
  });

  const populated = await Trip.findById(trip._id)
    .populate('bus', 'busNumber registrationNumber capacity status')
    .populate('route')
    .populate('driver', 'name driverId phone');

  const io = getIo();
  if (io && closedSessions.length > 0) {
    closedSessions.forEach((s) => {
      io.to('role:admin').emit('bus:activity', formatBusActivityRow(s));
    });
  }

  emitToAuthorizedRooms({
    busId: trip.bus,
    routeId: trip.route,
    event: 'trip:ended',
    payload: { trip: populated },
  });

  res.json({ success: true, trip: populated });
});
