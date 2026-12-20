import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { BusFeeReceipt, recomputeFeeTotals } from '../models/BusFeeReceipt.js';
import { User } from '../models/User.js';
import { Bus } from '../models/Bus.js';
import { Route } from '../models/Route.js';
import { AppError, asyncHandler } from '../middleware/errorHandler.js';
import {
  PRIVATE_RECEIPTS_DIR,
  validateReceiptFileMagicBytes,
} from '../middleware/upload.js';
import { generateBusFeeReceiptPdfBuffer } from '../services/pdfReceiptService.js';
import { recordAudit } from '../services/auditService.js';
import { getIo } from '../sockets/socketHandler.js';

function assertReceiptAccess(receipt, user) {
  if (!receipt) {
    throw new AppError('Bus fee receipt not found.', 404);
  }
  if (user.role === 'admin') {
    return;
  }
  if (user.role === 'student' && String(receipt.student) === String(user._id)) {
    return;
  }
  throw new AppError('Access denied. You can only access your own bus fee receipts.', 403);
}

function generateReceiptNumber(academicYear, rollNumber) {
  const yearCompact = String(academicYear || '')
    .replace(/[^0-9]/g, '')
    .slice(0, 8) || '2026';
  const roll = String(rollNumber || 'STU')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 12);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `KEC-FEE-${yearCompact}-${roll}-${rand}`;
}

function safeUnlinkPrivateFile(fileName) {
  if (!fileName) return;
  const resolved = path.resolve(PRIVATE_RECEIPTS_DIR, path.basename(fileName));
  if (!resolved.startsWith(PRIVATE_RECEIPTS_DIR)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

export const listMyReceipts = asyncHandler(async (req, res) => {
  const receipts = await BusFeeReceipt.find({ student: req.user._id }).sort({
    academicYear: -1,
    createdAt: -1,
  });

  res.json({ success: true, receipts });
});

export const getReceiptById = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  assertReceiptAccess(receipt, req.user);

  res.json({ success: true, receipt });
});

export const downloadReceiptPdf = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  assertReceiptAccess(receipt, req.user);

  const pdfBuffer = await generateBusFeeReceiptPdfBuffer(receipt.toObject());
  const safeNum = String(receipt.receiptNumber || 'receipt').replace(/[^A-Za-z0-9-_]/g, '');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="KEC-BusFee-${safeNum}.pdf"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(pdfBuffer);
});

export const downloadUploadedReceipt = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  assertReceiptAccess(receipt, req.user);

  if (!receipt.uploadedReceipt?.fileName) {
    throw new AppError('No uploaded official receipt file attached to this record.', 404);
  }

  const safeName = path.basename(receipt.uploadedReceipt.fileName);
  const filePath = path.resolve(PRIVATE_RECEIPTS_DIR, safeName);
  if (!filePath.startsWith(PRIVATE_RECEIPTS_DIR) || !fs.existsSync(filePath)) {
    throw new AppError('Uploaded receipt file is unavailable.', 404);
  }

  const originalSafe = String(receipt.uploadedReceipt.originalName || safeName).replace(
    /[^A-Za-z0-9._-]/g,
    '_'
  );
  res.setHeader('Content-Type', receipt.uploadedReceipt.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${originalSafe}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(filePath);
});

export const adminListReceipts = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.academicYear && req.query.academicYear !== 'all') {
    filter.academicYear = String(req.query.academicYear).trim();
  }
  if (req.query.paymentStatus && req.query.paymentStatus !== 'all') {
    filter.paymentStatus = String(req.query.paymentStatus).trim();
  }
  if (req.query.studentId) {
    filter.student = req.query.studentId;
  }
  if (req.query.search && String(req.query.search).trim()) {
    const escaped = String(req.query.search)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(escaped, 'i');
    filter.$or = [{ studentName: rx }, { rollNumber: rx }, { receiptNumber: rx }];
  }

  const receipts = await BusFeeReceipt.find(filter)
    .populate('student', 'name rollNumber department year email')
    .sort({ createdAt: -1 })
    .limit(200);

  const summary = receipts.reduce(
    (acc, r) => {
      acc.totalRecords += 1;
      acc.totalFeeAmount += Number(r.totalBusFee) || 0;
      acc.totalPaidAmount += Number(r.amountPaid) || 0;
      acc.totalRemainingBalance += Number(r.remainingBalance) || 0;
      if (r.paymentStatus === 'Paid') acc.paidCount += 1;
      else if (r.paymentStatus === 'Partially Paid') acc.partiallyPaidCount += 1;
      else acc.pendingCount += 1;
      return acc;
    },
    {
      totalRecords: 0,
      paidCount: 0,
      partiallyPaidCount: 0,
      pendingCount: 0,
      totalFeeAmount: 0,
      totalPaidAmount: 0,
      totalRemainingBalance: 0,
    }
  );

  res.json({ success: true, receipts, summary });
});

export const adminCreateReceipt = asyncHandler(async (req, res) => {
  const {
    studentId,
    academicYear,
    boardingPoint,
    totalBusFee,
    receiptNumber,
    notes,
    initialPayment,
  } = req.validated;

  const student = await User.findOne({ _id: studentId, role: 'student', deletedAt: null })
    .populate('assignedBus', 'busNumber')
    .populate('assignedRoute', 'routeName');

  if (!student) {
    throw new AppError('Student not found.', 404);
  }

  const finalReceiptNumber = (
    receiptNumber?.trim() || generateReceiptNumber(academicYear, student.rollNumber)
  ).toUpperCase();

  const existingNumber = await BusFeeReceipt.findOne({ receiptNumber: finalReceiptNumber });
  if (existingNumber) {
    throw new AppError(`Receipt number ${finalReceiptNumber} already exists.`, 409);
  }

  if (
    initialPayment &&
    initialPayment.verified !== false &&
    Number(initialPayment.amount) > Number(totalBusFee)
  ) {
    throw new AppError('Initial payment amount cannot exceed total bus fee.', 400);
  }

  const payments = [];
  if (initialPayment) {
    payments.push({
      amount: Number(initialPayment.amount),
      paymentDate: new Date(initialPayment.paymentDate),
      paymentMethod: initialPayment.paymentMethod,
      transactionId: initialPayment.transactionId || '',
      receiptReference: finalReceiptNumber,
      remarks: initialPayment.remarks || '',
      verified: initialPayment.verified !== false,
      recordedBy: req.user._id,
      recordedAt: new Date(),
    });
  }

  const receipt = new BusFeeReceipt({
    student: student._id,
    studentName: student.name,
    rollNumber: student.rollNumber || 'N/A',
    department: student.department || 'General',
    yearOfStudy: student.year || 1,
    academicYear: academicYear.trim(),
    bus: student.assignedBus?._id || null,
    busNumber: student.assignedBus?.busNumber || 'Unassigned',
    route: student.assignedRoute?._id || null,
    routeName: student.assignedRoute?.routeName || 'Unassigned',
    boardingPoint: (boardingPoint || student.boardingPoint || '').trim(),
    receiptNumber: finalReceiptNumber,
    totalBusFee: Number(totalBusFee),
    payments,
    notes: notes || '',
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  recomputeFeeTotals(receipt);
  await receipt.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_FEE_RECEIPT_CREATED',
    entityType: 'BusFeeReceipt',
    entityId: receipt._id,
    details: {
      receiptNumber: receipt.receiptNumber,
      rollNumber: receipt.rollNumber,
      academicYear: receipt.academicYear,
      paymentStatus: receipt.paymentStatus,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    io.to(`user:${student._id}`).to('role:admin').emit('busfee:updated', {
      receiptId: String(receipt._id),
      studentId: String(student._id),
    });
  }

  res.status(201).json({ success: true, receipt });
});

export const adminUpdateReceipt = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  if (!receipt) throw new AppError('Bus fee receipt not found.', 404);

  const updates = req.validated;

  if (updates.academicYear !== undefined) receipt.academicYear = updates.academicYear.trim();
  if (updates.boardingPoint !== undefined) receipt.boardingPoint = updates.boardingPoint.trim();
  if (updates.notes !== undefined) receipt.notes = updates.notes.trim();

  if (updates.totalBusFee !== undefined) {
    const newTotal = Number(updates.totalBusFee);
    if (newTotal < receipt.amountPaid) {
      throw new AppError(
        `Total bus fee cannot be less than already verified paid amount (${receipt.amountPaid}).`,
        400
      );
    }
    receipt.totalBusFee = newTotal;
  }

  if (updates.busId !== undefined) {
    if (updates.busId) {
      const bus = await Bus.findById(updates.busId).populate('assignedRoute', 'routeName');
      if (!bus) throw new AppError('Bus not found.', 400);
      receipt.bus = bus._id;
      receipt.busNumber = bus.busNumber;
      if (updates.routeId === undefined && bus.assignedRoute) {
        receipt.route = bus.assignedRoute._id;
        receipt.routeName = bus.assignedRoute.routeName;
      }
    } else {
      receipt.bus = null;
      receipt.busNumber = 'Unassigned';
    }
  }

  if (updates.routeId !== undefined) {
    if (updates.routeId) {
      const route = await Route.findById(updates.routeId);
      if (!route) throw new AppError('Route not found.', 400);
      receipt.route = route._id;
      receipt.routeName = route.routeName;
    } else {
      receipt.route = null;
      receipt.routeName = 'Unassigned';
    }
  }

  receipt.updatedBy = req.user._id;
  recomputeFeeTotals(receipt);
  await receipt.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_FEE_RECEIPT_UPDATED',
    entityType: 'BusFeeReceipt',
    entityId: receipt._id,
    details: {
      receiptNumber: receipt.receiptNumber,
      paymentStatus: receipt.paymentStatus,
      remainingBalance: receipt.remainingBalance,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    io.to(`user:${receipt.student}`).to('role:admin').emit('busfee:updated', {
      receiptId: String(receipt._id),
      studentId: String(receipt.student),
    });
  }

  res.json({ success: true, receipt });
});

export const adminAddPayment = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  if (!receipt) throw new AppError('Bus fee receipt not found.', 404);

  const { amount, paymentDate, paymentMethod, transactionId, receiptReference, remarks, verified } =
    req.validated;

  const isVerified = verified !== false;
  if (isVerified && Number(amount) > Number(receipt.remainingBalance) + 0.001) {
    throw new AppError(
      `Payment amount (${amount}) exceeds remaining balance (${receipt.remainingBalance}).`,
      400
    );
  }

  receipt.payments.push({
    amount: Number(amount),
    paymentDate: new Date(paymentDate),
    paymentMethod,
    transactionId: transactionId || '',
    receiptReference: receiptReference || receipt.receiptNumber,
    remarks: remarks || '',
    verified: isVerified,
    recordedBy: req.user._id,
    recordedAt: new Date(),
  });

  receipt.updatedBy = req.user._id;
  recomputeFeeTotals(receipt);
  await receipt.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_FEE_PAYMENT_RECORDED',
    entityType: 'BusFeeReceipt',
    entityId: receipt._id,
    details: {
      receiptNumber: receipt.receiptNumber,
      amount: Number(amount),
      paymentMethod,
      paymentStatus: receipt.paymentStatus,
      remainingBalance: receipt.remainingBalance,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    io.to(`user:${receipt.student}`).to('role:admin').emit('busfee:updated', {
      receiptId: String(receipt._id),
      studentId: String(receipt.student),
    });
  }

  res.status(201).json({ success: true, receipt });
});

export const adminUploadOfficialReceipt = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  if (!receipt) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    throw new AppError('Bus fee receipt not found.', 404);
  }

  if (!req.file) {
    throw new AppError('Please attach a valid PDF, JPG, PNG, or WEBP receipt file.', 400);
  }

  const magicValid = validateReceiptFileMagicBytes(req.file.path, req.file.mimetype);
  if (!magicValid) {
    fs.unlinkSync(req.file.path);
    throw new AppError('Uploaded file content does not match its declared file type.', 400);
  }

  if (receipt.uploadedReceipt?.fileName) {
    safeUnlinkPrivateFile(receipt.uploadedReceipt.fileName);
  }

  receipt.uploadedReceipt = {
    fileName: req.file.filename,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    uploadedAt: new Date(),
    uploadedBy: req.user._id,
  };
  receipt.updatedBy = req.user._id;
  await receipt.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_FEE_OFFICIAL_RECEIPT_UPLOADED',
    entityType: 'BusFeeReceipt',
    entityId: receipt._id,
    details: {
      receiptNumber: receipt.receiptNumber,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    io.to(`user:${receipt.student}`).to('role:admin').emit('busfee:updated', {
      receiptId: String(receipt._id),
      studentId: String(receipt.student),
    });
  }

  res.json({ success: true, receipt });
});

export const adminGenerateReceipt = asyncHandler(async (req, res) => {
  const receipt = await BusFeeReceipt.findById(req.params.id);
  if (!receipt) throw new AppError('Bus fee receipt not found.', 404);

  recomputeFeeTotals(receipt);
  const verifiedPayments = (receipt.payments || []).filter((p) => p.verified !== false);
  if (verifiedPayments.length === 0) {
    throw new AppError(
      'Cannot generate an official receipt without at least one verified payment record.',
      400
    );
  }

  receipt.isGenerated = true;
  receipt.generatedAt = new Date();
  receipt.updatedBy = req.user._id;
  await receipt.save();

  await recordAudit({
    actor: req.user._id,
    actorRole: 'admin',
    action: 'BUS_FEE_RECEIPT_GENERATED',
    entityType: 'BusFeeReceipt',
    entityId: receipt._id,
    details: {
      receiptNumber: receipt.receiptNumber,
      amountPaid: receipt.amountPaid,
      remainingBalance: receipt.remainingBalance,
    },
    ipAddress: req.ip,
  });

  const io = getIo();
  if (io) {
    io.to(`user:${receipt.student}`).to('role:admin').emit('busfee:updated', {
      receiptId: String(receipt._id),
      studentId: String(receipt.student),
    });
  }

  res.json({ success: true, receipt });
});
