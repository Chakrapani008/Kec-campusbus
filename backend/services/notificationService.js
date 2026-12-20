import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';

export async function dispatchAnnouncementNotifications(announcement) {
  const query = {
    isActive: true,
    role: { $in: announcement.targetRoles?.length ? announcement.targetRoles : ['student', 'driver'] },
  };

  if (announcement.targetRoute) {
    query.$or = [
      { role: 'student', approvalStatus: 'approved', assignedRoute: announcement.targetRoute },
      { role: 'driver', assignedRoute: announcement.targetRoute },
      { role: 'admin' },
    ];
  } else {
    query.$or = [
      { role: 'student', approvalStatus: 'approved' },
      { role: 'driver' },
      { role: 'admin' },
    ];
  }

  const users = await User.find(query).select('_id');
  if (!users.length) return 0;

  const docs = users.map((u) => ({
    user: u._id,
    announcement: announcement._id,
    title: announcement.title,
    message: announcement.message,
    category: announcement.category,
    isRead: false,
  }));

  await Notification.insertMany(docs);
  return docs.length;
}

export async function notifyAdminsOfIncident(incident, busNumber, driverName) {
  const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
  if (!admins.length) return 0;

  const docs = admins.map((a) => ({
    user: a._id,
    incident: incident._id,
    title: `Incident Alert: ${busNumber} (${incident.type.replace(/_/g, ' ')})`,
    message: `${driverName} reported: ${incident.title} — ${incident.description}`,
    category: 'emergency',
    isRead: false,
  }));

  await Notification.insertMany(docs);
  return docs.length;
}
