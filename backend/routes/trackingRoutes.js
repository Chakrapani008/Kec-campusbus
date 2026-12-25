import { Router } from 'express';
import {
  updateDriverGps,
  stopDriverGps,
  getLiveTracking,
  getTripLocationHistory,
} from '../controllers/trackingController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { gpsUpdateSchema, stopGpsSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/live', getLiveTracking);
router.get('/history/:tripId', getTripLocationHistory);
router.post('/gps', authorize('driver'), validateBody(gpsUpdateSchema), updateDriverGps);
router.post('/gps/stop', authorize('driver'), validateBody(stopGpsSchema), stopDriverGps);

export default router;
