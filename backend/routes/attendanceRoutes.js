import { Router } from 'express';
import {
  listAttendanceRequests,
  createAttendanceRequest,
  reviewAttendanceRequest,
} from '../controllers/attendanceController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createAttendanceRequestSchema,
  reviewAttendanceRequestSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', authorize('student', 'admin'), listAttendanceRequests);
router.post(
  '/',
  authorize('student'),
  validateBody(createAttendanceRequestSchema),
  createAttendanceRequest
);
router.patch(
  '/:id/review',
  authorize('admin'),
  validateBody(reviewAttendanceRequestSchema),
  reviewAttendanceRequest
);

export default router;
