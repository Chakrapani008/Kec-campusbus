import { Router } from 'express';
import {
  getDriverDashboard,
  adminListDrivers,
  adminGetDriverById,
  adminCreateDriver,
  adminUpdateDriver,
  adminToggleDriverActive,
  adminDeleteDriver,
  adminGetDriverTrips,
} from '../controllers/driverController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createDriverSchema, updateDriverSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/dashboard', authorize('driver'), getDriverDashboard);
router.get('/', authorize('admin'), adminListDrivers);
router.get('/:id', authorize('admin'), adminGetDriverById);
router.post('/', authorize('admin'), validateBody(createDriverSchema), adminCreateDriver);
router.put('/:id', authorize('admin'), validateBody(updateDriverSchema), adminUpdateDriver);
router.patch('/:id/toggle-active', authorize('admin'), adminToggleDriverActive);
router.delete('/:id', authorize('admin'), adminDeleteDriver);
router.get('/:id/trips', authorize('admin'), adminGetDriverTrips);

export default router;
