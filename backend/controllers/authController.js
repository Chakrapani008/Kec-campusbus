import crypto from 'crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import {
  signToken,
  SESSION_COOKIE_NAME,
  extractAuthTokenFromRequest,
} from '../middleware/auth.js';
import { recordAudit } from '../services/auditService.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { getIo } from '../sockets/socketHandler.js';

const BCRYPT_ROUNDS = 10;

function getCookieBaseOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  };
}

function setPersistentSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...getCookieBaseOptions(),
    maxAge: env.persistentSessionDays * 24 * 60 * 60 * 1000,
  });
}

function clearPersistentSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, getCookieBaseOptions());
}

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    approvalStatus: user.approvalStatus,
    rollNumber: user.rollNumber,
    department: user.department,
    year: user.year,
    driverId: user.driverId,
    phone: user.phone,
    licenseNumber: user.licenseNumber,
    assignedBus: user.assignedBus,
    assignedRoute: user.assignedRoute,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

export const registerStudent = asyncHandler(async (req, res) => {
  const { name, rollNumber, department, year, email, password } = req.validated;

  const existingEmail = await User.findOne({ email: email.toLowerCase() });
  if (existingEmail) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const existingRoll = await User.findOne({ rollNumber: rollNumber.toUpperCase() });
  if (existingRoll) {
    throw new AppError('An account with this roll number already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const student = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'student',
    rollNumber: rollNumber.toUpperCase(),
    department,
    year: Number(year),
    approvalStatus: 'pending',
    isActive: true,
  });

  await recordAudit({
    actor: student._id,
    actorRole: 'student',
    action: 'STUDENT_REGISTERED',
    entityType: 'User',
    entityId: student._id,
    details: { rollNumber: student.rollNumber, department: student.department },
    ipAddress: req.ip,
  });

  res.status(201).json({
    success: true,
    message:
      'Registration submitted! An administrator at Kongu Engineering College must approve your account before you can log in.',
    user: sanitizeUser(student),
  });
});

export const loginByRole = (expectedRole) =>
  asyncHandler(async (req, res) => {
    const { identifier, email, password, rememberMe = false } = req.validated;
    const lookupValue = (identifier || email || '').trim();

    if (!lookupValue) {
      throw new AppError('Login identifier and password are required.', 400);
    }

    let query;
    if (expectedRole === 'student') {
      query = {
        role: 'student',
        $or: [
          { email: lookupValue.toLowerCase() },
          { rollNumber: lookupValue.toUpperCase() },
        ],
      };
    } else if (expectedRole === 'driver') {
      query = {
        role: 'driver',
        $or: [
          { email: lookupValue.toLowerCase() },
          { driverId: lookupValue.toUpperCase() },
        ],
      };
    } else {
      query = {
        role: 'admin',
        email: lookupValue.toLowerCase(),
      };
    }

    const user = await User.findOne(query)
      .select('+passwordHash')
      .populate('assignedBus', 'busNumber registrationNumber capacity status')
      .populate('assignedRoute', 'routeCode routeName origin destination');

    if (!user) {
      throw new AppError('Invalid credentials.', 401);
    }

    const passwordMatch =
      (await bcrypt.compare(password, user.passwordHash)) ||
      (password.trim() !== password &&
        (await bcrypt.compare(password.trim(), user.passwordHash)));
    if (!passwordMatch) {
      throw new AppError('Invalid credentials.', 401);
    }

    if (user.deletedAt) {
      throw new AppError('This account has been deleted and no longer has system access.', 403);
    }

    if (!user.isActive) {
      throw new AppError('This account has been deactivated. Contact KEC transport office.', 403);
    }

    if (user.role === 'student' && user.approvalStatus !== 'approved') {
      throw new AppError(
        user.approvalStatus === 'pending'
          ? 'Your student account is still pending administrator approval.'
          : 'Your student registration was rejected. Contact KEC transport office.',
        403
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user, { rememberMe: Boolean(rememberMe) });
    if (rememberMe) {
      setPersistentSessionCookie(res, token);
    } else {
      clearPersistentSessionCookie(res);
    }

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'USER_LOGIN',
      entityType: 'User',
      entityId: user._id,
      ipAddress: req.ip,
    });

    res.json({
      success: true,
      token,
      rememberMe: Boolean(rememberMe),
      user: sanitizeUser(user),
    });
  });

export const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: sanitizeUser(req.user),
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.validated;
  const user = await User.findById(req.user._id).select('+passwordHash');

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Password updated successfully.',
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.validated;
  const user = await User.findOne({
    email: email.toLowerCase(),
    isActive: true,
    deletedAt: null,
    $or: [{ role: { $ne: 'student' } }, { approvalStatus: 'approved' }],
  });

  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    try {
      await sendPasswordResetEmail({
        toEmail: user.email,
        userName: user.name,
        resetToken: rawToken,
      });
    } catch (err) {
      // Clear unused token if delivery fails and never log or return the raw token
      user.resetTokenHash = undefined;
      user.resetTokenExpiresAt = undefined;
      await user.save();
      console.error('[Email Error] Password reset delivery failed:', err?.message || 'Unknown error');
      throw new AppError(
        'Unable to send password reset email right now. Please verify email service configuration or contact KEC transport office.',
        503
      );
    }

    await recordAudit({
      actor: user._id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user._id,
      ipAddress: req.ip,
    });
  }

  res.json({
    success: true,
    message:
      'If an account exists with this email address, password reset instructions will be sent to your registered email.',
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.validated;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
    isActive: true,
    deletedAt: null,
    $or: [{ role: { $ne: 'student' } }, { approvalStatus: 'approved' }],
  }).select('+passwordHash +resetTokenHash +resetTokenExpiresAt');

  if (!user) {
    throw new AppError('Invalid or expired password reset token.', 400);
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const io = getIo();
  if (io) {
    io.in(`user:${user._id}`).disconnectSockets(true);
  }
  clearPersistentSessionCookie(res);

  await recordAudit({
    actor: user._id,
    actorRole: user.role,
    action: 'PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: user._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    role: user.role,
    message: 'Password reset successfully. Please login with your new password.',
  });
});

export const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });

  const io = getIo();
  if (io) {
    io.in(`user:${req.user._id}`).disconnectSockets(true);
  }
  clearPersistentSessionCookie(res);

  await recordAudit({
    actor: req.user._id,
    actorRole: req.user.role,
    action: 'USER_LOGOUT',
    entityType: 'User',
    entityId: req.user._id,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const clearSession = asyncHandler(async (req, res) => {
  const { token } = extractAuthTokenFromRequest(req);
  if (token) {
    try {
      const decoded = jwt.verify(token, env.jwtSecret);
      if (decoded?.sub) {
        await User.findByIdAndUpdate(decoded.sub, { $inc: { tokenVersion: 1 } });
        const io = getIo();
        if (io) {
          io.in(`user:${decoded.sub}`).disconnectSockets(true);
        }
      }
    } catch {
      // ignore expired/invalid token when clearing saved session cookie
    }
  }
  clearPersistentSessionCookie(res);
  res.json({ success: true, message: 'Saved session cleared.' });
});
