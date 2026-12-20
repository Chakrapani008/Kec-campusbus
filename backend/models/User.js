import mongoose from 'mongoose';

export const USER_ROLES = ['student', 'driver', 'admin'];
export const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    approvalStatus: {
      type: String,
      enum: APPROVAL_STATUSES,
      default: function () {
        return this?.role === 'student' ? 'pending' : 'approved';
      },
      index: true,
    },
    // Student-specific fields
    rollNumber: {
      type: String,
      trim: true,
      uppercase: true,
      sparse: true,
      unique: true,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    year: {
      type: Number,
      min: 1,
      max: 5,
    },
    // Driver-specific fields
    driverId: {
      type: String,
      trim: true,
      uppercase: true,
      sparse: true,
      unique: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 20,
    },
    licenseNumber: {
      type: String,
      trim: true,
      uppercase: true,
    },
    // Transport assignments (used by students and drivers)
    assignedBus: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      default: null,
      index: true,
    },
    assignedRoute: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      default: null,
      index: true,
    },
    boardingPoint: {
      type: String,
      trim: true,
      maxlength: 140,
      default: '',
    },
    profilePhotoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
    resetTokenHash: {
      type: String,
      select: false,
    },
    resetTokenExpiresAt: {
      type: Date,
      select: false,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, approvalStatus: 1, isActive: 1 });

export const User = mongoose.model('User', userSchema);
