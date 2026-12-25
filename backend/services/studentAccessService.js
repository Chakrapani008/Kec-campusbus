import { Bus } from '../models/Bus.js';
import { User } from '../models/User.js';

/**
 * Resolve a student's authorized bus and route IDs from MongoDB.
 * Falls back to the assigned bus's route only when the student has an assigned bus
 * without an explicit assignedRoute override.
 */
export async function resolveStudentAssignment(userOrId, { reloadFromDb = false } = {}) {
  let user = userOrId;
  if (!user || reloadFromDb || typeof userOrId === 'string') {
    user = await User.findById(userOrId?._id || userOrId).select(
      '_id role isActive approvalStatus deletedAt assignedBus assignedRoute'
    );
  }

  if (!user) {
    return { assignedBusId: null, assignedRouteId: null };
  }

  const assignedBusId = user.assignedBus?._id
    ? String(user.assignedBus._id)
    : user.assignedBus
      ? String(user.assignedBus)
      : null;

  let assignedRouteId = user.assignedRoute?._id
    ? String(user.assignedRoute._id)
    : user.assignedRoute
      ? String(user.assignedRoute)
      : null;

  if (assignedBusId && !assignedRouteId) {
    const bus = await Bus.findById(assignedBusId).select('assignedRoute');
    if (bus?.assignedRoute) {
      assignedRouteId = String(bus.assignedRoute);
    }
  }

  return { assignedBusId, assignedRouteId };
}
