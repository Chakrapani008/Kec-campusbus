import { Router } from 'express';
import {
  listMyReceipts,
  getReceiptById,
  downloadReceiptPdf,
  downloadUploadedReceipt,
  adminListReceipts,
  adminCreateReceipt,
  adminUpdateReceipt,
  adminAddPayment,
  adminUploadOfficialReceipt,
  adminGenerateReceipt,
} from '../controllers/busFeeController.js';
import { protect, authorize } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { uploadFeeReceiptMiddleware } from '../middleware/upload.js';
import {
  createFeeReceiptSchema,
  updateFeeReceiptSchema,
  addFeePaymentSchema,
} from '../middleware/schemas.js';

const router = Router();

router.use(protect);

// Student endpoints (strict ownership verified inside controller)
router.get('/my-receipts', authorize('student'), listMyReceipts);
router.get('/my-receipts/:id', authorize('student'), getReceiptById);
router.get('/my-receipts/:id/pdf', authorize('student'), downloadReceiptPdf);
router.get('/my-receipts/:id/uploaded', authorize('student'), downloadUploadedReceipt);

// Admin management endpoints
router.get('/', authorize('admin'), adminListReceipts);
router.post('/', authorize('admin'), validateBody(createFeeReceiptSchema), adminCreateReceipt);
router.put('/:id', authorize('admin'), validateBody(updateFeeReceiptSchema), adminUpdateReceipt);
router.post(
  '/:id/payments',
  authorize('admin'),
  validateBody(addFeePaymentSchema),
  adminAddPayment
);
router.post(
  '/:id/upload',
  authorize('admin'),
  uploadFeeReceiptMiddleware.single('receiptFile'),
  adminUploadOfficialReceipt
);
router.post('/:id/generate', authorize('admin'), adminGenerateReceipt);

// Direct receipt URLs (accessible by Admin or owning Student only)
router.get('/:id', authorize('student', 'admin'), getReceiptById);
router.get('/:id/pdf', authorize('student', 'admin'), downloadReceiptPdf);
router.get('/:id/uploaded', authorize('student', 'admin'), downloadUploadedReceipt);

export default router;
