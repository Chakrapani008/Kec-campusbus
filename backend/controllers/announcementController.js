import { Announcement } from '../models/Announcement.js';
import { Notification } from '../models/Notification.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { dispatchAnnouncementNotifications } from '../services/notificationService.js';
import { recordAudit } from '../services/auditService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';
import { emitToAuthorizedRooms } from '../sockets/socketHandler.js';

export const listAnnouncements = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.user.role !== 'admin') {
    filter.isPublished = true;
    filter.isArchived = false;
    filter.targetRoles = req.user.role;
    let assignedRouteId = req.user.assignedRoute?._id || req.user.assignedRoute;
    if (req.user.role === 'student') {
      const assignment = await resolveStudentAssignment(req.user);
      assignedRouteId = assignment.assignedRouteId;
    }
    filter.$or = [
      { targetRoute: null },
      ...(assignedRouteId ? [{ targetRoute: assignedRouteId }] : []),
    ];
  } else {
    if (req.query.archived === 'true') filter.isArchived = true;
    else if (req.query.archived === 'false') filter.isArchived = false;
  }

  const announcements = await Announcement.find(filter)
    .populate('targetRoute', 'routeCode routeName')
    .populate('createdBy', 'name')
    .sort({ publishedAt: -1, createdAt: -1 })
    .limit(100);

  res.json({ success: true, announcements });
});

export const createAnnouncement = asyncHandler(async (req, res) => {
  const { title, message, category, targetRoute, targetRoles, isPublished } = req.validated;

  const announcement = await Announcement.create({
    title,
    message,
    category,
    targetRoute: targetRoute || null,
    targetRoles: targetRoles?.length ? targetRoles : ['student', 'driver'],
    isPublished: isPublished !== false,
    publishedAt: isPublished !== false ? new Date() : null,
    createdBy: req.user._id,
  });

  if (announcement.isPublished) {
    await dispatchAnnouncementNotifications(announcement);
    emitToAuthorizedRooms({
      routeId: announcement.targetRoute,
      broadcastAllIfNoRoute: !announcement.targetRoute,
      event: 'announcement:new',
      payload: { announcement },
    });
  }

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'ANNOUNCEMENT_CREATED',
    entityType: 'Announcement',
    entityId: announcement._id,
    details: { category: announcement.category },
    ipAddress: req.ip,
  });

  const populated = await Announcement.findById(announcement._id).populate(
    'targetRoute',
    'routeCode routeName'
  );

  res.status(201).json({ success: true, announcement: populated });
});

export const updateAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findById(req.params.id);
  if (!announcement) throw new AppError('Announcement not found.', 404);

  const wasPublished = announcement.isPublished;
  Object.assign(announcement, req.validated);
  if (!wasPublished && announcement.isPublished && !announcement.publishedAt) {
    announcement.publishedAt = new Date();
  }
  await announcement.save();

  if (!wasPublished && announcement.isPublished) {
    await dispatchAnnouncementNotifications(announcement);
    emitToAuthorizedRooms({
      routeId: announcement.targetRoute,
      broadcastAllIfNoRoute: !announcement.targetRoute,
      event: 'announcement:new',
      payload: { announcement },
    });
  }

  const populated = await Announcement.findById(announcement._id).populate(
    'targetRoute',
    'routeCode routeName'
  );

  res.json({ success: true, announcement: populated });
});

export const listMyNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(60);

  const unreadCount = await Notification.countDocuments({
    user: req.user._id,
    isRead: false,
  });

  res.json({ success: true, notifications, unreadCount });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  if (req.params.id === 'all') {
    await Notification.updateMany(
      { user: req.user._id, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    return res.json({ success: true, message: 'All notifications marked as read.' });
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  if (!notification) throw new AppError('Notification not found.', 404);
  res.json({ success: true, notification });
});
