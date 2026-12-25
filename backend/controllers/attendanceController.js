import { AttendanceRequest } from '../models/AttendanceRequest.js';
import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { Incident } from '../models/Incident.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';
import { emitToAuthorizedRooms } from '../sockets/socketHandler.js';

function getTodayDateString() {
  return new Date().toISOString().slice(0, 10);
}

export const listAttendanceRequests = asyncHandler(async (req, res) => {
  if (req.user.role === 'student') {
    const { assignedBusId } = await resolveStudentAssignment(req.user);
    if (req.query.busId && (!assignedBusId || String(req.query.busId) !== assignedBusId)) {
      throw new AppError('Access denied. You can only view attendance data for your assigned bus.', 403);
    }
    const busId = assignedBusId;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [requests, todayIssues, todayDelayedTrips] = await Promise.all([
      AttendanceRequest.find({ student: req.user._id })
        .populate('bus', 'busNumber registrationNumber')
        .populate('route', 'routeCode routeName')
        .populate('incident', 'type title status')
        .sort({ createdAt: -1 })
        .limit(50),
      busId
        ? Incident.find({
            bus: busId,
            createdAt: { $gte: todayStart },
          })
            .sort({ createdAt: -1 })
            .limit(5)
        : [],
      busId
        ? Trip.find({
            bus: busId,
            createdAt: { $gte: todayStart },
            $or: [{ tripCondition: { $in: ['delayed', 'breakdown'] } }, { delayMinutes: { $gt: 0 } }],
          })
            .sort({ createdAt: -1 })
            .limit(5)
        : [],
    ]);

    return res.json({
      success: true,
      requests,
      eligibleTriggers: {
        incidents: todayIssues,
        delayedTrips: todayDelayedTrips,
      },
    });
  }

  // Admin view
  const filter = {};
  if (req.query.status && req.query.status !== 'all') {
    filter.status = req.query.status;
  }
  if (req.query.attendanceDate) {
    filter.attendanceDate = req.query.attendanceDate;
  }
  if (req.query.busId) {
    filter.bus = req.query.busId;
  }

  const requests = await AttendanceRequest.find(filter)
    .populate('student', 'name rollNumber department year email')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName')
    .populate('incident', 'type title status')
    .populate('reviewedBy', 'name')
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({ success: true, requests });
});

export const createAttendanceRequest = asyncHandler(async (req, res) => {
  const {
    busId,
    attendanceDate,
    shift,
    collegeCutoffTime,
    actualArrivalTime,
    delayMinutes,
    reasonCategory,
    description,
    tripId,
    incidentId,
  } = req.validated;

  const { assignedBusId, assignedRouteId } = await resolveStudentAssignment(req.user);
  if (!assignedBusId) {
    throw new AppError(
      'No bus has been assigned to you yet. Please contact the KEC Transport Department.',
      400
    );
  }
  if (busId && String(busId) !== assignedBusId) {
    throw new AppError(
      'Access denied. You can only submit attendance requests for your assigned bus.',
      403
    );
  }

  const bus = await Bus.findById(assignedBusId);
  if (!bus) {
    throw new AppError('Assigned bus not found.', 404);
  }

  const dateStr = attendanceDate || getTodayDateString();
  const existing = await AttendanceRequest.findOne({
    student: req.user._id,
    attendanceDate: dateStr,
    shift: shift || 'morning',
    status: { $in: ['pending', 'approved'] },
  });

  if (existing) {
    throw new AppError(
      `You already have a ${existing.status} attendance request for ${dateStr} (${existing.shift}).`,
      409
    );
  }

  // Auto-link latest matching incident or delayed trip from the same day if not explicitly provided
  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

  const [linkedTrip, linkedIncident] = await Promise.all([
    tripId
      ? Trip.findById(tripId)
      : Trip.findOne({
          bus: bus._id,
          createdAt: { $gte: dayStart, $lte: dayEnd },
        }).sort({ createdAt: -1 }),
    incidentId
      ? Incident.findById(incidentId)
      : Incident.findOne({
          bus: bus._id,
          createdAt: { $gte: dayStart, $lte: dayEnd },
        }).sort({ createdAt: -1 }),
  ]);

  const requestDoc = await AttendanceRequest.create({
    student: req.user._id,
    bus: bus._id,
    route: assignedRouteId || bus.assignedRoute || null,
    trip: linkedTrip?._id || null,
    incident: linkedIncident?._id || null,
    attendanceDate: dateStr,
    shift: shift || 'morning',
    collegeCutoffTime: collegeCutoffTime || '08:30 AM',
    actualArrivalTime: actualArrivalTime || '',
    delayMinutes: delayMinutes ?? linkedTrip?.delayMinutes ?? 0,
    reasonCategory,
    description,
    status: 'pending',
  });

  // Notify all admins in DB + real-time Socket.IO
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  if (admins.length > 0) {
    await Notification.insertMany(
      admins.map((a) => ({
        user: a._id,
        title: `Late-Bus Attendance Request: ${req.user.rollNumber || req.user.name}`,
        message: `${req.user.name} (${bus.busNumber}) requested attendance excuse for ${dateStr} (${reasonCategory.replace('_', ' ')}).`,
        category: 'delay_alert',
      }))
    );
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'student',
    action: 'ATTENDANCE_REQUEST_SUBMITTED',
    entityType: 'AttendanceRequest',
    entityId: requestDoc._id,
    details: { busNumber: bus.busNumber, attendanceDate: dateStr, reasonCategory },
    ipAddress: req.ip,
  });

  const populated = await AttendanceRequest.findById(requestDoc._id)
    .populate('student', 'name rollNumber department year email')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName')
    .populate('incident', 'type title status');

  emitToAuthorizedRooms({
    event: 'attendance:new',
    payload: { request: populated },
  });

  res.status(201).json({ success: true, request: populated });
});

export const reviewAttendanceRequest = asyncHandler(async (req, res) => {
  const requestDoc = await AttendanceRequest.findById(req.params.id).populate(
    'bus',
    'busNumber'
  );
  if (!requestDoc) {
    throw new AppError('Attendance request not found.', 404);
  }

  const { status, adminRemarks } = req.validated;
  requestDoc.status = status;
  requestDoc.adminRemarks = adminRemarks || '';
  requestDoc.reviewedBy = req.user._id;
  requestDoc.reviewedAt = new Date();
  await requestDoc.save();

  await Notification.create({
    user: requestDoc.student,
    title: `Attendance Request ${status.toUpperCase()}`,
    message: `Your ${requestDoc.attendanceDate} (${requestDoc.bus?.busNumber || 'KEC Bus'}) late-bus attendance request was ${status}.${
      adminRemarks ? ` Remarks: ${adminRemarks}` : ''
    }`,
    category: status === 'approved' ? 'general' : 'delay_alert',
  });

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: `ATTENDANCE_REQUEST_${status.toUpperCase()}`,
    entityType: 'AttendanceRequest',
    entityId: requestDoc._id,
    details: { studentId: requestDoc.student, status },
    ipAddress: req.ip,
  });

  const populated = await AttendanceRequest.findById(requestDoc._id)
    .populate('student', 'name rollNumber department year email')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName')
    .populate('reviewedBy', 'name');

  emitToAuthorizedRooms({
    userId: requestDoc.student,
    event: 'attendance:updated',
    payload: { request: populated },
  });

  res.json({ success: true, request: populated });
});
