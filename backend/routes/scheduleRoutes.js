import { Router } from 'express';
import {
  listSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
} from '../controllers/scheduleController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createScheduleSchema, updateScheduleSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', listSchedules);
router.post('/', authorize('admin'), validateBody(createScheduleSchema), createSchedule);
router.put('/:id', authorize('admin'), validateBody(updateScheduleSchema), updateSchedule);
router.delete('/:id', authorize('admin'), deleteSchedule);

export default router;
