import mongoose from 'mongoose';

const stopSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Stop name is required'],
      trim: true,
    },
    order: {
      type: Number,
      required: true,
      min: 0,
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
    morningTime: {
      type: String,
      trim: true,
      default: '',
    },
    eveningTime: {
      type: String,
      trim: true,
      default: '',
    },
    geofenceRadiusMeters: {
      type: Number,
      default: 150,
      min: 30,
      max: 1000,
    },
  },
  { _id: true }
);

const routeSchema = new mongoose.Schema(
  {
    routeCode: {
      type: String,
      required: [true, 'Route code is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    routeName: {
      type: String,
      required: [true, 'Route name is required'],
      trim: true,
    },
    origin: {
      type: String,
      required: [true, 'Origin is required'],
      trim: true,
    },
    destination: {
      type: String,
      required: true,
      trim: true,
      default: 'Kongu Engineering College (KEC), Perundurai',
    },
    distanceKm: {
      type: Number,
      min: 0,
      default: 0,
    },
    estimatedDurationMin: {
      type: Number,
      min: 0,
      default: 0,
    },
    stops: {
      type: [stopSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

routeSchema.pre('save', function (next) {
  if (Array.isArray(this.stops)) {
    this.stops.sort((a, b) => a.order - b.order);
    this.stops.forEach((stop, idx) => {
      stop.order = idx;
    });
  }
  next();
});

export const Route = mongoose.model('Route', routeSchema);
