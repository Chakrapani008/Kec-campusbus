import { Route } from '../models/Route.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import { recordAudit } from '../services/auditService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';

export const listRoutes = asyncHandler(async (req, res) => {
  const filter = { isDemoData: { $ne: true } };
  if (req.query.activeOnly === 'true') filter.isActive = true;

  if (req.user.role === 'student') {
    const { assignedRouteId } = await resolveStudentAssignment(req.user);
    if (!assignedRouteId) {
      return res.json({ success: true, routes: [] });
    }
    filter._id = assignedRouteId;
    filter.isActive = true;
  }

  if (req.query.search) {
    const rx = new RegExp(req.query.search.trim(), 'i');
    filter.$or = [
      { routeCode: rx },
      { routeName: rx },
      { origin: rx },
      { 'stops.name': rx },
    ];
  }
  const routes = await Route.find(filter).sort({ routeCode: 1 });
  res.json({ success: true, routes });
});

export const getRouteById = asyncHandler(async (req, res) => {
  if (req.user.role === 'student') {
    const { assignedRouteId } = await resolveStudentAssignment(req.user);
    if (!assignedRouteId || String(req.params.id) !== assignedRouteId) {
      throw new AppError('Access denied. You can only view your assigned route.', 403);
    }
  }

  const route = await Route.findById(req.params.id);
  if (!route) throw new AppError('Route not found.', 404);
  res.json({ success: true, route });
});

export const createRoute = asyncHandler(async (req, res) => {
  const data = req.validated;
  const route = await Route.create({
    ...data,
    routeCode: data.routeCode.toUpperCase(),
  });

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'ROUTE_CREATED',
    entityType: 'Route',
    entityId: route._id,
    details: { routeCode: route.routeCode, stopCount: route.stops.length },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, route });
});

export const updateRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new AppError('Route not found.', 404);

  Object.assign(route, req.validated);
  await route.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'ROUTE_UPDATED',
    entityType: 'Route',
    entityId: route._id,
    ipAddress: req.ip,
  });

  res.json({ success: true, route });
});

export const addStopToRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new AppError('Route not found.', 404);

  const stopData = req.validated;
  const order = typeof stopData.order === 'number' ? stopData.order : route.stops.length;
  route.stops.push({ ...stopData, order });
  await route.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'ROUTE_STOP_ADDED',
    entityType: 'Route',
    entityId: route._id,
    details: { stopName: stopData.name },
    ipAddress: req.ip,
  });

  res.status(201).json({ success: true, route });
});

export const reorderRouteStops = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new AppError('Route not found.', 404);

  const { stopIds } = req.validated;
  const stopMap = new Map(route.stops.map((s) => [s._id.toString(), s]));
  const reordered = [];

  stopIds.forEach((id, idx) => {
    const found = stopMap.get(id);
    if (found) {
      found.order = idx;
      reordered.push(found);
      stopMap.delete(id);
    }
  });

  for (const remaining of stopMap.values()) {
    remaining.order = reordered.length;
    reordered.push(remaining);
  }

  route.stops = reordered;
  await route.save();

  res.json({ success: true, route });
});

export const removeStopFromRoute = asyncHandler(async (req, res) => {
  const route = await Route.findById(req.params.id);
  if (!route) throw new AppError('Route not found.', 404);

  route.stops = route.stops.filter((s) => s._id.toString() !== req.params.stopId);
  await route.save();

  res.json({ success: true, route });
});
