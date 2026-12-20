import mongoose from 'mongoose';

const tripSchema = new mongoose.Schema(
  {
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    route: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
      index: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    schedule: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      default: null,
    },
    replacement: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DriverReplacement',
      default: null,
    },
    handovers: [
      {
        fromDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        toDriver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        handedOverBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        handedOverAt: { type: Date, default: Date.now },
        reason: { type: String, trim: true, default: '' },
      },
    ],
    shift: {
      type: String,
      enum: ['morning', 'evening'],
      default: 'morning',
    },
    status: {
      type: String,
      enum: ['scheduled', 'active', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    tripCondition: {
      type: String,
      enum: ['on_time', 'delayed', 'breakdown', 'completed', 'idle'],
      default: 'on_time',
    },
    delayMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    currentStopIndex: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedStopIndices: {
      type: [Number],
      default: [],
    },
    stopVisits: [
      {
        stopId: { type: mongoose.Schema.Types.ObjectId, default: null },
        stopName: { type: String, trim: true, default: '' },
        stopIndex: { type: Number, min: 0, required: true },
        status: {
          type: String,
          enum: ['Upcoming', 'Reached', 'Passed'],
          default: 'Upcoming',
        },
        scheduledArrivalTime: { type: String, trim: true, default: '' },
        actualArrivalTime: { type: Date, default: null },
        actualDepartureTime: { type: Date, default: null },
        confirmationSource: {
          type: String,
          enum: ['gps', 'manual', 'demo', 'system'],
          default: 'system',
        },
      },
    ],
    lastLatitude: {
      type: Number,
      default: null,
    },
    lastLongitude: {
      type: Number,
      default: null,
    },
    lastSpeedKmh: {
      type: Number,
      default: null,
    },
    lastAccuracyMeters: {
      type: Number,
      default: null,
    },
    lastLocationAt: {
      type: Date,
      default: null,
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

tripSchema.index({ bus: 1, status: 1 });
tripSchema.index({ driver: 1, status: 1 });
tripSchema.index({ createdAt: -1 });

export const Trip = mongoose.model('Trip', tripSchema);
