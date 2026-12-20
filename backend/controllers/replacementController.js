import { DriverReplacement } from '../models/DriverReplacement.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { User } from '../models/User.js';
import { Trip } from '../models/Trip.js';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import {
  datesOverlap,
  shiftsOverlap,
  syncReplacementStatuses,
  resolveEffectiveDriverForBus,
} from '../services/driverResolutionService.js';
import { emitToAuthorizedRooms, getIo } from '../sockets/socketHandler.js';
import { toIstDateString } from '../utils/timeUtils.js';

async function notifyReplacementStakeholders({
  bus,
  routeId,
  replacementDriver,
  originalDriverId,
  startDate,
  endDate,
  shift,
  type = 'assigned',
  todayIST,
}) {
  const students = await User.find({
    role: 'student',
    approvalStatus: 'approved',
    isActive: true,
    deletedAt: null,
    assignedBus: bus._id,
  }).select('_id');

  const isTodayOnly = startDate <= todayIST && endDate >= todayIST && startDate === endDate;
  const datePhrase = isTodayOnly ? 'today' : `from ${startDate} to ${endDate}`;

  const studentTitle =
    type === 'cancelled'
      ? `Driver Update: ${bus.busNumber}`
      : `Driver Update: ${bus.busNumber}`;

  const studentMessage =
    type === 'cancelled'
      ? `Driver Update: Temporary driver assignment for your bus ${bus.busNumber} (${shift.replace('_', ' ')}) has been cancelled. Please check your dashboard for updated driver contact details.`
      : `Driver Update: Your bus ${bus.busNumber} will be operated by ${replacementDriver.name} ${datePhrase}. Please check your dashboard for updated driver contact details.`;

  const notifications = students.map((s) => ({
    user: s._id,
    title: studentTitle,
    message: studentMessage,
    category: 'route_change',
    isRead: false,
  }));

  if (replacementDriver?._id) {
    notifications.push({
      user: replacementDriver._id,
      title:
        type === 'cancelled'
          ? `Temporary Assignment Cancelled: ${bus.busNumber}`
          : `Temporary Bus Assignment: ${bus.busNumber}`,
      message:
        type === 'cancelled'
          ? `Your temporary assignment for bus ${bus.busNumber} (${startDate} to ${endDate}, ${shift.replace('_', ' ')}) was cancelled.`
          : `You have been assigned as temporary driver for bus ${bus.busNumber} from ${startDate} to ${endDate} (${shift.replace('_', ' ')} shift).`,
      category: 'route_change',
      isRead: false,
    });
  }

  if (originalDriverId && String(originalDriverId) !== String(replacementDriver?._id || '')) {
    notifications.push({
      user: originalDriverId,
      title:
        type === 'cancelled'
          ? `Replacement Cancelled: ${bus.busNumber}`
          : `Shift Covered: ${bus.busNumber}`,
      message:
        type === 'cancelled'
          ? `Temporary replacement on bus ${bus.busNumber} (${startDate} to ${endDate}) was cancelled. Your regular assignment applies.`
          : `${replacementDriver?.name || 'A temporary driver'} is covering bus ${bus.busNumber} (${startDate} to ${endDate}, ${shift.replace('_', ' ')} shift).`,
      category: 'route_change',
      isRead: false,
    });
  }

  if (notifications.length > 0) {
    await Notification.insertMany(notifications);
  }

  const io = getIo();
  if (io) {
    const payload = {
      busId: String(bus._id),
      busNumber: bus.busNumber,
      routeId: routeId ? String(routeId) : null,
      type,
      startDate,
      endDate,
      shift,
    };

    emitToAuthorizedRooms({
      busId: bus._id,
      routeId,
      userId: replacementDriver?._id || null,
      event: 'driver:replacement-updated',
      payload,
    });

    if (originalDriverId) {
      io.to(`user:${originalDriverId}`).emit('driver:replacement-updated', payload);
    }
  }
}

async function validateReplacementConflicts({
  excludeId = null,
  busId,
  replacementDriverId,
  startDate,
  endDate,
  shift,
  todayIST,
}) {
  if (startDate > endDate) {
    throw new AppError('Start date cannot be after end date.', 400);
  }
  if (endDate < todayIST) {
    throw new AppError('Replacement end date cannot be in the past.', 400);
  }

  const baseFilter = {
    status: { $in: ['Scheduled', 'Active'] },
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  };

  const [busReplacements, driverReplacements, activeTripOnOtherBus] = await Promise.all([
    DriverReplacement.find({ ...baseFilter, busId }).populate('replacementDriverId', 'name'),
    DriverReplacement.find({ ...baseFilter, replacementDriverId }).populate('busId', 'busNumber'),
    startDate <= todayIST && endDate >= todayIST
      ? Trip.findOne({
          driver: replacementDriverId,
          status: 'active',
          bus: { $ne: busId },
        }).populate('bus', 'busNumber')
      : Promise.resolve(null),
  ]);

  const busConflict = busReplacements.find(
    (r) => datesOverlap(startDate, endDate, r.startDate, r.endDate) && shiftsOverlap(shift, r.shift)
  );
  if (busConflict) {
    throw new AppError(
      `This bus already has a replacement driver (${busConflict.replacementDriverId?.name || 'assigned'}) for an overlapping date and shift.`,
      409
    );
  }

  const driverConflict = driverReplacements.find(
    (r) => datesOverlap(startDate, endDate, r.startDate, r.endDate) && shiftsOverlap(shift, r.shift)
  );
  if (driverConflict) {
    throw new AppError(
      `Selected replacement driver is already assigned to bus ${driverConflict.busId?.busNumber || 'another bus'} for an overlapping date and shift.`,
      409
    );
  }

  if (activeTripOnOtherBus) {
    throw new AppError(
      `Selected replacement driver currently has an active trip on bus ${activeTripOnOtherBus.bus?.busNumber || 'another bus'}.`,
      409
    );
  }
}

export const listReplacements = asyncHandler(async (req, res) => {
  const todayIST = toIstDateString();
  await syncReplacementStatuses(todayIST);

  const filter = {};
  if (req.query.status && req.query.status !== 'all') {
    filter.status = req.query.status;
  }
  if (req.query.busId) {
    filter.busId = req.query.busId;
  }
  if (req.query.date) {
    const d = String(req.query.date).trim();
    filter.startDate = { $lte: d };
    filter.endDate = { $gte: d };
  }

  const replacements = await DriverReplacement.find(filter)
    .populate('busId', 'busNumber registrationNumber status')
    .populate('routeId', 'routeCode routeName')
    .populate('originalDriverId', 'name driverId phone isActive deletedAt')
    .populate('replacementDriverId', 'name driverId phone isActive deletedAt')
    .populate('assignedBy', 'name email')
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({ success: true, replacements, todayIST });
});

export const createReplacement = asyncHandler(async (req, res) => {
  const { busId, routeId, replacementDriverId, startDate, endDate, shift, reason, reasonNotes } =
    req.validated;

  const todayIST = toIstDateString();
  await syncReplacementStatuses(todayIST);

  const [bus, replacementDriver] = await Promise.all([
    Bus.findOne({ _id: busId, isActive: true }).populate('assignedRoute', 'routeCode routeName'),
    User.findOne({
      _id: replacementDriverId,
      role: 'driver',
      isActive: true,
      deletedAt: null,
    }),
  ]);

  if (!bus) {
    throw new AppError('Active bus not found.', 404);
  }
  if (!replacementDriver) {
    throw new AppError('Replacement driver must be an active, non-deleted driver.', 400);
  }

  const resolvedRouteId = routeId || bus.assignedRoute?._id || null;
  if (!resolvedRouteId) {
    throw new AppError('Route is required for driver replacement.', 400);
  }
  const route = await Route.findById(resolvedRouteId);
  if (!route) {
    throw new AppError('Selected route not found.', 404);
  }

  const originalDriverId = bus.assignedDriver || null;
  if (originalDriverId && String(originalDriverId) === String(replacementDriver._id)) {
    throw new AppError('Replacement driver cannot be the same as the regular assigned driver.', 400);
  }

  await validateReplacementConflicts({
    busId: bus._id,
    replacementDriverId: replacementDriver._id,
    startDate,
    endDate,
    shift,
    todayIST,
  });

  const status = startDate <= todayIST && endDate >= todayIST ? 'Active' : 'Scheduled';

  const replacement = await DriverReplacement.create({
    busId: bus._id,
    routeId: route._id,
    originalDriverId,
    replacementDriverId: replacementDriver._id,
    startDate,
    endDate,
    shift,
    reason,
    reasonNotes: reasonNotes || '',
    status,
    assignedBy: req.user._id,
  });

  await notifyReplacementStakeholders({
    bus,
    routeId: route._id,
    replacementDriver,
    originalDriverId,
    startDate,
    endDate,
    shift,
    type: 'assigned',
    todayIST,
  });

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'DRIVER_REPLACEMENT_CREATED',
    entityType: 'DriverReplacement',
    entityId: replacement._id,
    details: {
      busNumber: bus.busNumber,
      replacementDriverId: replacementDriver.driverId,
      startDate,
      endDate,
      shift,
    },
    ipAddress: req.ip,
  });

  const populated = await DriverReplacement.findById(replacement._id)
    .populate('busId', 'busNumber registrationNumber status')
    .populate('routeId', 'routeCode routeName')
    .populate('originalDriverId', 'name driverId phone')
    .populate('replacementDriverId', 'name driverId phone');

  res.status(201).json({ success: true, replacement: populated });
});

export const updateReplacement = asyncHandler(async (req, res) => {
  const todayIST = toIstDateString();
  await syncReplacementStatuses(todayIST);

  const replacement = await DriverReplacement.findById(req.params.id);
  if (!replacement) {
    throw new AppError('Driver replacement record not found.', 404);
  }
  if (replacement.status === 'Completed' || replacement.status === 'Cancelled') {
    throw new AppError(`Cannot modify a ${replacement.status.toLowerCase()} replacement.`, 400);
  }

  const updates = req.validated;
  const nextBusId = updates.busId || replacement.busId;
  const nextDriverId = updates.replacementDriverId || replacement.replacementDriverId;
  const nextStartDate = updates.startDate || replacement.startDate;
  const nextEndDate = updates.endDate || replacement.endDate;
  const nextShift = updates.shift || replacement.shift;

  const [bus, replacementDriver] = await Promise.all([
    Bus.findOne({ _id: nextBusId, isActive: true }),
    User.findOne({
      _id: nextDriverId,
      role: 'driver',
      isActive: true,
      deletedAt: null,
    }),
  ]);

  if (!bus) throw new AppError('Active bus not found.', 404);
  if (!replacementDriver) {
    throw new AppError('Replacement driver must be an active, non-deleted driver.', 400);
  }

  const nextOriginalDriverId = updates.busId ? bus.assignedDriver || null : replacement.originalDriverId;
  if (nextOriginalDriverId && String(nextOriginalDriverId) === String(replacementDriver._id)) {
    throw new AppError('Replacement driver cannot be the same as the regular assigned driver.', 400);
  }

  await validateReplacementConflicts({
    excludeId: replacement._id,
    busId: bus._id,
    replacementDriverId: replacementDriver._id,
    startDate: nextStartDate,
    endDate: nextEndDate,
    shift: nextShift,
    todayIST,
  });

  replacement.busId = bus._id;
  if (updates.routeId) {
    const route = await Route.findById(updates.routeId);
    if (!route) throw new AppError('Route not found.', 404);
    replacement.routeId = route._id;
  } else if (updates.busId && bus.assignedRoute) {
    replacement.routeId = bus.assignedRoute;
  }
  replacement.originalDriverId = nextOriginalDriverId;
  replacement.replacementDriverId = replacementDriver._id;
  replacement.startDate = nextStartDate;
  replacement.endDate = nextEndDate;
  replacement.shift = nextShift;
  if (updates.reason) replacement.reason = updates.reason;
  if (updates.reasonNotes !== undefined) replacement.reasonNotes = updates.reasonNotes;
  replacement.reassignmentRequired = false;
  replacement.status =
    nextStartDate <= todayIST && nextEndDate >= todayIST ? 'Active' : 'Scheduled';
  await replacement.save();

  await notifyReplacementStakeholders({
    bus,
    routeId: replacement.routeId,
    replacementDriver,
    originalDriverId: replacement.originalDriverId,
    startDate: replacement.startDate,
    endDate: replacement.endDate,
    shift: replacement.shift,
    type: 'updated',
    todayIST,
  });

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'DRIVER_REPLACEMENT_UPDATED',
    entityType: 'DriverReplacement',
    entityId: replacement._id,
    details: {
      busNumber: bus.busNumber,
      startDate: replacement.startDate,
      endDate: replacement.endDate,
      shift: replacement.shift,
    },
    ipAddress: req.ip,
  });

  const populated = await DriverReplacement.findById(replacement._id)
    .populate('busId', 'busNumber registrationNumber status')
    .populate('routeId', 'routeCode routeName')
    .populate('originalDriverId', 'name driverId phone')
    .populate('replacementDriverId', 'name driverId phone');

  res.json({ success: true, replacement: populated });
});

export const cancelReplacement = asyncHandler(async (req, res) => {
  const todayIST = toIstDateString();
  await syncReplacementStatuses(todayIST);

  const replacement = await DriverReplacement.findById(req.params.id)
    .populate('busId', 'busNumber')
    .populate('replacementDriverId', 'name driverId');

  if (!replacement) {
    throw new AppError('Driver replacement record not found.', 404);
  }
  if (replacement.status === 'Cancelled' || replacement.status === 'Completed') {
    throw new AppError(`Replacement is already ${replacement.status.toLowerCase()}.`, 400);
  }

  replacement.status = 'Cancelled';
  replacement.cancelledBy = req.user._id;
  replacement.cancelledAt = new Date();
  await replacement.save();

  if (replacement.busId) {
    await notifyReplacementStakeholders({
      bus: replacement.busId,
      routeId: replacement.routeId,
      replacementDriver: replacement.replacementDriverId,
      originalDriverId: replacement.originalDriverId,
      startDate: replacement.startDate,
      endDate: replacement.endDate,
      shift: replacement.shift,
      type: 'cancelled',
      todayIST,
    });
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'DRIVER_REPLACEMENT_CANCELLED',
    entityType: 'DriverReplacement',
    entityId: replacement._id,
    details: { busNumber: replacement.busId?.busNumber || '' },
    ipAddress: req.ip,
  });

  const populated = await DriverReplacement.findById(replacement._id)
    .populate('busId', 'busNumber registrationNumber status')
    .populate('routeId', 'routeCode routeName')
    .populate('originalDriverId', 'name driverId phone')
    .populate('replacementDriverId', 'name driverId phone');

  res.json({ success: true, replacement: populated });
});

export const getEffectiveDriverForBus = asyncHandler(async (req, res) => {
  const shift = req.query.shift || undefined;
  const dateIST = req.query.date || toIstDateString();
  const effective = await resolveEffectiveDriverForBus({
    bus: req.params.busId,
    shift,
    dateIST,
  });
  res.json({ success: true, effective });
});
