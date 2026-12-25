import { Bus } from '../models/Bus.js';
import { User } from '../models/User.js';
import { Route } from '../models/Route.js';
import { Trip } from '../models/Trip.js';
import { Incident } from '../models/Incident.js';
import { AttendanceRequest } from '../models/AttendanceRequest.js';
import { AuditLog } from '../models/AuditLog.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { buildLiveFleetSnapshot } from '../services/fleetService.js';
import { listRecentBusActivity } from '../services/gpsSessionService.js';

export const getAdminOverview = asyncHandler(async (_req, res) => {
  const [
    buses,
    totalDrivers,
    totalStudents,
    pendingStudents,
    totalRoutes,
    activeTrips,
    delayedTrips,
    unresolvedIncidents,
    pendingAttendanceRequests,
    recentActivity,
    recentBusActivity,
    fleetSnapshot,
  ] = await Promise.all([
    Bus.find({ isActive: true, isDemoData: { $ne: true } }).select('status'),
    User.countDocuments({ role: 'driver', isActive: true, deletedAt: null }),
    User.countDocuments({ role: 'student', isActive: true, deletedAt: null, approvalStatus: 'approved' }),
    User.countDocuments({ role: 'student', deletedAt: null, approvalStatus: 'pending' }),
    Route.countDocuments({ isActive: true, isDemoData: { $ne: true } }),
    Trip.countDocuments({ status: 'active', isSimulated: { $ne: true } }),
    Trip.countDocuments({ status: 'active', tripCondition: 'delayed', isSimulated: { $ne: true } }),
    Incident.countDocuments({ status: { $in: ['open', 'acknowledged', 'in_progress'] } }),
    AttendanceRequest.countDocuments({ status: 'pending' }),
    AuditLog.find().populate('actor', 'name role').sort({ createdAt: -1 }).limit(12),
    listRecentBusActivity(50),
    buildLiveFleetSnapshot(),
  ]);

  const activeBuses = fleetSnapshot.filter((f) => f.trackingStatus === 'live').length;
  const offlineBuses = fleetSnapshot.filter(
    (f) => f.trackingStatus === 'offline_stale' || f.bus.status === 'offline'
  ).length;
  const idleBuses = Math.max(0, buses.length - activeBuses - offlineBuses);

  res.json({
    success: true,
    overview: {
      totalBuses: buses.length,
      activeBuses,
      idleBuses,
      offlineBuses,
      totalDrivers,
      totalStudents,
      pendingStudents,
      totalRoutes,
      activeTrips,
      delayedBuses: delayedTrips,
      unresolvedIncidents,
      pendingAttendanceRequests,
      recentActivity,
      recentBusActivity,
    },
  });
});

export const getRecentBusActivity = asyncHandler(async (req, res) => {
  const parsedLimit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const sessions = await listRecentBusActivity(parsedLimit);
  res.json({ success: true, sessions });
});

export const getReports = asyncHandler(async (req, res) => {
  const { startDate, endDate, type = 'summary' } = req.query;
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.createdAt.$lte = end;
    }
  }

  const [trips, incidents, buses] = await Promise.all([
    Trip.find({ ...dateFilter, isSimulated: { $ne: true } })
      .populate('bus', 'busNumber registrationNumber capacity')
      .populate('route', 'routeCode routeName')
      .populate('driver', 'name driverId')
      .sort({ createdAt: -1 })
      .limit(500),
    Incident.find(dateFilter)
      .populate('bus', 'busNumber')
      .populate('driver', 'name driverId')
      .populate('route', 'routeCode routeName')
      .sort({ createdAt: -1 })
      .limit(500),
    Bus.find({ isActive: true, isDemoData: { $ne: true } }).select('busNumber capacity status'),
  ]);

  const busUtilizationMap = new Map();
  buses.forEach((b) => {
    busUtilizationMap.set(b.busNumber, {
      busNumber: b.busNumber,
      totalTrips: 0,
      completedTrips: 0,
      delayedTrips: 0,
    });
  });

  trips.forEach((t) => {
    const key = t.bus?.busNumber || 'Unknown';
    if (!busUtilizationMap.has(key)) {
      busUtilizationMap.set(key, {
        busNumber: key,
        totalTrips: 0,
        completedTrips: 0,
        delayedTrips: 0,
      });
    }
    const entry = busUtilizationMap.get(key);
    entry.totalTrips += 1;
    if (t.status === 'completed') entry.completedTrips += 1;
    if (t.tripCondition === 'delayed' || t.delayMinutes > 0) entry.delayedTrips += 1;
  });

  const delayedTrips = trips.filter((t) => t.tripCondition === 'delayed' || t.delayMinutes > 0);

  if (req.query.format === 'csv') {
    let csv = '';
    if (type === 'incidents') {
      csv = 'Date,Bus,Driver,Route,Type,Severity,Status,Title\n';
      csv += incidents
        .map((i) =>
          [
            new Date(i.createdAt).toISOString(),
            i.bus?.busNumber || '',
            i.driver?.name || '',
            i.route?.routeCode || '',
            i.type,
            i.severity,
            i.status,
            `"${(i.title || '').replace(/"/g, '""')}"`,
          ].join(',')
        )
        .join('\n');
    } else {
      csv = 'Date,Bus,Route,Driver,Shift,Status,Condition,DelayMinutes\n';
      csv += trips
        .map((t) =>
          [
            new Date(t.createdAt).toISOString(),
            t.bus?.busNumber || '',
            t.route?.routeCode || '',
            t.driver?.name || '',
            t.shift,
            t.status,
            t.tripCondition,
            t.delayMinutes || 0,
          ].join(',')
        )
        .join('\n');
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="kec-campusbus-${type}-report.csv"`);
    return res.send(csv);
  }

  res.json({
    success: true,
    reports: {
      dailyTrips: trips,
      busUtilization: Array.from(busUtilizationMap.values()),
      delays: delayedTrips,
      incidents,
    },
  });
});
