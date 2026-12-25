import { Bus } from '../models/Bus.js';
import { User } from '../models/User.js';
import { Route } from '../models/Route.js';
import { Trip } from '../models/Trip.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';

export const listBuses = asyncHandler(async (req, res) => {
  const filter = { isDemoData: { $ne: true } };
  if (req.query.activeOnly === 'true') {
    filter.isActive = true;
  }

  if (req.user.role === 'student') {
    const { assignedBusId } = await resolveStudentAssignment(req.user);
    if (!assignedBusId) {
      return res.json({ success: true, buses: [] });
    }
    filter._id = assignedBusId;
    filter.isActive = true;
  }

  const buses = await Bus.find(filter)
    .populate('assignedDriver', 'name driverId email phone isActive')
    .populate('assignedRoute', 'routeCode routeName origin destination')
    .sort({ busNumber: 1 });

  res.json({ success: true, buses });
});

export const getBusById = asyncHandler(async (req, res) => {
  if (req.user.role === 'student') {
    const { assignedBusId } = await resolveStudentAssignment(req.user);
    if (!assignedBusId || String(req.params.id) !== assignedBusId) {
      throw new AppError('Access denied. You can only view your assigned bus.', 403);
    }
  }

  const bus = await Bus.findById(req.params.id)
    .populate('assignedDriver', 'name driverId email phone')
    .populate('assignedRoute');

  if (!bus) throw new AppError('Bus not found.', 404);
  res.json({ success: true, bus });
});

export const createBus = asyncHandler(async (req, res) => {
  const { busNumber, registrationNumber, capacity, modelName, assignedDriver, assignedRoute, notes } =
    req.validated;

  if (assignedDriver) {
    const driver = await User.findOne({
      _id: assignedDriver,
      role: 'driver',
      isActive: true,
      deletedAt: null,
    });
    if (!driver) throw new AppError('Assigned driver not found, inactive, or deleted.', 400);
    const conflictBus = await Bus.findOne({ assignedDriver, isActive: true });
    if (conflictBus) {
      throw new AppError(`Driver is already assigned to bus ${conflictBus.busNumber}.`, 409);
    }
  }

  if (assignedRoute) {
    const route = await Route.findById(assignedRoute);
    if (!route) throw new AppError('Assigned route not found.', 400);
  }

  const bus = await Bus.create({
    busNumber: busNumber.toUpperCase(),
    registrationNumber: registrationNumber.toUpperCase(),
    capacity,
    modelName,
    assignedDriver: assignedDriver || null,
    assignedRoute: assignedRoute || null,
    requiresDriverAssignment: !assignedDriver,
    notes,
  });

  if (assignedDriver) {
    await User.findByIdAndUpdate(assignedDriver, {
      assignedBus: bus._id,
      assignedRoute: assignedRoute || null,
    });
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_CREATED',
    entityType: 'Bus',
    entityId: bus._id,
    details: { busNumber: bus.busNumber },
    ipAddress: req.ip,
  });

  const populated = await Bus.findById(bus._id)
    .populate('assignedDriver', 'name driverId email phone')
    .populate('assignedRoute', 'routeCode routeName origin destination');

  res.status(201).json({ success: true, bus: populated });
});

export const updateBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new AppError('Bus not found.', 404);

  const updates = req.validated;

  if (updates.assignedDriver !== undefined) {
    if (updates.assignedDriver) {
      const driver = await User.findOne({
        _id: updates.assignedDriver,
        role: 'driver',
        isActive: true,
        deletedAt: null,
      });
      if (!driver) throw new AppError('Assigned driver not found, inactive, or deleted.', 400);
      const conflict = await Bus.findOne({
        _id: { $ne: bus._id },
        assignedDriver: updates.assignedDriver,
        isActive: true,
      });
      if (conflict) {
        throw new AppError(`Driver is already assigned to bus ${conflict.busNumber}.`, 409);
      }
      bus.requiresDriverAssignment = false;
    } else {
      bus.requiresDriverAssignment = true;
    }
    // Clear old driver's bus reference if changed
    if (bus.assignedDriver && String(bus.assignedDriver) !== String(updates.assignedDriver || '')) {
      await User.findByIdAndUpdate(bus.assignedDriver, { assignedBus: null, assignedRoute: null });
    }
  }

  if (updates.assignedRoute) {
    const route = await Route.findById(updates.assignedRoute);
    if (!route) throw new AppError('Assigned route not found.', 400);
  }

  Object.assign(bus, updates);
  await bus.save();

  if (bus.assignedDriver) {
    await User.findByIdAndUpdate(bus.assignedDriver, {
      assignedBus: bus._id,
      assignedRoute: bus.assignedRoute || null,
    });
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_UPDATED',
    entityType: 'Bus',
    entityId: bus._id,
    details: updates,
    ipAddress: req.ip,
  });

  const populated = await Bus.findById(bus._id)
    .populate('assignedDriver', 'name driverId email phone')
    .populate('assignedRoute', 'routeCode routeName origin destination');

  res.json({ success: true, bus: populated });
});

export const deactivateBus = asyncHandler(async (req, res) => {
  const bus = await Bus.findById(req.params.id);
  if (!bus) throw new AppError('Bus not found.', 404);

  const activeTrip = await Trip.findOne({ bus: bus._id, status: 'active' });
  if (activeTrip) {
    throw new AppError('Cannot deactivate a bus while a trip is currently active.', 409);
  }

  bus.isActive = !bus.isActive;
  bus.status = bus.isActive ? 'idle' : 'offline';
  await bus.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: bus.isActive ? 'BUS_ACTIVATED' : 'BUS_DEACTIVATED',
    entityType: 'Bus',
    entityId: bus._id,
    ipAddress: req.ip,
  });

  res.json({ success: true, bus });
});
