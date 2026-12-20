import mongoose from 'mongoose';

const locationSchema = new mongoose.Schema(
  {
    bus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    trip: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trip',
      required: true,
      index: true,
    },
    driver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    latitude: {
      type: Number,
      required: true,
      min: -90,
      max: 90,
    },
    longitude: {
      type: Number,
      required: true,
      min: -180,
      max: 180,
    },
    accuracy: {
      type: Number,
      default: null,
      min: 0,
    },
    speed: {
      type: Number, // km/h
      default: null,
      min: 0,
    },
    heading: {
      type: Number,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
    isSimulated: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: false }
);

locationSchema.index({ trip: 1, timestamp: -1 });
locationSchema.index({ bus: 1, timestamp: -1 });

export const Location = mongoose.model('Location', locationSchema);
