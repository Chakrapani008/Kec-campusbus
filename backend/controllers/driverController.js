import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { Trip } from '../models/Trip.js';
import { Schedule } from '../models/Schedule.js';
import { Announcement } from '../models/Announcement.js';
import { DriverReplacement } from '../models/DriverReplacement.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { syncReplacementStatuses } from '../services/driverResolutionService.js';
import { getIo } from '../sockets/socketHandler.js';
import { toIstDateString } from '../utils/timeUtils.js';

export const getDriverDashboard = asyncHandler(async (req, res) => {
  const driverId = req.user._id;
  const todayIST = toIstDateString();
  await syncReplacementStatuses(todayIST);

  const assignedBus = await Bus.findOne({
    $or: [{ assignedDriver: driverId }, { _id: req.user.assignedBus?._id || req.user.assignedBus }],
    isActive: true,
  })
    .populate('assignedRoute')
    .populate('assignedDriver', 'name driverId phone profilePhotoUrl');

  const routeId = assignedBus?.assignedRoute?._id || req.user.assignedRoute?._id || null;

  const [
    activeTrip,
    schedules,
    recentTrips,
    announcements,
    temporaryAssignments,
    coveredShifts,
  ] = await Promise.all([
    Trip.findOne({ driver: driverId, status: 'active' })
      .populate('bus', 'busNumber registrationNumber capacity status')
      .populate('route')
      .populate('replacement'),
    Schedule.find({ driver: driverId, isActive: true })
      .populate('route', 'routeCode routeName origin destination')
      .populate('bus', 'busNumber')
      .sort({ shift: 1, departureTime: 1 }),
    Trip.find({ driver: driverId })
      .populate('bus', 'busNumber')
      .populate('route', 'routeCode routeName')
      .sort({ createdAt: -1 })
      .limit(15),
    Announcement.find({
      isPublished: true,
      isArchived: false,
      targetRoles: 'driver',
      $or: [{ targetRoute: null }, ...(routeId ? [{ targetRoute: routeId }] : [])],
    })
      .sort({ publishedAt: -1 })
      .limit(8),
    DriverReplacement.find({
      replacementDriverId: driverId,
      status: { $in: ['Active', 'Scheduled'] },
      endDate: { $gte: todayIST },
    })
      .populate('busId', 'busNumber registrationNumber capacity status')
      .populate('routeId')
      .populate('originalDriverId', 'name driverId')
      .sort({ startDate: 1, createdAt: -1 }),
    DriverReplacement.find({
      originalDriverId: driverId,
      status: { $in: ['Active', 'Scheduled'] },
      startDate: { $lte: todayIST },
      endDate: { $gte: todayIST },
    })
      .populate('busId', 'busNumber')
      .populate('replacementDriverId', 'name driverId')
      .sort({ startDate: 1 }),
  ]);

  res.json({
    success: true,
    dashboard: {
      driver: req.user,
      assignedBus,
      assignedRoute: assignedBus?.assignedRoute || req.user.assignedRoute || null,
      activeTrip,
      schedules,
      recentTrips,
      announcements,
      temporaryAssignments,
      coveredShifts,
      todayIST,
    },
  });
});

// Admin endpoints for Driver management
export const adminListDrivers = asyncHandler(async (_req, res) => {
  const drivers = await User.find({ role: 'driver', deletedAt: null })
    .populate('assignedBus', 'busNumber registrationNumber status')
    .populate('assignedRoute', 'routeCode routeName origin')
    .sort({ createdAt: -1 });

  res.json({ success: true, drivers });
});

export const adminCreateDriver = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    driverId,
    phone,
    licenseNumber,
    password,
    assignedBus,
    assignedRoute,
    profilePhotoUrl,
  } = req.validated;

  const existing = await User.findOne({
    $or: [{ email: email.toLowerCase() }, { driverId: driverId.toUpperCase() }],
  });
  if (existing) {
    if (existing.deletedAt) {
      throw new AppError(
        'This email or driver ID belongs to a deleted driver and cannot be restored.',
        409
      );
    }
    throw new AppError('A driver with this email or driver ID already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const driver = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'driver',
    approvalStatus: 'approved',
    driverId: driverId.toUpperCase(),
    phone,
    licenseNumber: licenseNumber.toUpperCase(),
    assignedBus: assignedBus || null,
    assignedRoute: assignedRoute || null,
    profilePhotoUrl: profilePhotoUrl || '',
  });

  if (assignedBus) {
    const bus = await Bus.findById(assignedBus);
    if (!bus) throw new AppError('Assigned bus not found.', 400);
    bus.assignedDriver = driver._id;
    bus.requiresDriverAssignment = false;
    if (assignedRoute) bus.assignedRoute = assignedRoute;
    await bus.save();
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'DRIVER_CREATED',
    entityType: 'User',
    entityId: driver._id,
    details: { driverId: driver.driverId },
    ipAddress: req.ip,
  });

  const populated = await User.findById(driver._id)
    .populate('assignedBus', 'busNumber registrationNumber')
    .populate('assignedRoute', 'routeCode routeName');

  res.status(201).json({ success: true, driver: populated });
});

export const adminUpdateDriver = asyncHandler(async (req, res) => {
  const driver = await User.findOne({ _id: req.params.id, role: 'driver', deletedAt: null });
  if (!driver) throw new AppError('Driver not found.', 404);

  const updates = req.validated;

  if (updates.assignedBus !== undefined) {
    if (driver.assignedBus && String(driver.assignedBus) !== String(updates.assignedBus || '')) {
      await Bus.findByIdAndUpdate(driver.assignedBus, {
        assignedDriver: null,
        requiresDriverAssignment: true,
      });
    }
    if (updates.assignedBus) {
      const bus = await Bus.findById(updates.assignedBus);
      if (!bus) throw new AppError('Assigned bus not found.', 400);
      bus.assignedDriver = driver._id;
      bus.requiresDriverAssignment = false;
      if (updates.assignedRoute) {
        bus.assignedRoute = updates.assignedRoute;
      } else if (bus.assignedRoute && !updates.assignedRoute) {
        updates.assignedRoute = bus.assignedRoute;
      }
      await bus.save();
    }
  }

  if (updates.assignedRoute) {
    const route = await Route.findById(updates.assignedRoute);
    if (!route) throw new AppError('Assigned route not found.', 400);
  }

  Object.assign(driver, updates);
  await driver.save();

  const populated = await User.findById(driver._id)
    .populate('assignedBus', 'busNumber registrationNumber')
    .populate('assignedRoute', 'routeCode routeName');

  res.json({ success: true, driver: populated });
});

export const adminToggleDriverActive = asyncHandler(async (req, res) => {
  const driver = await User.findOne({ _id: req.params.id, role: 'driver', deletedAt: null });
  if (!driver) throw new AppError('Driver not found.', 404);

  const activeTrip = await Trip.findOne({ driver: driver._id, status: 'active' });
  if (activeTrip && driver.isActive) {
    throw new AppError('Cannot deactivate driver while they have an active trip.', 409);
  }

  driver.isActive = !driver.isActive;
  if (!driver.isActive) {
    driver.tokenVersion = (driver.tokenVersion || 0) + 1;
    const io = getIo();
    if (io) {
      io.in(`user:${driver._id}`).disconnectSockets(true);
    }
  }
  await driver.save();

  res.json({ success: true, driver });
});

export const adminDeleteDriver = asyncHandler(async (req, res) => {
  const driver = await User.findOne({ _id: req.params.id, role: 'driver', deletedAt: null });
  if (!driver) throw new AppError('Driver not found.', 404);

  // Safeguard: block deletion while driver has an active trip
  const activeTrip = await Trip.findOne({ driver: driver._id, status: 'active' }).populate(
    'bus',
    'busNumber'
  );
  if (activeTrip) {
    throw new AppError(
      `Cannot delete driver while operating an active trip on ${activeTrip.bus?.busNumber || 'a bus'}. Complete the trip or perform an authorized driver handover first.`,
      409
    );
  }

  const now = new Date();
  const affectedBuses = await Bus.find({ assignedDriver: driver._id }).select('_id busNumber');
  const affectedBusIds = affectedBuses.map((b) => b._id);

  // Logical deletion + immediate session revocation
  driver.deletedAt = now;
  driver.isActive = false;
  driver.tokenVersion = (driver.tokenVersion || 0) + 1;
  driver.assignedBus = null;
  driver.assignedRoute = null;
  await driver.save();

  const io = getIo();
  if (io) {
    io.in(`user:${driver._id}`).disconnectSockets(true);
  }

  // Clear driver from assigned buses and flag them as requiring driver assignment
  if (affectedBusIds.length > 0) {
    await Bus.updateMany(
      { _id: { $in: affectedBusIds } },
      { $set: { assignedDriver: null, requiresDriverAssignment: true } }
    );
  }

  // Remove driver from future active schedules while preserving historical trip/GPS/incident records
  await Schedule.updateMany(
    { driver: driver._id },
    { $set: { driver: null, isActive: false } }
  );

  // Cancel future/active replacements where deleted driver was the replacement; flag if original driver
  await Promise.all([
    DriverReplacement.updateMany(
      { replacementDriverId: driver._id, status: { $in: ['Scheduled', 'Active'] } },
      {
        $set: {
          status: 'Cancelled',
          reassignmentRequired: true,
          cancelledBy: req.user._id,
          cancelledAt: now,
        },
      }
    ),
    DriverReplacement.updateMany(
      { originalDriverId: driver._id, status: { $in: ['Scheduled', 'Active'] } },
      { $set: { reassignmentRequired: true } }
    ),
  ]);

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'DRIVER_DELETED',
    entityType: 'User',
    entityId: driver._id,
    details: {
      driverId: driver.driverId,
      name: driver.name,
      affectedBuses: affectedBuses.map((b) => b.busNumber),
    },
    ipAddress: req.ip,
  });

  if (io) {
    io.to('role:admin').emit('driver:deleted', {
      driverId: String(driver._id),
      affectedBusIds: affectedBusIds.map(String),
    });
  }

  res.json({
    success: true,
    message: 'Driver deleted safely. Historical trip, incident, and GPS records remain preserved.',
  });
});

export const adminGetDriverById = asyncHandler(async (req, res) => {
  const driver = await User.findOne({ _id: req.params.id, role: 'driver', deletedAt: null })
    .populate('assignedBus', 'busNumber registrationNumber status capacity')
    .populate('assignedRoute', 'routeCode routeName origin destination');

  if (!driver) throw new AppError('Driver not found.', 404);
  res.json({ success: true, driver });
});

export const adminGetDriverTrips = asyncHandler(async (req, res) => {
  const trips = await Trip.find({ driver: req.params.id })
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName')
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ success: true, trips });
});
