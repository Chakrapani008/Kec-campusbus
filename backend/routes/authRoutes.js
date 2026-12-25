import { Router } from 'express';
import {
  registerStudent,
  loginByRole,
  getMe,
  changePassword,
  forgotPassword,
  resetPassword,
  logout,
  clearSession,
} from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';
import { authRateLimiter, passwordResetRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody } from '../middleware/validate.js';
import {
  registerStudentSchema,
  loginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../middleware/schemas.js';

const router = Router();

router.post('/register/student', authRateLimiter, validateBody(registerStudentSchema), registerStudent);
router.post('/login/student', authRateLimiter, validateBody(loginSchema), loginByRole('student'));
router.post('/login/driver', authRateLimiter, validateBody(loginSchema), loginByRole('driver'));
router.post('/login/admin', authRateLimiter, validateBody(loginSchema), loginByRole('admin'));
router.post('/forgot-password', passwordResetRateLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', passwordResetRateLimiter, validateBody(resetPasswordSchema), resetPassword);

router.get('/me', protect, getMe);
router.put('/change-password', protect, validateBody(changePasswordSchema), changePassword);
router.post('/logout', protect, logout);
router.post('/clear-session', clearSession);

export default router;
