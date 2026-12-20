import { Router } from 'express';
import {
  createIncident,
  listIncidents,
  updateIncidentStatus,
} from '../controllers/incidentController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createIncidentSchema, updateIncidentSchema } from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', authorize('admin', 'driver'), listIncidents);
router.post('/', authorize('driver'), validateBody(createIncidentSchema), createIncident);
router.patch('/:id', authorize('admin'), validateBody(updateIncidentSchema), updateIncidentStatus);

export default router;
