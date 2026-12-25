import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  MapPin,
  Route as RouteIcon,
  CalendarClock,
  Bell,
  User,
  AlertTriangle,
  Radio,
  ClipboardCheck,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { DashboardLayout, NavTab } from '../../layouts/DashboardLayout';
import { LiveBusMap } from '../../components/LiveBusMap';
import { ProfilePanel } from '../../components/ProfilePanel';
import { RouteTimeline } from '../../components/RouteTimeline';
import { BoardingPointCard } from '../../components/BoardingPointCard';
import { api, extractErrorMessage } from '../../services/api';
import { getSocket } from '../../services/socket';
import { useAuth } from '../../context/AuthContext';
import {
  AnnouncementItem,
  AttendanceRequestItem,
  BusRoute,
  DriverDetails,
  FleetTrackingItem,
  IncidentItem,
  NotificationItem,
  ScheduleItem,
  Trip,
} from '../../types';

export const StudentDashboardPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [fleet, setFleet] = useState<FleetTrackingItem[]>([]);
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [scheduleShift, setScheduleShift] = useState<'all' | 'morning' | 'evening'>('all');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [attendanceRequests, setAttendanceRequests] = useState<AttendanceRequestItem[]>([]);
  const [driverDetails, setDriverDetails] = useState<DriverDetails | null>(null);
  const [eligibleIssues, setEligibleIssues] = useState<{
    incidents: IncidentItem[];
    delayedTrips: Trip[];
  }>({ incidents: [], delayedTrips: [] });
  const [attendanceForm, setAttendanceForm] = useState({
    busId: '',
    attendanceDate: new Date().toISOString().slice(0, 10),
    shift: 'morning' as 'morning' | 'evening',
    collegeCutoffTime: '08:30 AM',
    actualArrivalTime: '',
    delayMinutes: 15,
    reasonCategory: 'bus_late' as AttendanceRequestItem['reasonCategory'],
    description: '',
  });
  const [attendanceMsg, setAttendanceMsg] = useState('');
  const [attendanceErr, setAttendanceErr] = useState('');
  const [submittingAttendance, setSubmittingAttendance] = useState(false);
  const [loading, setLoading] = useState<boolean>(true);

  const loadAllData = useCallback(async () => {
    try {
      const [liveRes, routesRes, schedRes, annRes, notifRes, attRes, drvRes] =
        await Promise.all([
          api.get('/tracking/live'),
          api.get('/routes?activeOnly=true'),
          api.get('/schedules?activeOnly=true'),
          api.get('/announcements'),
          api.get('/announcements/notifications/me'),
          api.get('/attendance'),
          api.get('/students/driver-details'),
        ]);

      const fleetData: FleetTrackingItem[] = liveRes.data.fleet || [];
      setFleet(fleetData);
      setRoutes(routesRes.data.routes || []);
      setSchedules(schedRes.data.schedules || []);
      setAnnouncements(annRes.data.announcements || []);
      setNotifications(notifRes.data.notifications || []);
      setUnreadCount(notifRes.data.unreadCount || 0);
      setAttendanceRequests(attRes.data.requests || []);
      setDriverDetails(drvRes.data.driverDetails || null);
      setEligibleIssues(attRes.data.eligibleTriggers || { incidents: [], delayedTrips: [] });

      const assignedId = user?.assignedBus?._id || fleetData[0]?.bus._id || '';
      setAttendanceForm((prev) => ({ ...prev, busId: assignedId }));
    } catch (err) {
      console.error('Failed to load student dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, [user?.assignedBus?._id]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const assignedBusId = user?.assignedBus?._id || fleet[0]?.bus._id || '';
    if (assignedBusId) {
      socket.emit('tracking:subscribe', { busId: assignedBusId });
    }

    const handleLocation = (payload: any) => {
      setFleet((prev) =>
        prev.map((item) => {
          if (item.bus._id !== payload.busId) return item;
          return {
            ...item,
            trackingStatus: 'live',
            isGpsStale: false,
            activeTrip: {
              ...(item.activeTrip || ({} as any)),
              _id: payload.tripId,
              status: 'active',
              lastLatitude: payload.latitude,
              lastLongitude: payload.longitude,
              lastSpeedKmh: payload.speed,
              lastAccuracyMeters: payload.accuracy,
              lastLocationAt: payload.timestamp,
              currentStopIndex: payload.progress?.currentStopIndex ?? 0,
              completedStopIndices: payload.progress?.completedStopIndices ?? [],
            },
            progress: payload.progress || item.progress,
            eta: payload.eta || item.eta,
          };
        })
      );
    };

    const handleTripChange = () => {
      loadAllData();
    };

    const handleAnnouncement = () => {
      loadAllData();
    };

    const handleAssignmentUpdated = async () => {
      await refreshUser();
      await loadAllData();
    };

    socket.on('bus:location', handleLocation);
    socket.on('trip:started', handleTripChange);
    socket.on('stop:reached', handleTripChange);
    socket.on('stop:departed', handleTripChange);
    socket.on('trip:progress', handleTripChange);
    socket.on('trip:updated', handleTripChange);
    socket.on('trip:ended', handleTripChange);
    socket.on('announcement:new', handleAnnouncement);
    socket.on('attendance:updated', handleTripChange);
    socket.on('driver:replacement-updated', handleTripChange);
    socket.on('driver:deleted', handleTripChange);
    socket.on('student:assignment-updated', handleAssignmentUpdated);

    return () => {
      socket.off('bus:location', handleLocation);
      socket.off('trip:started', handleTripChange);
      socket.off('stop:reached', handleTripChange);
      socket.off('stop:departed', handleTripChange);
      socket.off('trip:progress', handleTripChange);
      socket.off('trip:updated', handleTripChange);
      socket.off('trip:ended', handleTripChange);
      socket.off('announcement:new', handleAnnouncement);
      socket.off('attendance:updated', handleTripChange);
      socket.off('driver:replacement-updated', handleTripChange);
      socket.off('driver:deleted', handleTripChange);
      socket.off('student:assignment-updated', handleAssignmentUpdated);
    };
  }, [user?.assignedBus?._id, fleet, loadAllData, refreshUser]);

  const handleAttendanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttendanceMsg('');
    setAttendanceErr('');
    setSubmittingAttendance(true);
    try {
      await api.post('/attendance', attendanceForm);
      setAttendanceMsg('Late-bus attendance request sent to KEC Transport Admin!');
      setAttendanceForm((prev) => ({ ...prev, actualArrivalTime: '', description: '' }));
      loadAllData();
    } catch (err) {
      setAttendanceErr(extractErrorMessage(err, 'Failed to submit attendance request.'));
    } finally {
      setSubmittingAttendance(false);
    }
  };

  const markNotificationRead = async (id: string) => {
    await api.patch(`/announcements/notifications/${id}/read`);
    loadAllData();
  };

  const assignedBusSnapshot = fleet[0] || null;
  const activeTrackedBus = assignedBusSnapshot;
  const assignedRoute = assignedBusSnapshot?.route || routes[0] || null;
  const hasAssignedBus = Boolean(user?.assignedBus?._id || assignedBusSnapshot);

  const filteredSchedules = schedules.filter((s) =>
    scheduleShift === 'all' ? true : s.shift === scheduleShift
  );

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'tracking', label: 'Live Tracking', icon: <MapPin className="w-4 h-4" /> },
    { id: 'routes', label: 'Routes & Stops', icon: <RouteIcon className="w-4 h-4" /> },
    { id: 'schedules', label: 'Bus Schedules', icon: <CalendarClock className="w-4 h-4" /> },
    { id: 'attendance', label: 'Attendance Request', icon: <ClipboardCheck className="w-4 h-4" /> },
    {
      id: 'announcements',
      label: 'Announcements',
      icon: <Bell className="w-4 h-4" />,
      badgeCount: unreadCount,
    },
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ];

  const NoBusAssignedNotice = () => (
    <div className="nb-card bg-[#FFDF00] text-[#111111] p-6 text-center space-y-1">
      <div className="font-display font-extrabold text-lg">
        No bus has been assigned to you yet.
      </div>
      <p className="text-sm font-bold">Please contact the KEC Transport Department.</p>
    </div>
  );

  return (
    <DashboardLayout
      roleLabel="STUDENT"
      roleColorClass="bg-[#A2DCF3]"
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      unreadNotifications={unreadCount}
      onOpenAnnouncements={() => setActiveTab('announcements')}
    >
      {loading ? (
        <div className="nb-card bg-[#A2DCF3] text-[#111111] p-6 font-extrabold">
          Loading your KEC transport dashboard...
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="nb-card bg-[#A2DCF3] text-[#111111] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="nb-badge bg-[#FFDF00] text-xs px-2.5 py-0.5 mb-2">
                    WELCOME BACK
                  </span>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl tracking-tight">
                    Hello, {user?.name}
                  </h1>
                  <p className="text-sm font-bold mt-1">
                    {user?.rollNumber} • {user?.department} (Year {user?.year})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('tracking')}
                  className="nb-btn px-5 py-2.5 text-sm inline-flex items-center gap-2 self-start sm:self-center"
                >
                  <MapPin className="w-4 h-4" />
                  Track Bus Live
                </button>
              </div>

              {!hasAssignedBus && <NoBusAssignedNotice />}

              {/* Assigned Bus Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="nb-card-surface p-4">
                  <div className="text-xs font-extrabold uppercase opacity-70">Assigned Bus</div>
                  <div className="font-display font-extrabold text-xl mt-1">
                    {assignedBusSnapshot?.bus.busNumber || 'Not Assigned'}
                  </div>
                  <div className="text-xs font-semibold mt-1">
                    {assignedBusSnapshot?.bus.registrationNumber || 'Contact KEC Transport Department'}
                  </div>
                </div>

                <div className="nb-card-surface p-4">
                  <div className="text-xs font-extrabold uppercase opacity-70">Current Status</div>
                  <div className="mt-1.5">
                    <span
                      className={`nb-badge text-xs px-2.5 py-1 ${
                        assignedBusSnapshot?.trackingStatus === 'live'
                          ? 'bg-[#B9EFA5] text-[#111111]'
                          : assignedBusSnapshot?.trackingStatus === 'offline_stale'
                            ? 'bg-[#EF4444] text-white'
                            : assignedBusSnapshot?.trackingStatus === 'waiting_for_gps'
                              ? 'bg-[#D1D5DB] text-[#111111]'
                              : assignedBusSnapshot?.trackingStatus === 'needs_driver'
                                ? 'bg-[#FFA1AD] text-[#111111]'
                                : assignedBusSnapshot?.trackingStatus === 'completed'
                                  ? 'bg-[#B9EFA5] text-[#111111]'
                                  : 'bg-[#FFDF00] text-[#111111]'
                      }`}
                    >
                      {assignedBusSnapshot?.trackingStatus === 'live'
                        ? 'LIVE'
                        : assignedBusSnapshot?.trackingStatus === 'offline_stale'
                          ? 'GPS OFFLINE'
                          : assignedBusSnapshot?.trackingStatus === 'waiting_for_gps'
                            ? 'WAITING FOR GPS'
                            : assignedBusSnapshot?.trackingStatus === 'needs_driver'
                              ? 'NEEDS DRIVER'
                              : assignedBusSnapshot?.trackingStatus === 'completed'
                                ? 'COMPLETED'
                                : 'IDLE'}
                    </span>
                  </div>
                  <div className="text-xs font-semibold mt-2 truncate">
                    {assignedBusSnapshot?.route?.routeName || 'No route assigned'}
                  </div>
                </div>

                <div className="nb-card-surface p-4">
                  <div className="text-xs font-extrabold uppercase opacity-70">Next Stop</div>
                  <div className="font-display font-extrabold text-lg mt-1 leading-tight">
                    {assignedBusSnapshot?.progress.nextStop?.name ||
                      assignedBusSnapshot?.route?.stops?.[0]?.name ||
                      '—'}
                  </div>
                  <div className="text-xs font-semibold mt-1">
                    {assignedBusSnapshot?.progress.distanceToNextStopMeters != null
                      ? `${(assignedBusSnapshot.progress.distanceToNextStopMeters / 1000).toFixed(1)} km away`
                      : 'Awaiting trip start'}
                  </div>
                </div>

                <div className="nb-card-surface p-4">
                  <div className="text-xs font-extrabold uppercase opacity-70">Estimated Arrival</div>
                  <div className="font-display font-extrabold text-xl mt-1">
                    {assignedBusSnapshot?.eta.etaLabel || 'ETA unavailable'}
                  </div>
                  <div className="text-xs font-semibold mt-1">
                    {assignedBusSnapshot?.activeTrip?.lastLocationAt
                      ? `Updated ${new Date(assignedBusSnapshot.activeTrip.lastLocationAt).toLocaleTimeString()}`
                      : 'No live GPS signal yet'}
                  </div>
                </div>
              </div>

              {/* Dedicated Driver Details Card */}
              <div className="nb-card-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <h2 className="font-display font-extrabold text-xl flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5" />
                    Driver Details
                  </h2>
                  {driverDetails && (
                    <span
                      className={`nb-badge text-xs px-3 py-1 text-[#111111] ${
                        driverDetails.assignmentStatus === 'Temporary'
                          ? 'bg-[#FFDF00]'
                          : 'bg-[#B9EFA5]'
                      }`}
                    >
                      {driverDetails.assignmentStatus === 'Temporary'
                        ? 'Temporary Driver'
                        : 'Regular Driver'}
                    </span>
                  )}
                </div>

                {!driverDetails ? (
                  <p className="text-sm font-bold opacity-80">
                    Driver details are currently unavailable.
                  </p>
                ) : (
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex items-start sm:items-center gap-4">
                      {driverDetails.profilePhotoUrl ? (
                        <img
                          src={driverDetails.profilePhotoUrl}
                          alt={driverDetails.name}
                          className="w-16 h-16 rounded-xl object-cover border-[2.5px] border-[#111111] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-[#FFDF00] text-[#111111] border-[2.5px] border-[#111111] flex items-center justify-center font-display font-extrabold text-xl shrink-0">
                          {driverDetails.name
                            .split(' ')
                            .map((w) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2 text-sm">
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Driver Name
                          </div>
                          <div className="font-extrabold">{driverDetails.name}</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Contact Number
                          </div>
                          <div className="font-extrabold">
                            {driverDetails.phone || 'Unavailable'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Bus Number
                          </div>
                          <div className="font-extrabold">{driverDetails.busNumber}</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Route
                          </div>
                          <div className="font-extrabold">{driverDetails.routeName}</div>
                        </div>
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Driver Status
                          </div>
                          <div className="font-extrabold">
                            {driverDetails.assignmentStatus === 'Temporary'
                              ? 'Temporary Driver'
                              : 'Regular Driver'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-extrabold uppercase opacity-65">
                            Trip Status
                          </div>
                          <div className="font-extrabold">{driverDetails.tripStatus}</div>
                        </div>
                      </div>
                    </div>

                    {driverDetails.phone && (
                      <a
                        href={`tel:${driverDetails.phone.replace(/[^+\d]/g, '')}`}
                        className="nb-btn bg-[#B9EFA5] px-5 py-3 text-sm inline-flex items-center justify-center gap-2 shrink-0"
                      >
                        <Phone className="w-4 h-4" />
                        Call Driver
                      </a>
                    )}
                  </div>
                )}
              </div>

              {/* Recent Announcements */}
              <div className="nb-card-surface p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display font-extrabold text-xl">Recent Announcements</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('announcements')}
                    className="text-xs font-extrabold underline underline-offset-4"
                  >
                    View all
                  </button>
                </div>
                {announcements.length === 0 ? (
                  <p className="text-sm font-semibold opacity-75">No announcements yet.</p>
                ) : (
                  <div className="space-y-3">
                    {announcements.slice(0, 4).map((ann) => (
                      <div
                        key={ann._id}
                        className="border-2 border-[#111111] dark:border-[#FAFBF1] rounded-lg p-3.5 bg-[#FAFBF1] dark:bg-[#262626]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <span className="font-extrabold text-sm">{ann.title}</span>
                          <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[10px] px-2 py-0.5">
                            {ann.category.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-medium opacity-90">{ann.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: LIVE TRACKING */}
          {activeTab === 'tracking' && (
            <div className="space-y-5">
              <div className="nb-card-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h1 className="font-display font-extrabold text-2xl">Live Bus Tracking</h1>
                {activeTrackedBus && (
                  <span
                    className={`nb-badge text-xs px-3 py-1 text-[#111111] self-start sm:self-center ${
                      activeTrackedBus.trackingStatus === 'live'
                        ? 'bg-[#B9EFA5]'
                        : activeTrackedBus.trackingStatus === 'offline_stale'
                          ? 'bg-[#FFA1AD]'
                          : 'bg-[#FFDF00]'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    {activeTrackedBus.bus.busNumber} •{' '}
                    {activeTrackedBus.trackingStatus === 'live'
                      ? 'LIVE TRACKING'
                      : activeTrackedBus.trackingStatus === 'offline_stale'
                        ? 'GPS OFFLINE'
                        : activeTrackedBus.trackingStatus.toUpperCase()}
                  </span>
                )}
              </div>

              {!activeTrackedBus ? (
                <NoBusAssignedNotice />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <LiveBusMap
                      fleet={[activeTrackedBus]}
                      route={activeTrackedBus.route}
                      highlightedBusId={activeTrackedBus.bus._id}
                      currentStopIndex={activeTrackedBus.progress.currentStopIndex}
                      height="430px"
                    />
                    {activeTrackedBus.isGpsStale && activeTrackedBus.activeTrip && (
                      <div className="nb-card bg-[#FFA1AD] text-[#111111] p-3.5 text-xs font-extrabold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        GPS signal is stale (&gt;2 min old). Displaying last known bus position.
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="nb-card-surface p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="font-display font-extrabold text-lg">
                          Assigned Bus Details
                        </h2>
                        <span
                          className={`nb-badge text-[10px] px-2.5 py-0.5 text-[#111111] ${
                            activeTrackedBus.trackingStatus === 'live'
                              ? 'bg-[#B9EFA5]'
                              : 'bg-[#FFDF00]'
                          }`}
                        >
                          <Radio className="w-3 h-3" />
                          {activeTrackedBus.trackingStatus.replace('_', ' ')}
                        </span>
                      </div>

                      <div className="space-y-2 text-xs font-bold">
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Assigned Bus Number</span>
                          <span className="font-extrabold">{activeTrackedBus.bus.busNumber}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Route Name</span>
                          <span className="text-right">{activeTrackedBus.route?.routeName || '—'}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Driver Name</span>
                          <span>{activeTrackedBus.driver?.name || 'Unavailable'}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Driver Contact Number</span>
                          <span>{activeTrackedBus.driver?.phone || 'Unavailable'}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Current Trip Status</span>
                          <span>
                            {driverDetails?.tripStatus ||
                              (activeTrackedBus.activeTrip ? 'On Route' : 'Scheduled / Idle')}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Next Stop</span>
                          <span>{activeTrackedBus.progress.nextStop?.name || 'Destination Reached'}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Estimated Arrival Time</span>
                          <span className="font-extrabold">{activeTrackedBus.eta.etaLabel}</span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="opacity-70">Last Updated</span>
                          <span>
                            {activeTrackedBus.activeTrip?.lastLocationAt
                              ? new Date(activeTrackedBus.activeTrip.lastLocationAt).toLocaleTimeString()
                              : 'No GPS yet'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <BoardingPointCard
                      boardingPoint={user?.boardingPoint}
                      route={activeTrackedBus.route}
                      fleetItem={activeTrackedBus}
                    />
                    {activeTrackedBus.route && (
                      <RouteTimeline
                        route={activeTrackedBus.route}
                        fleetItem={activeTrackedBus}
                        boardingPoint={user?.boardingPoint}
                        shift={activeTrackedBus.activeTrip?.shift || 'morning'}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ROUTES & STOPS */}
          {activeTab === 'routes' && (
            <div className="space-y-5">
              <div className="nb-card-surface p-5 flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display font-extrabold text-2xl">Assigned Route & Stops</h1>
                {assignedRoute && (
                  <span className="nb-badge bg-[#FFDF00] text-[#111111] text-xs px-3 py-1">
                    {assignedRoute.routeCode}
                  </span>
                )}
              </div>

              {!assignedRoute ? (
                <NoBusAssignedNotice />
              ) : (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div className="nb-card-surface p-3.5">
                      <div className="text-[10px] font-extrabold uppercase opacity-70">Route Code</div>
                      <div className="font-display font-extrabold text-base mt-1">
                        {assignedRoute.routeCode}
                      </div>
                    </div>
                    <div className="nb-card-surface p-3.5 sm:col-span-2">
                      <div className="text-[10px] font-extrabold uppercase opacity-70">Route Name</div>
                      <div className="font-display font-extrabold text-base mt-1">
                        {assignedRoute.routeName}
                      </div>
                    </div>
                    <div className="nb-card-surface p-3.5">
                      <div className="text-[10px] font-extrabold uppercase opacity-70">Starting Point</div>
                      <div className="font-extrabold text-sm mt-1">{assignedRoute.origin}</div>
                    </div>
                    <div className="nb-card-surface p-3.5">
                      <div className="text-[10px] font-extrabold uppercase opacity-70">Destination</div>
                      <div className="font-extrabold text-sm mt-1">{assignedRoute.destination}</div>
                    </div>
                    <div className="nb-card-surface p-3.5">
                      <div className="text-[10px] font-extrabold uppercase opacity-70">
                        Stops / Distance / Time
                      </div>
                      <div className="font-extrabold text-xs mt-1">
                        {assignedRoute.stops.length} stops • {assignedRoute.distanceKm} km • ~
                        {assignedRoute.estimatedDurationMin} min
                      </div>
                    </div>
                  </div>

                  {user?.boardingPoint && (
                    <div className="nb-card bg-[#A2DCF3] text-[#111111] p-4 flex items-center justify-between gap-3">
                      <div className="text-xs font-extrabold uppercase">Your Boarding Point</div>
                      <div className="font-display font-extrabold text-base">
                        {user.boardingPoint}
                      </div>
                    </div>
                  )}

                  <LiveBusMap
                    fleet={activeTrackedBus ? [activeTrackedBus] : []}
                    route={assignedRoute}
                    highlightedBusId={activeTrackedBus?.bus._id || null}
                    currentStopIndex={activeTrackedBus?.progress.currentStopIndex || 0}
                    height="320px"
                  />

                  <div className="nb-card-surface p-5">
                    <h2 className="font-display font-extrabold text-xl mb-3">
                      Ordered Stop Timeline — {assignedRoute.routeName}
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead>
                          <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                            <th className="py-2 pr-3 font-extrabold">#</th>
                            <th className="py-2 pr-3 font-extrabold">Stop Name</th>
                            <th className="py-2 pr-3 font-extrabold">Morning Pickup</th>
                            <th className="py-2 font-extrabold">Evening Drop</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...assignedRoute.stops]
                            .sort((a, b) => a.order - b.order)
                            .map((stop, idx) => {
                              const isBoarding =
                                Boolean(user?.boardingPoint) &&
                                stop.name.toLowerCase() === user!.boardingPoint!.toLowerCase();
                              return (
                                <tr
                                  key={stop._id || idx}
                                  className={`border-b border-[#111111]/15 dark:border-[#FAFBF1]/15 ${
                                    isBoarding ? 'bg-[#FFDF00]/35' : ''
                                  }`}
                                >
                                  <td className="py-2.5 pr-3 font-extrabold">{idx + 1}</td>
                                  <td className="py-2.5 pr-3 font-bold">
                                    {stop.name}
                                    {isBoarding && (
                                      <span className="ml-2 nb-badge bg-[#FFDF00] text-[#111111] text-[9px] px-1.5 py-0">
                                        MY BOARDING POINT
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-3 font-semibold">
                                    {stop.morningTime || '—'}
                                  </td>
                                  <td className="py-2.5 font-semibold">{stop.eveningTime || '—'}</td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BUS SCHEDULES */}
          {activeTab === 'schedules' && (
            <div className="space-y-5">
              <div className="nb-card-surface p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display font-extrabold text-2xl">Bus Schedules</h1>
                  <p className="text-xs font-semibold opacity-75">
                    Morning and evening timings for your assigned bus.
                  </p>
                </div>
                <div className="flex gap-2">
                  {(['all', 'morning', 'evening'] as const).map((shift) => (
                    <button
                      key={shift}
                      type="button"
                      onClick={() => setScheduleShift(shift)}
                      className={`px-4 py-2 rounded-lg text-xs font-extrabold uppercase border-[2.5px] border-[#111111] ${
                        scheduleShift === shift
                          ? 'bg-[#FFDF00] text-[#111111] shadow-[3px_3px_0_#111111]'
                          : 'bg-white dark:bg-[#262626]'
                      }`}
                    >
                      {shift}
                    </button>
                  ))}
                </div>
              </div>

              {!hasAssignedBus ? (
                <NoBusAssignedNotice />
              ) : filteredSchedules.length === 0 ? (
                <div className="nb-card-surface p-6 text-sm font-bold opacity-80">
                  No active schedules found for your assigned bus.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredSchedules.map((sched) => (
                    <div key={sched._id} className="nb-card-surface p-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span
                          className={`nb-badge text-xs px-2.5 py-0.5 text-[#111111] ${
                            sched.shift === 'morning' ? 'bg-[#A2DCF3]' : 'bg-[#FFA1AD]'
                          }`}
                        >
                          {sched.shift} shift
                        </span>
                        <span className="font-display font-extrabold text-base">
                          {sched.bus?.busNumber}
                        </span>
                      </div>
                      <div className="font-extrabold text-lg">{sched.route?.routeName}</div>
                      <div className="text-xs font-bold space-y-1 opacity-90">
                        <div>
                          Origin: {sched.route?.origin} → {sched.route?.destination}
                        </div>
                        <div>
                          Departure: <span className="font-extrabold">{sched.departureTime}</span> •
                          Arrival: <span className="font-extrabold">{sched.arrivalTime}</span>
                        </div>
                        <div>
                          Bus Status:{' '}
                          <span className="uppercase font-extrabold">{sched.bus?.status}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ANNOUNCEMENTS & NOTIFICATIONS */}
          {activeTab === 'announcements' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="nb-card-surface p-5 space-y-4">
                <h2 className="font-display font-extrabold text-xl">Transport Announcements</h2>
                {announcements.map((ann) => (
                  <div
                    key={ann._id}
                    className="border-[2.5px] border-[#111111] dark:border-[#FAFBF1] rounded-lg p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-sm">{ann.title}</span>
                      <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[10px] px-2 py-0.5">
                        {ann.category.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-semibold opacity-90">{ann.message}</p>
                    <div className="text-[11px] opacity-70">
                      {ann.targetRoute ? `Route: ${ann.targetRoute.routeName}` : 'All KEC Routes'} •{' '}
                      {new Date(ann.publishedAt || ann.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>

              <div className="nb-card-surface p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-extrabold text-xl">
                    Notification History ({unreadCount} unread)
                  </h2>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead('all')}
                      className="nb-btn px-3 py-1.5 text-xs"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <p className="text-sm font-semibold opacity-75">No notifications yet.</p>
                ) : (
                  <div className="space-y-3">
                    {notifications.map((n) => (
                      <div
                        key={n._id}
                        className={`border-2 border-[#111111] rounded-lg p-3.5 ${
                          n.isRead
                            ? 'opacity-75 bg-transparent'
                            : 'bg-[#FFDF00]/30 dark:bg-[#FFDF00]/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-sm">{n.title}</span>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n._id)}
                              className="text-xs font-extrabold underline"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p className="text-xs font-semibold mt-1">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: PROFILE */}
          {activeTab === 'profile' && <ProfilePanel />}

          {/* TAB 5B: LATE-BUS ATTENDANCE REQUEST */}
          {activeTab === 'attendance' && (
            <div className="space-y-6">
              {!hasAssignedBus && <NoBusAssignedNotice />}
              {(eligibleIssues.incidents.length > 0 || eligibleIssues.delayedTrips.length > 0) && (
                <div className="nb-card bg-[#FFDF00] text-[#111111] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-display font-extrabold text-base">
                      Bus Issue / Delay Detected Today
                    </div>
                    <p className="text-xs font-bold mt-0.5">
                      {eligibleIssues.incidents[0]?.title ||
                        `Your bus trip recorded a ${eligibleIssues.delayedTrips[0]?.delayMinutes || 15} min delay.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setAttendanceForm((prev) => ({
                        ...prev,
                        reasonCategory: eligibleIssues.incidents[0] ? 'bus_breakdown' : 'bus_late',
                        delayMinutes: eligibleIssues.delayedTrips[0]?.delayMinutes || 20,
                        description:
                          eligibleIssues.incidents[0]?.title ||
                          'Bus arrived after college reporting time (08:30 AM) due to route delay.',
                      }))
                    }
                    className="nb-btn-white px-3.5 py-2 text-xs shrink-0"
                  >
                    Auto-Fill Issue Details
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="nb-card-surface p-6">
                  <h2 className="font-display font-extrabold text-xl mb-1">
                    Request Late-Bus Attendance
                  </h2>
                  <p className="text-xs font-semibold opacity-75 mb-4">
                    If your KEC bus had a breakdown or arrived after college reporting time
                    (08:30 AM), submit a request to the KEC Transport Office.
                  </p>

                  {attendanceErr && (
                    <div className="bg-[#FFA1AD] text-[#111111] border-2 border-[#111111] rounded-lg p-3 text-xs font-extrabold mb-3">
                      {attendanceErr}
                    </div>
                  )}
                  {attendanceMsg && (
                    <div className="bg-[#B9EFA5] text-[#111111] border-2 border-[#111111] rounded-lg p-3 text-xs font-extrabold mb-3">
                      {attendanceMsg}
                    </div>
                  )}

                  <form onSubmit={handleAttendanceSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-extrabold uppercase mb-1">
                        Assigned Bus
                      </label>
                      <input
                        type="text"
                        readOnly
                        value={
                          assignedBusSnapshot
                            ? `${assignedBusSnapshot.bus.busNumber} — ${assignedBusSnapshot.route?.routeName || 'Assigned Route'}`
                            : 'No bus assigned'
                        }
                        className="nb-input text-sm opacity-90"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-extrabold uppercase mb-1">Date</label>
                        <input
                          type="date"
                          required
                          value={attendanceForm.attendanceDate}
                          onChange={(e) =>
                            setAttendanceForm({ ...attendanceForm, attendanceDate: e.target.value })
                          }
                          className="nb-input text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-extrabold uppercase mb-1">
                          Reason
                        </label>
                        <select
                          value={attendanceForm.reasonCategory}
                          onChange={(e) =>
                            setAttendanceForm({
                              ...attendanceForm,
                              reasonCategory: e.target.value as AttendanceRequestItem['reasonCategory'],
                            })
                          }
                          className="nb-input text-sm"
                        >
                          <option value="bus_late">Bus Late After College Time</option>
                          <option value="bus_breakdown">Bus Breakdown / Issue</option>
                          <option value="traffic_delay">Traffic Delay</option>
                          <option value="route_issue">Route Obstruction</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-extrabold uppercase mb-1">
                          College Time
                        </label>
                        <input
                          type="text"
                          value={attendanceForm.collegeCutoffTime}
                          onChange={(e) =>
                            setAttendanceForm({
                              ...attendanceForm,
                              collegeCutoffTime: e.target.value,
                            })
                          }
                          className="nb-input text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold uppercase mb-1">
                          Arrival Time
                        </label>
                        <input
                          type="text"
                          placeholder="08:50 AM"
                          value={attendanceForm.actualArrivalTime}
                          onChange={(e) =>
                            setAttendanceForm({
                              ...attendanceForm,
                              actualArrivalTime: e.target.value,
                            })
                          }
                          className="nb-input text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold uppercase mb-1">
                          Delay (min)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={attendanceForm.delayMinutes}
                          onChange={(e) =>
                            setAttendanceForm({
                              ...attendanceForm,
                              delayMinutes: Number(e.target.value),
                            })
                          }
                          className="nb-input text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-extrabold uppercase mb-1">
                        Issue / Delay Details
                      </label>
                      <textarea
                        required
                        rows={3}
                        placeholder="Explain why the bus arrived late or the issue faced..."
                        value={attendanceForm.description}
                        onChange={(e) =>
                          setAttendanceForm({ ...attendanceForm, description: e.target.value })
                        }
                        className="nb-input text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingAttendance || !hasAssignedBus}
                      className="nb-btn w-full py-3 text-sm"
                    >
                      {submittingAttendance ? 'Sending to Admin...' : 'Submit Attendance Request to Admin'}
                    </button>
                  </form>
                </div>

                <div className="nb-card-surface p-6 space-y-4">
                  <h2 className="font-display font-extrabold text-xl">
                    My Attendance Requests ({attendanceRequests.length})
                  </h2>
                  {attendanceRequests.length === 0 ? (
                    <p className="text-sm font-semibold opacity-75">
                      No attendance requests submitted yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {attendanceRequests.map((req) => (
                        <div
                          key={req._id}
                          className="border-[2.5px] border-[#111111] rounded-lg p-3.5 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sm">
                              {req.attendanceDate} • {req.bus?.busNumber}
                            </span>
                            <span
                              className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                                req.status === 'approved'
                                  ? 'bg-[#B9EFA5]'
                                  : req.status === 'rejected'
                                    ? 'bg-[#FFA1AD]'
                                    : 'bg-[#FFDF00]'
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <div className="text-xs font-bold">
                            {req.reasonCategory.replace('_', ' ')} • Cutoff: {req.collegeCutoffTime}
                            {req.actualArrivalTime ? ` • Arrived: ${req.actualArrivalTime}` : ''}
                          </div>
                          <p className="text-xs opacity-85">{req.description}</p>
                          {req.adminRemarks && (
                            <div className="text-xs font-extrabold bg-[#FAFBF1] dark:bg-[#262626] p-2 rounded border border-[#111111]/30">
                              Admin Remarks: {req.adminRemarks}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
};
