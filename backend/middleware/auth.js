import jwt from 'jsonwebtoken';
import { env, isOriginAllowed } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from './errorHandler.js';

export const SESSION_COOKIE_NAME = 'kec_session';

export function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  cookieHeader.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx <= 0) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  });
  return cookies;
}

export function extractAuthTokenFromRequest(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), source: 'header' };
  }
  const cookies = req.cookies || parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || cookies.kec_token || null;
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

export function signToken(user, { rememberMe = false } = {}) {
  const expiresIn = rememberMe ? `${env.persistentSessionDays}d` : env.jwtExpiresIn;
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion ?? 0,
      rm: Boolean(rememberMe),
    },
    env.jwtSecret,
    { expiresIn }
  );
}

export const protect = asyncHandler(async (req, res, next) => {
  const { token, source } = extractAuthTokenFromRequest(req);

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  // CSRF defense for cookie-authenticated state-changing requests
  if (source === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const originHeader = req.headers.origin;
    if (originHeader && !isOriginAllowed(originHeader)) {
      throw new AppError('Cross-origin request blocked.', 403);
    }
    if (!originHeader && req.headers.referer) {
      try {
        const refOrigin = new URL(req.headers.referer).origin;
        if (!isOriginAllowed(refOrigin)) {
          throw new AppError('Cross-origin referer blocked.', 403);
        }
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError('Invalid request referer.', 403);
      }
    }
  }

  const decoded = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(decoded.sub)
    .populate('assignedBus', 'busNumber registrationNumber capacity status')
    .populate('assignedRoute', 'routeCode routeName origin destination');

  if (!user || user.deletedAt) {
    throw new AppError('Account no longer exists or has been deleted.', 401);
  }
  if ((decoded.tv ?? 0) !== (user.tokenVersion ?? 0)) {
    throw new AppError('Session has been revoked. Please log in again.', 401);
  }
  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact KEC transport admin.', 403);
  }
  if (user.role === 'student' && user.approvalStatus !== 'approved') {
    throw new AppError(
      user.approvalStatus === 'pending'
        ? 'Your student account is awaiting admin approval.'
        : 'Your student registration was not approved.',
      403
    );
  }

  res.setHeader('Cache-Control', 'no-store');
  req.user = user;
  next();
});

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(`Access denied. Required role: ${allowedRoles.join(' or ')}.`, 403)
      );
    }
    next();
  };
}
