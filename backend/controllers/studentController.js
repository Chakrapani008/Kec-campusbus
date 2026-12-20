import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { Schedule } from '../models/Schedule.js';
import { Announcement } from '../models/Announcement.js';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { buildLiveFleetSnapshot } from '../services/fleetService.js';
import { resolveEffectiveDriverForBus } from '../services/driverResolutionService.js';
import { recordAudit } from '../services/auditService.js';

function formatStudentDriverDetails(snapshot) {
  if (!snapshot || !snapshot.driver) {
    return null;
  }

  let tripStatusLabel = 'Scheduled / Idle';
  if (snapshot.activeTrip) {
    if (snapshot.activeTrip.tripCondition === 'delayed') {
      tripStatusLabel = 'Delayed';
    } else if (snapshot.activeTrip.tripCondition === 'breakdown') {
      tripStatusLabel = 'Breakdown';
    } else {
      tripStatusLabel = 'On Route';
    }
  } else if (snapshot.bus?.status === 'maintenance') {
    tripStatusLabel = 'Maintenance';
  }

  return {
    driverId: snapshot.driver._id,
    name: snapshot.driver.name,
    phone: snapshot.driver.phone || '',
    profilePhotoUrl: snapshot.driver.profilePhotoUrl || '',
    busId: snapshot.bus._id,
    busNumber: snapshot.bus.busNumber,
    routeId: snapshot.route?._id || null,
    routeName: snapshot.route?.routeName || 'Unassigned',
    tripStatus: tripStatusLabel,
    assignmentStatus:
      snapshot.driverAssignmentStatus === 'Temporary' ? 'Temporary' : 'Regular',
  };
}

export const getStudentDashboard = asyncHandler(async (req, res) => {
  const student = req.user;
  const assignedBusId = student.assignedBus?._id || student.assignedBus || null;
  const assignedRouteId = student.assignedRoute?._id || student.assignedRoute || null;

  const [fleetSnapshot, schedules, announcements, unreadCount] = await Promise.all([
    assignedBusId
      ? buildLiveFleetSnapshot({ busId: assignedBusId })
      : assignedRouteId
        ? buildLiveFleetSnapshot({ routeId: assignedRouteId })
        : Promise.resolve([]),
    Schedule.find({
      isActive: true,
      ...(assignedRouteId ? { route: assignedRouteId } : {}),
    })
      .populate('route', 'routeCode routeName origin destination')
      .populate('bus', 'busNumber status')
      .populate('driver', 'name driverId phone')
      .sort({ shift: 1, departureTime: 1 })
      .limit(10),
    Announcement.find({
      isPublished: true,
      isArchived: false,
      targetRoles: 'student',
      $or: [
        { targetRoute: null },
        ...(assignedRouteId ? [{ targetRoute: assignedRouteId }] : []),
      ],
    })
      .populate('targetRoute', 'routeCode routeName')
      .sort({ publishedAt: -1 })
      .limit(8),
    Notification.countDocuments({ user: student._id, isRead: false }),
  ]);

  const assignedSnapshot = fleetSnapshot[0] || null;
  const driverDetails = assignedBusId ? formatStudentDriverDetails(assignedSnapshot) : null;

  res.json({
    success: true,
    dashboard: {
      student,
      assignedTracking: assignedSnapshot,
      driverDetails,
      schedules,
      announcements,
      unreadNotifications: unreadCount,
    },
  });
});

export const getStudentDriverDetails = asyncHandler(async (req, res) => {
  const student = req.user;
  const assignedBusId = student.assignedBus?._id || student.assignedBus || null;
  const requestedBusId = req.query.busId ? String(req.query.busId) : null;

  if (!assignedBusId) {
    if (requestedBusId) {
      throw new AppError('Access denied. You do not have an assigned bus.', 403);
    }
    return res.json({ success: true, driverDetails: null });
  }

  if (requestedBusId && requestedBusId !== String(assignedBusId)) {
    throw new AppError(
      'Access denied. You can only view driver details for your assigned bus.',
      403
    );
  }

  const bus = await Bus.findById(assignedBusId)
    .populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .populate('assignedRoute', 'routeCode routeName');

  if (!bus || !bus.isActive) {
    return res.json({ success: true, driverDetails: null });
  }

  const [effective, snapshot] = await Promise.all([
    resolveEffectiveDriverForBus({ bus }),
    buildLiveFleetSnapshot({ busId: bus._id }),
  ]);

  if (!effective.driver) {
    return res.json({ success: true, driverDetails: null });
  }

  const driverDetails = formatStudentDriverDetails(snapshot[0]);
  res.json({ success: true, driverDetails });
});

// Admin endpoints for managing students
export const adminListStudents = asyncHandler(async (req, res) => {
  const filter = { role: 'student' };
  if (req.query.approvalStatus) {
    filter.approvalStatus = req.query.approvalStatus;
  }
  if (req.query.search) {
    const rx = new RegExp(req.query.search.trim(), 'i');
    filter.$or = [{ name: rx }, { rollNumber: rx }, { email: rx }, { department: rx }];
  }

  const students = await User.find(filter)
    .populate('assignedBus', 'busNumber registrationNumber')
    .populate('assignedRoute', 'routeCode routeName origin')
    .sort({ createdAt: -1 });

  res.json({ success: true, students });
});

export const adminApproveStudent = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw new AppError('Student not found.', 404);

  const { approvalStatus } = req.validated;
  student.approvalStatus = approvalStatus;
  await student.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: `STUDENT_${approvalStatus.toUpperCase()}`,
    entityType: 'User',
    entityId: student._id,
    details: { rollNumber: student.rollNumber },
    ipAddress: req.ip,
  });

  res.json({ success: true, student });
});

export const adminAssignStudentTransport = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw new AppError('Student not found.', 404);

  const { assignedBus, assignedRoute } = req.validated;

  if (assignedBus) {
    const bus = await Bus.findById(assignedBus);
    if (!bus) throw new AppError('Assigned bus not found.', 400);
    student.assignedBus = bus._id;
    if (!assignedRoute && bus.assignedRoute) {
      student.assignedRoute = bus.assignedRoute;
    }
  } else if (assignedBus === null) {
    student.assignedBus = null;
  }

  if (assignedRoute) {
    const route = await Route.findById(assignedRoute);
    if (!route) throw new AppError('Assigned route not found.', 400);
    student.assignedRoute = route._id;
  } else if (assignedRoute === null) {
    student.assignedRoute = null;
  }

  await student.save();

  const updated = await User.findById(student._id)
    .populate('assignedBus', 'busNumber registrationNumber')
    .populate('assignedRoute', 'routeCode routeName origin');

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'STUDENT_TRANSPORT_ASSIGNED',
    entityType: 'User',
    entityId: student._id,
    details: { assignedBus: student.assignedBus, assignedRoute: student.assignedRoute },
    ipAddress: req.ip,
  });

  res.json({ success: true, student: updated });
});

export const adminToggleStudentActive = asyncHandler(async (req, res) => {
  const student = await User.findOne({ _id: req.params.id, role: 'student' });
  if (!student) throw new AppError('Student not found.', 404);

  student.isActive = !student.isActive;
  await student.save();

  res.json({ success: true, student });
});
