import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, corsOriginDelegate } from '../config/env.js';
import { User } from '../models/User.js';
import { parseCookies, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { sweepStaleGpsSessions } from '../services/gpsSessionService.js';
import { resolveStudentAssignment } from '../services/studentAccessService.js';

let ioInstance = null;
let staleSweepTimer = null;

export function initSocketServer(httpServer) {
  if (staleSweepTimer) {
    clearInterval(staleSweepTimer);
    staleSweepTimer = null;
  }

  ioInstance = new Server(httpServer, {
    cors: {
      origin: corsOriginDelegate,
      credentials: true,
    },
  });

  // Authenticate every Socket.IO connection via JWT or HttpOnly session cookie
  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null) ||
        cookies[SESSION_COOKIE_NAME] ||
        null;

      if (!token) {
        return next(new Error('Unauthorized: missing authentication token'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.sub).select(
        '_id role isActive approvalStatus assignedBus assignedRoute name deletedAt tokenVersion'
      );

      if (!user || user.deletedAt || !user.isActive) {
        return next(new Error('Unauthorized: account inactive or deleted'));
      }
      if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
        return next(new Error('Unauthorized: session revoked'));
      }
      if (user.role === 'student' && user.approvalStatus !== 'approved') {
        return next(new Error('Unauthorized: student account not approved'));
      }

      socket.user = user;
      next();
    } catch {
      next(new Error('Unauthorized: invalid token'));
    }
  });

  const sweepIntervalMs = Math.min(
    15000,
    Math.max(500, Math.floor((env.gpsStaleThresholdMs || 120000) / 3))
  );
  staleSweepTimer = setInterval(() => {
    sweepStaleGpsSessions((row) => {
      ioInstance?.to('role:admin').emit('bus:activity', row);
    }).catch(() => {});
  }, sweepIntervalMs);
  if (typeof staleSweepTimer.unref === 'function') {
    staleSweepTimer.unref();
  }

  httpServer.once('close', () => {
    if (staleSweepTimer) {
      clearInterval(staleSweepTimer);
      staleSweepTimer = null;
    }
  });

  ioInstance.on('connection', async (socket) => {
    const user = socket.user;
    socket.join(`user:${user._id}`);
    socket.join(`role:${user.role}`);

    if (user.role === 'student') {
      const { assignedBusId, assignedRouteId } = await resolveStudentAssignment(user);
      if (assignedBusId) socket.join(`bus:${assignedBusId}`);
      if (assignedRouteId) socket.join(`route:${assignedRouteId}`);
    } else {
      if (user.assignedBus) socket.join(`bus:${user.assignedBus}`);
      if (user.assignedRoute) socket.join(`route:${user.assignedRoute}`);
    }

    // Admins can subscribe to any bus/route; students are strictly locked to their assigned bus/route
    socket.on('tracking:subscribe', async ({ busId, routeId } = {}, ack) => {
      if (user.role === 'driver') {
        if (typeof ack === 'function') ack({ ok: false, message: 'Drivers cannot subscribe to other buses.' });
        return;
      }

      if (user.role === 'student') {
        const { assignedBusId, assignedRouteId } = await resolveStudentAssignment(user._id, {
          reloadFromDb: true,
        });
        if (busId && (!assignedBusId || String(busId) !== assignedBusId)) {
          socket.emit('tracking:error', {
            message: 'Access denied: you can only subscribe to your assigned bus.',
          });
          if (typeof ack === 'function') ack({ ok: false, message: 'Access denied: unauthorized bus.' });
          return;
        }
        if (routeId && (!assignedRouteId || String(routeId) !== assignedRouteId)) {
          socket.emit('tracking:error', {
            message: 'Access denied: you can only subscribe to your assigned route.',
          });
          if (typeof ack === 'function') ack({ ok: false, message: 'Access denied: unauthorized route.' });
          return;
        }
        if (assignedBusId && (!busId || String(busId) === assignedBusId)) {
          socket.join(`bus:${assignedBusId}`);
        }
        if (assignedRouteId && (!routeId || String(routeId) === assignedRouteId)) {
          socket.join(`route:${assignedRouteId}`);
        }
        if (typeof ack === 'function') ack({ ok: true });
        return;
      }

      if (busId) socket.join(`bus:${busId}`);
      if (routeId) socket.join(`route:${routeId}`);
      if (typeof ack === 'function') ack({ ok: true });
    });

    socket.on('tracking:unsubscribe', ({ busId, routeId } = {}) => {
      if (user.role === 'student') {
        return;
      }
      if (busId && String(user.assignedBus) !== String(busId)) {
        socket.leave(`bus:${busId}`);
      }
      if (routeId && String(user.assignedRoute) !== String(routeId)) {
        socket.leave(`route:${routeId}`);
      }
    });
  });

  return ioInstance;
}

export function getIo() {
  return ioInstance;
}

export function emitToAuthorizedRooms({
  busId = null,
  routeId = null,
  userId = null,
  broadcastAllIfNoRoute = false,
  event,
  payload,
}) {
  if (!ioInstance) return;

  const targets = new Set(['role:admin']);
  if (busId) targets.add(`bus:${busId}`);
  if (routeId) targets.add(`route:${routeId}`);
  if (userId) targets.add(`user:${userId}`);
  if (broadcastAllIfNoRoute) {
    targets.add('role:student');
    targets.add('role:driver');
  }

  let emitter = ioInstance;
  for (const room of targets) {
    emitter = emitter.to(room);
  }
  emitter.emit(event, payload);
}
