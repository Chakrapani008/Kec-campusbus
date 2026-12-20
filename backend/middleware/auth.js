import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError, asyncHandler } from './errorHandler.js';

export function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      tv: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export const protect = asyncHandler(async (req, _res, next) => {
  let token = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.kec_token) {
    token = req.cookies.kec_token;
  }

  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401);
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
