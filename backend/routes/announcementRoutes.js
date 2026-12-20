import { Router } from 'express';
import {
  listAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  listMyNotifications,
  markNotificationRead,
} from '../controllers/announcementController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  createAnnouncementSchema,
  updateAnnouncementSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);
router.get('/', listAnnouncements);
router.post('/', authorize('admin'), validateBody(createAnnouncementSchema), createAnnouncement);
router.put('/:id', authorize('admin'), validateBody(updateAnnouncementSchema), updateAnnouncement);

router.get('/notifications/me', listMyNotifications);
router.patch('/notifications/:id/read', markNotificationRead);

export default router;
