import mongoose from 'mongoose';

export const ATTENDANCE_REASONS = [
  'bus_late',
  'bus_breakdown',
  'traffic_delay',
  'route_issue',
  'other',
];

const attendanceRequestSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      default: null,
    },
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      default: null,
    },
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      default: null,
    },
    attendanceDate: {
      type: String, // YYYY-MM-DD
      required: true,
      index: true,
    },
    shift: {
      type: String,
      enum: ['morning', 'evening'],
      default: 'morning',
    },
    collegeCutoffTime: {
      type: String,
      default: '08:30 AM',
      trim: true,
    },
    actualArrivalTime: {
      type: String,
      default: '',
      trim: true,
    },
    delayMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    reasonCategory: {
      type: String,
      enum: ATTENDANCE_REASONS,
      required: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    adminRemarks: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

attendanceRequestSchema.index({ student: 1, attendanceDate: 1, shift: 1 });
attendanceRequestSchema.index({ status: 1, createdAt: -1 });

export const AttendanceRequest = mongoose.model('AttendanceRequest', attendanceRequestSchema);
