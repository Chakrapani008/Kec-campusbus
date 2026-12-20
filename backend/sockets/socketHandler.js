import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env, corsOriginDelegate } from '../config/env.js';
import { User } from '../models/User.js';
import { sweepStaleGpsSessions } from '../services/gpsSessionService.js';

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

  // Authenticate every Socket.IO connection via JWT
  ioInstance.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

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

  ioInstance.on('connection', (socket) => {
    const user = socket.user;
    socket.join(`user:${user._id}`);
    socket.join(`role:${user.role}`);

    if (user.assignedBus) {
      socket.join(`bus:${user.assignedBus}`);
    }
    if (user.assignedRoute) {
      socket.join(`route:${user.assignedRoute}`);
    }

    // Students and admins can subscribe to view a specific KEC bus/route room
    socket.on('tracking:subscribe', ({ busId, routeId } = {}) => {
      if (user.role === 'driver') {
        // Drivers only subscribe to their own assigned bus/route
        return;
      }
      if (busId) socket.join(`bus:${busId}`);
      if (routeId) socket.join(`route:${routeId}`);
    });

    socket.on('tracking:unsubscribe', ({ busId, routeId } = {}) => {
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
