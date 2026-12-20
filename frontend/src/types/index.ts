export type UserRole = 'student' | 'driver' | 'admin';

export interface RouteStop {
  _id?: string;
  name: string;
  order: number;
  latitude: number;
  longitude: number;
  morningTime?: string;
  eveningTime?: string;
  geofenceRadiusMeters?: number;
}

export interface BusRoute {
  _id: string;
  routeCode: string;
  routeName: string;
  origin: string;
  destination: string;
  distanceKm: number;
  estimatedDurationMin: number;
  stops: RouteStop[];
  isActive: boolean;
  isDemoData?: boolean;
}

export interface Bus {
  _id: string;
  busNumber: string;
  registrationNumber: string;
  capacity: number;
  modelName?: string;
  status: 'active' | 'idle' | 'maintenance' | 'offline';
  isActive: boolean;
  assignedDriver?: UserSummary | null;
  assignedRoute?: BusRoute | null;
  requiresDriverAssignment?: boolean;
  notes?: string;
  isDemoData?: boolean;
}

export interface UserSummary {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  rollNumber?: string;
  department?: string;
  year?: number;
  driverId?: string;
  phone?: string;
  licenseNumber?: string;
  boardingPoint?: string;
  profilePhotoUrl?: string;
  assignedBus?: Bus | null;
  assignedRoute?: BusRoute | null;
  deletedAt?: string | null;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface ScheduleItem {
  _id: string;
  route: BusRoute;
  bus: Bus;
  driver: UserSummary;
  shift: 'morning' | 'evening';
  departureTime: string;
  arrivalTime: string;
  daysOfWeek: string[];
  isActive: boolean;
  isDemoData?: boolean;
}

export interface Trip {
  _id: string;
  bus: Bus;
  route: BusRoute;
  driver: UserSummary;
  replacement?: string | DriverReplacementItem | null;
  shift: 'morning' | 'evening';
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  tripCondition: 'on_time' | 'delayed' | 'breakdown' | 'completed' | 'idle';
  delayMinutes: number;
  startedAt?: string;
  endedAt?: string;
  currentStopIndex: number;
  completedStopIndices: number[];
  stopVisits?: StopVisit[];
  lastLatitude?: number | null;
  lastLongitude?: number | null;
  lastSpeedKmh?: number | null;
  lastAccuracyMeters?: number | null;
  lastLocationAt?: string | null;
  isSimulated?: boolean;
  notes?: string;
  createdAt: string;
}

export interface StopVisit {
  stopId?: string;
  stopName: string;
  stopIndex: number;
  status: 'Upcoming' | 'Reached' | 'Passed';
  scheduledArrivalTime?: string;
  actualArrivalTime?: string | null;
  actualDepartureTime?: string | null;
  confirmationSource?: 'gps' | 'manual' | 'demo' | 'system';
}

export interface FleetTrackingItem {
  bus: Bus;
  driver: UserSummary | null;
  driverAssignmentStatus?: 'Regular' | 'Temporary' | 'Unassigned';
  route: BusRoute | null;
  activeTrip: Trip | null;
  trackingStatus: 'live' | 'offline_stale' | 'idle' | 'maintenance';
  isGpsStale: boolean;
  progress: {
    currentStop: RouteStop | null;
    nextStop: RouteStop | null;
    currentStopIndex: number;
    completedStopIndices: number[];
    distanceToNextStopMeters: number | null;
    remainingRouteDistanceMeters: number | null;
  };
  eta: {
    etaMinutes: number | null;
    etaLabel: string;
    isApproximate: boolean;
    isStale: boolean;
    reason?: string;
  };
}

export interface IncidentItem {
  _id: string;
  driver: UserSummary;
  bus: Bus;
  route?: BusRoute | null;
  type:
    | 'breakdown'
    | 'traffic_delay'
    | 'accident'
    | 'medical_emergency'
    | 'route_obstruction'
    | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  latitude?: number | null;
  longitude?: number | null;
  status: 'open' | 'acknowledged' | 'in_progress' | 'resolved';
  adminNotes?: string;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AnnouncementItem {
  _id: string;
  title: string;
  message: string;
  category: 'general' | 'route_change' | 'schedule_change' | 'delay_alert' | 'emergency';
  targetRoute?: BusRoute | null;
  targetRoles: UserRole[];
  isPublished: boolean;
  isArchived: boolean;
  publishedAt?: string;
  createdAt: string;
  isDemoData?: boolean;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  category: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface AttendanceRequestItem {
  _id: string;
  student: UserSummary;
  bus: Bus;
  route?: BusRoute | null;
  incident?: IncidentItem | null;
  attendanceDate: string;
  shift: 'morning' | 'evening';
  collegeCutoffTime: string;
  actualArrivalTime?: string;
  delayMinutes: number;
  reasonCategory:
    | 'bus_late'
    | 'bus_breakdown'
    | 'traffic_delay'
    | 'route_issue'
    | 'other';
  description: string;
  status: 'pending' | 'approved' | 'rejected';
  adminRemarks?: string;
  reviewedBy?: UserSummary | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface DriverDetails {
  driverId: string;
  name: string;
  phone: string;
  profilePhotoUrl?: string;
  busId: string;
  busNumber: string;
  routeId?: string | null;
  routeName: string;
  tripStatus: string;
  assignmentStatus: 'Regular' | 'Temporary';
}

export interface BusFeePaymentEntry {
  _id?: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  transactionId?: string;
  receiptReference?: string;
  remarks?: string;
  verified: boolean;
  recordedAt?: string;
}

export interface BusFeeReceiptItem {
  _id: string;
  student: string | UserSummary;
  collegeName: string;
  studentName: string;
  rollNumber: string;
  department: string;
  yearOfStudy: number;
  academicYear: string;
  busNumber: string;
  routeName: string;
  boardingPoint?: string;
  receiptNumber: string;
  totalBusFee: number;
  amountPaid: number;
  remainingBalance: number;
  paymentDate?: string | null;
  paymentMethod?: string;
  transactionId?: string;
  paymentStatus: 'Paid' | 'Pending' | 'Partially Paid';
  payments: BusFeePaymentEntry[];
  uploadedReceipt?: {
    fileName: string;
    originalName: string;
    mimeType: string;
    size: number;
    uploadedAt: string;
  } | null;
  isGenerated?: boolean;
  generatedAt?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DriverReplacementItem {
  _id: string;
  busId: Bus;
  routeId: BusRoute;
  originalDriverId?: UserSummary | null;
  replacementDriverId: UserSummary;
  startDate: string;
  endDate: string;
  shift: 'morning' | 'evening' | 'full_day';
  reason: 'Driver leave' | 'Medical leave' | 'Emergency' | 'Personal reasons' | 'Other';
  reasonNotes?: string;
  status: 'Scheduled' | 'Active' | 'Completed' | 'Cancelled';
  reassignmentRequired?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BusActivityRow {
  _id: string;
  sessionId: string;
  tripId: string;
  busId: string;
  routeId: string;
  driverId: string;
  busNumber: string;
  driverName: string;
  routeName: string;
  shift: 'morning' | 'evening';
  date: string;
  dateIsoIst: string;
  gpsOnTime: string;
  gpsOffTime: string;
  gpsOnAt: string;
  gpsOffAt?: string | null;
  lastUpdateAt: string;
  lastActivityAt: string;
  status: 'Running' | 'Stopped' | 'Offline';
  isClosed: boolean;
}
