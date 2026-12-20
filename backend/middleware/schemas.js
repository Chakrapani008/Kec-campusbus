import { z } from 'zod';

export const registerStudentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  rollNumber: z.string().trim().min(3).max(24),
  department: z.string().trim().min(2).max(80),
  year: z.coerce.number().int().min(1).max(5),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1).optional(),
  email: z.string().trim().min(1).optional(),
  password: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(100),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10),
  newPassword: z.string().min(6).max(100),
});

export const createBusSchema = z.object({
  busNumber: z.string().trim().min(2).max(30),
  registrationNumber: z.string().trim().min(4).max(30),
  capacity: z.coerce.number().int().min(10).max(100).default(52),
  modelName: z.string().trim().max(80).optional(),
  assignedDriver: z.string().nullable().optional(),
  assignedRoute: z.string().nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const updateBusSchema = z.object({
  busNumber: z.string().trim().min(2).max(30).optional(),
  registrationNumber: z.string().trim().min(4).max(30).optional(),
  capacity: z.coerce.number().int().min(10).max(100).optional(),
  modelName: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'idle', 'maintenance', 'offline']).optional(),
  assignedDriver: z.string().nullable().optional(),
  assignedRoute: z.string().nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

const stopItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  order: z.coerce.number().int().min(0),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  morningTime: z.string().trim().max(20).optional().default(''),
  eveningTime: z.string().trim().max(20).optional().default(''),
  geofenceRadiusMeters: z.coerce.number().min(30).max(1000).optional().default(150),
});

export const createRouteSchema = z.object({
  routeCode: z.string().trim().min(2).max(20),
  routeName: z.string().trim().min(3).max(140),
  origin: z.string().trim().min(2).max(100),
  destination: z.string().trim().min(2).max(140).optional(),
  distanceKm: z.coerce.number().min(0).optional().default(0),
  estimatedDurationMin: z.coerce.number().min(0).optional().default(0),
  stops: z.array(stopItemSchema).optional().default([]),
});

export const updateRouteSchema = createRouteSchema.partial();

export const addStopSchema = stopItemSchema.extend({
  order: z.coerce.number().int().min(0).optional(),
});

export const reorderStopsSchema = z.object({
  stopIds: z.array(z.string().min(1)).min(1),
});

export const createScheduleSchema = z.object({
  route: z.string().min(1),
  bus: z.string().min(1),
  driver: z.string().min(1),
  shift: z.enum(['morning', 'evening']),
  departureTime: z.string().trim().min(2).max(20),
  arrivalTime: z.string().trim().min(2).max(20),
  daysOfWeek: z.array(z.string()).optional(),
});

export const updateScheduleSchema = createScheduleSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createDriverSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  driverId: z.string().trim().min(2).max(30),
  phone: z.string().trim().min(7).max(20),
  licenseNumber: z.string().trim().min(4).max(30),
  password: z.string().min(6).max(100),
  assignedBus: z.string().nullable().optional(),
  assignedRoute: z.string().nullable().optional(),
  profilePhotoUrl: z.string().trim().max(500).optional().default(''),
});

export const updateDriverSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  licenseNumber: z.string().trim().min(4).max(30).optional(),
  assignedBus: z.string().nullable().optional(),
  assignedRoute: z.string().nullable().optional(),
  profilePhotoUrl: z.string().trim().max(500).optional(),
});

export const approveStudentSchema = z.object({
  approvalStatus: z.enum(['approved', 'rejected', 'pending']),
});

export const assignStudentTransportSchema = z.object({
  assignedBus: z.string().nullable().optional(),
  assignedRoute: z.string().nullable().optional(),
});

export const adminCreateTripSchema = z.object({
  bus: z.string().min(1),
  route: z.string().min(1),
  driver: z.string().min(1),
  shift: z.enum(['morning', 'evening']).default('morning'),
  schedule: z.string().nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

export const updateTripStatusSchema = z.object({
  tripCondition: z.enum(['on_time', 'delayed', 'breakdown', 'completed', 'idle']).optional(),
  delayMinutes: z.coerce.number().int().min(0).max(300).optional(),
  status: z.enum(['scheduled', 'active', 'completed', 'cancelled']).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const gpsUpdateSchema = z.object({
  tripId: z.string().min(1),
  busId: z.string().min(1),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).nullable().optional(),
  speed: z.coerce.number().min(0).nullable().optional(),
  heading: z.coerce.number().min(0).max(360).nullable().optional(),
  isSimulated: z.boolean().optional(),
  sessionId: z.string().trim().max(120).optional(),
});

export const stopGpsSchema = z.object({
  tripId: z.string().min(1),
  busId: z.string().min(1),
});

export const handoverTripSchema = z.object({
  newDriverId: z.string().min(1),
  reason: z.string().trim().max(300).optional().default(''),
});

const dateIsoRegex = /^\d{4}-\d{2}-\d{2}$/;

export const createReplacementSchema = z.object({
  busId: z.string().min(1),
  routeId: z.string().optional(),
  replacementDriverId: z.string().min(1),
  startDate: z.string().regex(dateIsoRegex, 'startDate must be YYYY-MM-DD'),
  endDate: z.string().regex(dateIsoRegex, 'endDate must be YYYY-MM-DD'),
  shift: z.enum(['morning', 'evening', 'full_day']),
  reason: z.enum(['Driver leave', 'Medical leave', 'Emergency', 'Personal reasons', 'Other']),
  reasonNotes: z.string().trim().max(300).optional().default(''),
});

export const updateReplacementSchema = createReplacementSchema.partial();

export const createFeeReceiptSchema = z.object({
  studentId: z.string().min(1),
  academicYear: z.string().trim().min(4).max(20),
  boardingPoint: z.string().trim().max(140).optional().default(''),
  totalBusFee: z.coerce.number().min(0),
  receiptNumber: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(400).optional().default(''),
  initialPayment: z
    .object({
      amount: z.coerce.number().positive(),
      paymentDate: z.string().min(1),
      paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'DD', 'Card', 'Challan', 'Other']),
      transactionId: z.string().trim().max(120).optional().default(''),
      remarks: z.string().trim().max(300).optional().default(''),
      verified: z.boolean().optional().default(true),
    })
    .optional(),
});

export const updateFeeReceiptSchema = z.object({
  academicYear: z.string().trim().min(4).max(20).optional(),
  boardingPoint: z.string().trim().max(140).optional(),
  totalBusFee: z.coerce.number().min(0).optional(),
  busId: z.string().nullable().optional(),
  routeId: z.string().nullable().optional(),
  notes: z.string().trim().max(400).optional(),
});

export const addFeePaymentSchema = z.object({
  amount: z.coerce.number().positive(),
  paymentDate: z.string().min(1),
  paymentMethod: z.enum(['Cash', 'UPI', 'Bank Transfer', 'DD', 'Card', 'Challan', 'Other']),
  transactionId: z.string().trim().max(120).optional().default(''),
  receiptReference: z.string().trim().max(60).optional().default(''),
  remarks: z.string().trim().max(300).optional().default(''),
  verified: z.boolean().optional().default(true),
});

export const simulateDemoSchema = z.object({
  busId: z.string().min(1),
  stopIndex: z.coerce.number().int().min(0).optional(),
});

export const createIncidentSchema = z.object({
  type: z.enum([
    'breakdown',
    'traffic_delay',
    'accident',
    'medical_emergency',
    'route_obstruction',
    'other',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(1000),
  latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
  longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
  tripId: z.string().nullable().optional(),
});

export const updateIncidentSchema = z.object({
  status: z.enum(['open', 'acknowledged', 'in_progress', 'resolved']),
  adminNotes: z.string().trim().max(500).optional(),
  publishStudentAlert: z.boolean().optional(),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(2000),
  category: z.enum(['general', 'route_change', 'schedule_change', 'delay_alert', 'emergency']),
  targetRoute: z.string().nullable().optional(),
  targetRoles: z.array(z.enum(['student', 'driver', 'admin'])).optional(),
  isPublished: z.boolean().optional(),
});

export const updateAnnouncementSchema = createAnnouncementSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

export const createAttendanceRequestSchema = z.object({
  busId: z.string().optional(),
  attendanceDate: z.string().trim().optional(),
  shift: z.enum(['morning', 'evening']).optional().default('morning'),
  collegeCutoffTime: z.string().trim().max(20).optional().default('08:30 AM'),
  actualArrivalTime: z.string().trim().max(20).optional().default(''),
  delayMinutes: z.coerce.number().int().min(0).max(300).optional().default(0),
  reasonCategory: z.enum([
    'bus_late',
    'bus_breakdown',
    'traffic_delay',
    'route_issue',
    'other',
  ]),
  description: z.string().trim().min(5).max(1000),
  tripId: z.string().nullable().optional(),
  incidentId: z.string().nullable().optional(),
});

export const reviewAttendanceRequestSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  adminRemarks: z.string().trim().max(500).optional().default(''),
});
