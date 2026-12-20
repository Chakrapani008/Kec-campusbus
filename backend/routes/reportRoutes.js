import { Router } from 'express';
import { getAdminOverview, getReports, getRecentBusActivity } from '../controllers/reportController.js';
import { protect, authorize } from '../middleware/auth.js';

const router = Router();

router.use(protect, authorize('admin'));
router.get('/overview', getAdminOverview);
router.get('/bus-activity', getRecentBusActivity);
router.get('/reports', getReports);

export default router;
