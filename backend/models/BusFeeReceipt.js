import mongoose from 'mongoose';

export const PAYMENT_STATUSES = ['Paid', 'Pending', 'Partially Paid'];
export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Bank Transfer',
  'DD',
  'Card',
  'Challan',
  'Other',
  '',
];

const paymentEntrySchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    paymentDate: {
      type: Date,
      required: true,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS.filter(Boolean),
      required: true,
    },
    transactionId: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    receiptReference: {
      type: String,
      trim: true,
      default: '',
      maxlength: 60,
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    verified: {
      type: Boolean,
      default: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const uploadedReceiptSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: false }
);

const busFeeReceiptSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    collegeName: {
      type: String,
      default: 'Kongu Engineering College (KEC), Perundurai, Erode',
      trim: true,
    },
    studentName: {
      type: String,
      required: true,
      trim: true,
    },
    rollNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    yearOfStudy: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      default: null,
    },
    busNumber: {
      type: String,
      trim: true,
      default: 'Unassigned',
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      default: null,
    },
    routeName: {
      type: String,
      trim: true,
      default: 'Unassigned',
    },
    boardingPoint: {
      type: String,
      trim: true,
      default: '',
    },
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    totalBusFee: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    remainingBalance: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: '',
    },
    transactionId: {
      type: String,
      trim: true,
      default: '',
    },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: 'Pending',
      index: true,
    },
    payments: {
      type: [paymentEntrySchema],
      default: [],
    },
    uploadedReceipt: {
      type: uploadedReceiptSchema,
      default: null,
    },
    isGenerated: {
      type: Boolean,
      default: false,
    },
    generatedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true, collection: 'busFeeReceipts' }
);

busFeeReceiptSchema.index({ student: 1, academicYear: 1 });
busFeeReceiptSchema.index({ academicYear: 1, paymentStatus: 1 });
busFeeReceiptSchema.index({ rollNumber: 1, academicYear: 1 });

export function recomputeFeeTotals(receiptDoc) {
  const totalFee = Math.max(0, Number(receiptDoc.totalBusFee) || 0);
  const verifiedPayments = (receiptDoc.payments || []).filter((p) => p.verified !== false);
  const paidSum = verifiedPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  receiptDoc.amountPaid = Number(paidSum.toFixed(2));
  receiptDoc.remainingBalance = Number(Math.max(0, totalFee - receiptDoc.amountPaid).toFixed(2));

  if (receiptDoc.amountPaid <= 0) {
    receiptDoc.paymentStatus = 'Pending';
  } else if (receiptDoc.amountPaid >= totalFee) {
    receiptDoc.paymentStatus = 'Paid';
  } else {
    receiptDoc.paymentStatus = 'Partially Paid';
  }

  if (verifiedPayments.length > 0) {
    const latest = [...verifiedPayments].sort(
      (a, b) => new Date(b.paymentDate).getTime() - new Date(a.paymentDate).getTime()
    )[0];
    receiptDoc.paymentDate = latest.paymentDate;
    receiptDoc.paymentMethod = latest.paymentMethod;
    receiptDoc.transactionId = latest.transactionId || '';
  } else {
    receiptDoc.paymentDate = null;
    receiptDoc.paymentMethod = '';
    receiptDoc.transactionId = '';
  }
}

export const BusFeeReceipt = mongoose.model('BusFeeReceipt', busFeeReceiptSchema);
