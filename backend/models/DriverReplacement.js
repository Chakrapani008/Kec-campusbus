import mongoose from 'mongoose';

export const REPLACEMENT_SHIFTS = ['morning', 'evening', 'full_day'];
export const REPLACEMENT_REASONS = [
  'Driver leave',
  'Medical leave',
  'Emergency',
  'Personal reasons',
  'Other',
];
export const REPLACEMENT_STATUSES = ['Scheduled', 'Active', 'Completed', 'Cancelled'];

const driverReplacementSchema = new mongoose.Schema(
  {
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
      index: true,
    },
    originalDriverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    replacementDriverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    startDate: {
      type: String, // YYYY-MM-DD in Asia/Kolkata
      required: true,
      trim: true,
      index: true,
    },
    endDate: {
      type: String, // YYYY-MM-DD in Asia/Kolkata
      required: true,
      trim: true,
      index: true,
    },
    shift: {
      type: String,
      enum: REPLACEMENT_SHIFTS,
      required: true,
      index: true,
    },
    reason: {
      type: String,
      enum: REPLACEMENT_REASONS,
      required: true,
    },
    reasonNotes: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: REPLACEMENT_STATUSES,
      default: 'Scheduled',
      index: true,
    },
    reassignmentRequired: {
      type: Boolean,
      default: false,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, collection: 'driverReplacements' }
);

driverReplacementSchema.index({ busId: 1, startDate: 1, endDate: 1, shift: 1, status: 1 });
driverReplacementSchema.index({
  replacementDriverId: 1,
  startDate: 1,
  endDate: 1,
  shift: 1,
  status: 1,
});

export const DriverReplacement = mongoose.model('DriverReplacement', driverReplacementSchema);
