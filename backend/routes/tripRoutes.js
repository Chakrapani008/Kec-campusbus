import { Router } from 'express';
import {
  listTrips,
  adminCreateTrip,
  startTrip,
  confirmStopArrival,
  updateTripStatus,
  handoverTrip,
  endTrip,
} from '../controllers/tripController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  adminCreateTripSchema,
  updateTripStatusSchema,
  handoverTripSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', authorize('admin', 'driver'), listTrips);
router.post('/', authorize('admin'), validateBody(adminCreateTripSchema), adminCreateTrip);
router.post('/start', authorize('driver'), startTrip);
router.post('/:id/confirm-stop', authorize('driver', 'admin'), confirmStopArrival);
router.patch('/:id/status', authorize('driver', 'admin'), validateBody(updateTripStatusSchema), updateTripStatus);
router.post('/:id/handover', authorize('admin'), validateBody(handoverTripSchema), handoverTrip);
router.post('/:id/end', authorize('driver', 'admin'), endTrip);

export default router;
