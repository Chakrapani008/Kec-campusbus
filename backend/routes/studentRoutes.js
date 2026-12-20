import { Router } from 'express';
import {
  getStudentDashboard,
  getStudentDriverDetails,
  adminListStudents,
  adminApproveStudent,
  adminAssignStudentTransport,
  adminToggleStudentActive,
} from '../controllers/studentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  approveStudentSchema,
  assignStudentTransportSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/dashboard', authorize('student'), getStudentDashboard);
router.get('/driver-details', authorize('student'), getStudentDriverDetails);
router.get('/', authorize('admin'), adminListStudents);
router.patch('/:id/approval', authorize('admin'), validateBody(approveStudentSchema), adminApproveStudent);
router.patch('/:id/assign', authorize('admin'), validateBody(assignStudentTransportSchema), adminAssignStudentTransport);
router.patch('/:id/toggle-active', authorize('admin'), adminToggleStudentActive);

export default router;
