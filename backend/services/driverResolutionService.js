import { Bus } from '../models/Bus.js';
import { Trip } from '../models/Trip.js';
import { Schedule } from '../models/Schedule.js';
import { DriverReplacement } from '../models/DriverReplacement.js';
import { toIstDateString, getCurrentIstShift } from '../utils/timeUtils.js';

export function datesOverlap(startA, endA, startB, endB) {
  return startA <= endB && endA >= startB;
}

export function shiftsOverlap(shiftA, shiftB) {
  if (shiftA === 'full_day' || shiftB === 'full_day') return true;
  return shiftA === shiftB;
}

/**
 * Automatically advance Scheduled -> Active and expired Active/Scheduled -> Completed
 * based on Asia/Kolkata date. Never alters historical trips or Bus.assignedDriver.
 */
export async function syncReplacementStatuses(dateIST = toIstDateString()) {
  await Promise.all([
    DriverReplacement.updateMany(
      {
        status: 'Scheduled',
        startDate: { $lte: dateIST },
        endDate: { $gte: dateIST },
      },
      { $set: { status: 'Active' } }
    ),
    DriverReplacement.updateMany(
      {
        status: { $in: ['Scheduled', 'Active'] },
        endDate: { $lt: dateIST },
      },
      { $set: { status: 'Completed' } }
    ),
  ]);
}

export function sanitizeDriverPublic(driverDoc) {
  if (!driverDoc || driverDoc.deletedAt || driverDoc.isActive === false) {
    return null;
  }
  return {
    _id: driverDoc._id,
    name: driverDoc.name,
    driverId: driverDoc.driverId,
    phone: driverDoc.phone || '',
    profilePhotoUrl: driverDoc.profilePhotoUrl || '',
  };
}

/**
 * Centralized driver selection for a bus, shift, and IST date.
 * Priority:
 *  1. Driver currently operating an active trip on the bus
 *  2. Valid temporary replacement driver for the date & shift
 *  3. Regular scheduled or bus-assigned driver (if active and not deleted)
 */
export async function resolveEffectiveDriverForBus({
  bus,
  shift = getCurrentIstShift(),
  dateIST = toIstDateString(),
  activeTrip = null,
} = {}) {
  if (!bus) {
    return {
      driver: null,
      assignmentStatus: 'Unassigned',
      activeReplacement: null,
      regularDriver: null,
    };
  }

  const busDoc =
    typeof bus === 'object' && bus._id
      ? bus
      : await Bus.findById(bus).populate('assignedDriver', 'name driverId phone profilePhotoUrl isActive deletedAt');

  if (!busDoc) {
    return {
      driver: null,
      assignmentStatus: 'Unassigned',
      activeReplacement: null,
      regularDriver: null,
    };
  }

  await syncReplacementStatuses(dateIST);

  const regularCandidate =
    busDoc.assignedDriver && typeof busDoc.assignedDriver === 'object' && busDoc.assignedDriver.name
      ? busDoc.assignedDriver
      : null;

  const tripDoc =
    activeTrip ||
    (await Trip.findOne({ bus: busDoc._id, status: 'active' })
      .populate('driver', 'name driverId phone profilePhotoUrl isActive deletedAt')
      .populate('replacement'));

  const targetShift = tripDoc?.shift || shift || getCurrentIstShift();

  const activeReplacement = await DriverReplacement.findOne({
    busId: busDoc._id,
    status: { $in: ['Active', 'Scheduled'] },
    startDate: { $lte: dateIST },
    endDate: { $gte: dateIST },
    shift: { $in: [targetShift, 'full_day'] },
  })
    .populate('replacementDriverId', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .populate('originalDriverId', 'name driverId phone profilePhotoUrl isActive deletedAt')
    .sort({ createdAt: -1 });

  // Priority 1: Driver currently operating an active trip
  if (tripDoc?.driver && !tripDoc.driver.deletedAt && tripDoc.driver.isActive !== false) {
    const isTemporary =
      Boolean(tripDoc.replacement) ||
      Boolean(
        activeReplacement?.replacementDriverId &&
          String(activeReplacement.replacementDriverId._id) === String(tripDoc.driver._id)
      ) ||
      Boolean(
        regularCandidate && String(regularCandidate._id) !== String(tripDoc.driver._id)
      );

    return {
      driver: sanitizeDriverPublic(tripDoc.driver),
      assignmentStatus: isTemporary ? 'Temporary' : 'Regular',
      activeReplacement: isTemporary ? activeReplacement || null : null,
      regularDriver: sanitizeDriverPublic(regularCandidate),
    };
  }

  // Priority 2: Valid temporary replacement driver for date & shift
  if (
    activeReplacement?.replacementDriverId &&
    !activeReplacement.replacementDriverId.deletedAt &&
    activeReplacement.replacementDriverId.isActive !== false
  ) {
    return {
      driver: sanitizeDriverPublic(activeReplacement.replacementDriverId),
      assignmentStatus: 'Temporary',
      activeReplacement,
      regularDriver: sanitizeDriverPublic(regularCandidate || activeReplacement.originalDriverId),
    };
  }

  // Priority 3: Regular scheduled or assigned driver
  const scheduleMatch = await Schedule.findOne({
    bus: busDoc._id,
    shift: targetShift,
    isActive: true,
    driver: { $ne: null },
  }).populate('driver', 'name driverId phone profilePhotoUrl isActive deletedAt');

  const scheduledDriver = sanitizeDriverPublic(scheduleMatch?.driver);
  if (scheduledDriver) {
    return {
      driver: scheduledDriver,
      assignmentStatus: 'Regular',
      activeReplacement: null,
      regularDriver: scheduledDriver,
    };
  }

  const assignedDriver = sanitizeDriverPublic(regularCandidate);
  if (assignedDriver) {
    return {
      driver: assignedDriver,
      assignmentStatus: 'Regular',
      activeReplacement: null,
      regularDriver: assignedDriver,
    };
  }

  return {
    driver: null,
    assignmentStatus: 'Unassigned',
    activeReplacement: null,
    regularDriver: null,
  };
}
