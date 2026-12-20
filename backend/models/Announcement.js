import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      enum: ['general', 'route_change', 'schedule_change', 'delay_alert', 'emergency'],
      default: 'general',
      index: true,
    },
    targetRoute: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      default: null, // null means campus-wide
      index: true,
    },
    targetRoles: {
      type: [String],
      enum: ['student', 'driver', 'admin'],
      default: ['student', 'driver'],
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    isDemoData: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

announcementSchema.index({ isPublished: 1, isArchived: 1, publishedAt: -1 });

export const Announcement = mongoose.model('Announcement', announcementSchema);
