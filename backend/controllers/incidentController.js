import { Incident } from '../models/Incident.js';
import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { Announcement } from '../models/Announcement.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { notifyAdminsOfIncident, dispatchAnnouncementNotifications } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';
import { emitToAuthorizedRooms } from '../sockets/socketHandler.js';

export const createIncident = asyncHandler(async (req, res) => {
  const { type, severity, title, description, latitude, longitude, tripId } = req.validated;

  const bus = await Bus.findOne({
    $or: [{ _id: req.user.assignedBus?._id || req.user.assignedBus }, { assignedDriver: req.user._id }],
  });

  if (!bus) {
    throw new AppError('No bus is assigned to your driver account.', 400);
  }

  const trip = tripId
    ? await Trip.findOne({ _id: tripId, driver: req.user._id })
    : await Trip.findOne({ driver: req.user._id, status: 'active' });

  const incident = await Incident.create({
    driver: req.user._id,
    bus: bus._id,
    trip: trip?._id || null,
    route: trip?.route || bus.assignedRoute || null,
    type,
    severity: severity || (type === 'accident' || type === 'medical_emergency' ? 'critical' : 'high'),
    title,
    description,
    latitude: latitude ?? trip?.lastLatitude ?? null,
    longitude: longitude ?? trip?.lastLongitude ?? null,
  });

  if (trip && (type === 'breakdown' || type === 'accident')) {
    trip.tripCondition = 'breakdown';
    await trip.save();
  } else if (trip && type === 'traffic_delay') {
    trip.tripCondition = 'delayed';
    await trip.save();
  }

  await notifyAdminsOfIncident(incident, bus.busNumber, req.user.name);

  await recordAudit({
    actor: req.user._id,
    actorRole: 'driver',
    action: 'INCIDENT_REPORTED',
    entityType: 'Incident',
    entityId: incident._id,
    details: { type, busNumber: bus.busNumber },
    ipAddress: req.ip,
  });

  const populated = await Incident.findById(incident._id)
    .populate('driver', 'name driverId phone')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName');

  emitToAuthorizedRooms({
    busId: bus._id,
    routeId: bus.assignedRoute,
    event: 'incident:new',
    payload: { incident: populated },
  });

  res.status(201).json({ success: true, incident: populated });
});

export const listIncidents = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role === 'driver') {
    filter.driver = req.user._id;
  }
  if (req.query.status) filter.status = req.query.status;

  const incidents = await Incident.find(filter)
    .populate('driver', 'name driverId phone')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName')
    .sort({ createdAt: -1 })
    .limit(100);

  res.json({ success: true, incidents });
});

export const updateIncidentStatus = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).populate('bus', 'busNumber');
  if (!incident) throw new AppError('Incident not found.', 404);

  const { status, adminNotes, publishStudentAlert } = req.validated;
  incident.status = status;
  if (typeof adminNotes === 'string') incident.adminNotes = adminNotes;

  if (status === 'acknowledged' && !incident.acknowledgedBy) {
    incident.acknowledgedBy = req.user._id;
  }
  if (status === 'resolved') {
    incident.resolvedBy = req.user._id;
    incident.resolvedAt = new Date();
  }

  await incident.save();

  if (publishStudentAlert) {
    const alert = await Announcement.create({
      title: `Transport Alert: ${incident.bus?.busNumber || 'KEC Bus'} — ${incident.title}`,
      message: `${incident.description}${adminNotes ? ` | Update: ${adminNotes}` : ''}`,
      category: incident.type === 'traffic_delay' ? 'delay_alert' : 'emergency',
      targetRoute: incident.route || null,
      targetRoles: ['student', 'driver'],
      isPublished: true,
      createdBy: req.user._id,
    });
    await dispatchAnnouncementNotifications(alert);
    emitToAuthorizedRooms({
      busId: incident.bus?._id,
      routeId: incident.route,
      event: 'announcement:new',
      payload: { announcement: alert },
    });
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'INCIDENT_UPDATED',
    entityType: 'Incident',
    entityId: incident._id,
    details: { status },
    ipAddress: req.ip,
  });

  const populated = await Incident.findById(incident._id)
    .populate('driver', 'name driverId phone')
    .populate('bus', 'busNumber registrationNumber')
    .populate('route', 'routeCode routeName');

  res.json({ success: true, incident: populated });
});
