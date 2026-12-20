import { Router } from 'express';
import {
  listBuses,
  getBusById,
  createBus,
  updateBus,
  deactivateBus,
} from '../controllers/busController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createBusSchema, updateBusSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', listBuses);
router.get('/:id', getBusById);
router.post('/', authorize('admin'), validateBody(createBusSchema), createBus);
router.put('/:id', authorize('admin'), validateBody(updateBusSchema), updateBus);
router.patch('/:id/toggle-active', authorize('admin'), deactivateBus);

export default router;
