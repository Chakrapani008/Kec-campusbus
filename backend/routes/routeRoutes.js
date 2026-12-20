import { Router } from 'express';
import {
  listRoutes,
  getRouteById,
  createRoute,
  updateRoute,
  addStopToRoute,
  reorderRouteStops,
  removeStopFromRoute,
} from '../controllers/routeController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createRouteSchema,
  updateRouteSchema,
  addStopSchema,
  reorderStopsSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', listRoutes);
router.get('/:id', getRouteById);
router.post('/', authorize('admin'), validateBody(createRouteSchema), createRoute);
router.put('/:id', authorize('admin'), validateBody(updateRouteSchema), updateRoute);
router.post('/:id/stops', authorize('admin'), validateBody(addStopSchema), addStopToRoute);
router.put('/:id/stops/reorder', authorize('admin'), validateBody(reorderStopsSchema), reorderRouteStops);
router.delete('/:id/stops/:stopId', authorize('admin'), removeStopFromRoute);

export default router;
