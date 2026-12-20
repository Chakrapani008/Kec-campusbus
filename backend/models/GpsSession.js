import mongoose from 'mongoose';

const gpsSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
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
      required: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    shift: {
      type: String,
      enum: ['morning', 'evening'],
      required: true,
    },
    // Immutable historical display snapshots
    busNumber: {
      type: String,
      required: true,
      trim: true,
    },
    driverName: {
      type: String,
      required: true,
      trim: true,
    },
    routeName: {
      type: String,
      required: true,
      trim: true,
    },
    gpsOnAt: {
      type: Date,
      required: true,
      index: true,
    },
    gpsOffAt: {
      type: Date,
      default: null,
    },
    lastUpdateAt: {
      type: Date,
      required: true,
      index: true,
    },
    lastActivityAt: {
      type: Date,
      required: true,
      index: true,
    },
    isClosed: {
      type: Boolean,
      default: false,
      index: true,
    },
    closedReason: {
      type: String,
      enum: ['stopped', 'trip_ended', 'handover', null],
      default: null,
    },
    offlineNotifiedAt: {
      type: Date,
      default: null,
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true, collection: 'gpsSessions' }
);

// Guarantees at most one open GPS sharing session per trip and driver
gpsSessionSchema.index(
  { trip: 1, driver: 1 },
  { unique: true, partialFilterExpression: { isClosed: false } }
);
gpsSessionSchema.index({ lastActivityAt: -1, gpsOnAt: -1 });

export const GpsSession = mongoose.model('GpsSession', gpsSessionSchema);
