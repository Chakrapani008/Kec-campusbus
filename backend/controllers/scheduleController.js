import { Schedule } from '../models/Schedule.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';

export const listSchedules = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.shift) filter.shift = req.query.shift;
  if (req.query.routeId) filter.route = req.query.routeId;
  if (req.query.activeOnly === 'true') filter.isActive = true;

  if (req.user.role === 'student') {
    const { assignedBusId, assignedRouteId } = await resolveStudentAssignment(req.user);
    if (req.query.busId && (!assignedBusId || String(req.query.busId) !== assignedBusId)) {
      throw new AppError('Access denied. You can only view schedules for your assigned bus.', 403);
    }
    if (req.query.routeId && (!assignedRouteId || String(req.query.routeId) !== assignedRouteId)) {
      throw new AppError('Access denied. You can only view schedules for your assigned route.', 403);
    }
    if (!assignedBusId && !assignedRouteId) {
      return res.json({ success: true, schedules: [] });
    }
    filter.isActive = true;
    if (assignedBusId) {
      filter.bus = assignedBusId;
    } else if (assignedRouteId) {
      filter.route = assignedRouteId;
    }
  }

  const schedules = await Schedule.find(filter)
    .populate('route', 'routeCode routeName origin destination stops')
    .populate('bus', 'busNumber registrationNumber status capacity')
    .populate('driver', 'name driverId phone')
    .sort({ shift: 1, departureTime: 1 });

  res.json({ success: true, schedules });
});

export const createSchedule = asyncHandler(async (req, res) => {
  const { route, bus, driver, shift, departureTime, arrivalTime, daysOfWeek } = req.validated;

  const [routeDoc, busDoc, driverDoc] = await Promise.all([
    Route.findById(route),
    Bus.findById(bus),
    User.findOne({ _id: driver, role: 'driver', isActive: true, deletedAt: null }),
  ]);

  if (!routeDoc) throw new AppError('Route not found.', 400);
  if (!busDoc) throw new AppError('Bus not found.', 400);
  if (!driverDoc) throw new AppError('Driver not found or inactive.', 400);

  const conflict = await Schedule.findOne({
    bus,
    shift,
    departureTime,
    isActive: true,
  });
  if (conflict) {
    throw new AppError('This bus already has an active schedule at the same shift and departure time.', 409);
  }

  const schedule = await Schedule.create({
    route,
    bus,
    driver,
    shift,
    departureTime,
    arrivalTime,
    daysOfWeek,
  });

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'SCHEDULE_CREATED',
    entityType: 'Schedule',
    entityId: schedule._id,
    ipAddress: req.ip,
  });

  const populated = await Schedule.findById(schedule._id)
    .populate('route', 'routeCode routeName origin destination')
    .populate('bus', 'busNumber registrationNumber status')
    .populate('driver', 'name driverId phone');

  res.status(201).json({ success: true, schedule: populated });
});

export const updateSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findById(req.params.id);
  if (!schedule) throw new AppError('Schedule not found.', 404);

  Object.assign(schedule, req.validated);
  await schedule.save();

  const populated = await Schedule.findById(schedule._id)
    .populate('route', 'routeCode routeName origin destination')
    .populate('bus', 'busNumber registrationNumber status')
    .populate('driver', 'name driverId phone');

  res.json({ success: true, schedule: populated });
});

export const deleteSchedule = asyncHandler(async (req, res) => {
  const schedule = await Schedule.findByIdAndDelete(req.params.id);
  if (!schedule) throw new AppError('Schedule not found.', 404);

  res.json({ success: true, message: 'Schedule deleted.' });
});
