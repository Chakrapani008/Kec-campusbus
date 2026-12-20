import { Router } from 'express';
import {
  listReplacements,
  createReplacement,
  updateReplacement,
  cancelReplacement,
  getEffectiveDriverForBus,
} from '../controllers/replacementController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createReplacementSchema, updateReplacementSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect, authorize('admin'));
router.get('/', listReplacements);
router.get('/effective/:busId', getEffectiveDriverForBus);
router.post('/', validateBody(createReplacementSchema), createReplacement);
router.put('/:id', validateBody(updateReplacementSchema), updateReplacement);
router.patch('/:id/cancel', cancelReplacement);

export default router;
