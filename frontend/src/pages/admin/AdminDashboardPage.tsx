import React, { useEffect, useState, useCallback } from 'react';
import {
  LayoutDashboard,
  Map,
  Bus as BusIcon,
  Route as RouteIcon,
  Users,
  GraduationCap,
  CalendarClock,
  AlertOctagon,
  FileBarChart2,
  User,
  ClipboardCheck,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { DashboardLayout, NavTab } from '../../layouts/DashboardLayout';
import { ProfilePanel } from '../../components/ProfilePanel';
import {
  AdminLiveFleetPanel,
  AdminBusManagementPanel,
  AdminRouteManagementPanel,
} from './AdminFleetAndBuses';
import {
  AdminDriverManagementPanel,
  AdminStudentManagementPanel,
  AdminScheduleAndTripPanel,
  AdminIncidentsAndAnnouncementsPanel,
  AdminReportsPanel,
  AdminAttendancePanel,
} from './AdminPeopleAndOps';
import { AdminBusFeesPanel } from './AdminBusFeesPanel';
import {
  AdminReplacementsPanel,
  ReplaceDriverModal,
} from './AdminReplacementsPanel';
import { api, extractErrorMessage } from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  AnnouncementItem,
  AttendanceRequestItem,
  Bus,
  BusActivityRow,
  BusRoute,
  DriverReplacementItem,
  FleetTrackingItem,
  IncidentItem,
  ScheduleItem,
  Trip,
  UserSummary,
} from '../../types';

interface AdminOverviewData {
  totalBuses: number;
  activeBuses: number;
  idleBuses: number;
  offlineBuses: number;
  totalDrivers: number;
  totalStudents: number;
  pendingStudents: number;
  totalRoutes: number;
  activeTrips: number;
  delayedBuses: number;
  unresolvedIncidents: number;
  pendingAttendanceRequests: number;
  recentBusActivity?: BusActivityRow[];
}

function sortBusActivity(rows: BusActivityRow[]) {
  return [...rows].sort((a, b) => {
    const diff =
      new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime();
    if (diff !== 0) return diff;
    return new Date(b.gpsOnAt).getTime() - new Date(a.gpsOnAt).getTime();
  });
}

export const AdminDashboardPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [fleet, setFleet] = useState<FleetTrackingItem[]>([]);
  const [buses, setBuses] = useState<Bus[]>([]);
  const [routes, setRoutes] = useState<BusRoute[]>([]);
  const [drivers, setDrivers] = useState<UserSummary[]>([]);
  const [students, setStudents] = useState<UserSummary[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [attendanceRequests, setAttendanceRequests] = useState<AttendanceRequestItem[]>([]);
  const [busActivity, setBusActivity] = useState<BusActivityRow[]>([]);
  const [replaceModalState, setReplaceModalState] = useState<{
    open: boolean;
    busId?: string;
    editing?: DriverReplacementItem | null;
  }>({ open: false });
  const [replacementRefreshSignal, setReplacementRefreshSignal] = useState(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [notice, setNoticeState] = useState<{ msg: string; isErr: boolean } | null>(null);

  const setNotice = useCallback((msg: string, isErr = false) => {
    setNoticeState({ msg, isErr });
    setTimeout(() => setNoticeState(null), 5000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [
        overviewRes,
        liveRes,
        busRes,
        routeRes,
        driverRes,
        studentRes,
        schedRes,
        tripRes,
        incRes,
        annRes,
        attRes,
        activityRes,
      ] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/tracking/live'),
        api.get('/buses'),
        api.get('/routes'),
        api.get('/drivers'),
        api.get('/students'),
        api.get('/schedules'),
        api.get('/trips'),
        api.get('/incidents'),
        api.get('/announcements?archived=false'),
        api.get('/attendance'),
        api.get('/admin/bus-activity'),
      ]);

      setOverview(overviewRes.data.overview);
      setFleet(liveRes.data.fleet || []);
      setBuses(busRes.data.buses || []);
      setRoutes(routeRes.data.routes || []);
      setDrivers(driverRes.data.drivers || []);
      setStudents(studentRes.data.students || []);
      setSchedules(schedRes.data.schedules || []);
      setTrips(tripRes.data.trips || []);
      setIncidents(incRes.data.incidents || []);
      setAnnouncements(annRes.data.announcements || []);
      setAttendanceRequests(attRes.data.requests || []);
      setBusActivity(sortBusActivity(activityRes.data.sessions || []));
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Failed to load admin data.'), true);
    } finally {
      setLoading(false);
    }
  }, [setNotice]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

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
              isSimulated: payload.isSimulated,
            },
            progress: payload.progress || item.progress,
            eta: payload.eta || item.eta,
          };
        })
      );
    };

    const handleRefreshEvent = () => loadAll();

    const handleBusActivity = (row: BusActivityRow) => {
      if (!row || !row.sessionId) return;
      setBusActivity((prev) => {
        const idx = prev.findIndex((item) => item.sessionId === row.sessionId);
        const next = idx >= 0 ? prev.map((item, i) => (i === idx ? row : item)) : [row, ...prev];
        return sortBusActivity(next).slice(0, 50);
      });
    };

    const handleReplacementUpdate = () => {
      setReplacementRefreshSignal((n) => n + 1);
      loadAll();
    };

    const handleReconnect = () => {
      api
        .get('/admin/bus-activity')
        .then((res) => setBusActivity(sortBusActivity(res.data.sessions || [])))
        .catch(() => {});
      loadAll();
    };

    socket.on('connect', handleReconnect);
    socket.on('bus:location', handleLocation);
    socket.on('bus:activity', handleBusActivity);
    socket.on('trip:started', handleRefreshEvent);
    socket.on('trip:updated', handleRefreshEvent);
    socket.on('trip:ended', handleRefreshEvent);
    socket.on('driver:deleted', handleReplacementUpdate);
    socket.on('driver:replacement-updated', handleReplacementUpdate);
    socket.on('incident:new', (data: any) => {
      setNotice(`Emergency Incident: ${data?.incident?.title || 'New driver alert'}`, true);
      loadAll();
    });
    socket.on('attendance:new', (data: any) => {
      setNotice(
        `New Late-Bus Attendance Request from ${data?.request?.student?.name || 'Student'}`
      );
      loadAll();
    });

    return () => {
      socket.off('connect', handleReconnect);
      socket.off('bus:location', handleLocation);
      socket.off('bus:activity', handleBusActivity);
      socket.off('trip:started', handleRefreshEvent);
      socket.off('trip:updated', handleRefreshEvent);
      socket.off('trip:ended', handleRefreshEvent);
      socket.off('driver:deleted', handleReplacementUpdate);
      socket.off('driver:replacement-updated', handleReplacementUpdate);
      socket.off('incident:new');
      socket.off('attendance:new');
    };
  }, [loadAll, setNotice]);

  const tabs: NavTab[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'fleet', label: 'Live Fleet', icon: <Map className="w-4 h-4" /> },
    { id: 'buses', label: 'Buses', icon: <BusIcon className="w-4 h-4" /> },
    { id: 'routes', label: 'Routes & Stops', icon: <RouteIcon className="w-4 h-4" /> },
    { id: 'drivers', label: 'Drivers', icon: <Users className="w-4 h-4" /> },
    { id: 'replacements', label: 'Driver Replacements', icon: <RefreshCw className="w-4 h-4" /> },
    {
      id: 'students',
      label: 'Students',
      icon: <GraduationCap className="w-4 h-4" />,
      badgeCount: overview?.pendingStudents || 0,
    },
    { id: 'bus-fees', label: 'Bus Fee Management', icon: <Receipt className="w-4 h-4" /> },
    { id: 'schedules', label: 'Schedules & Trips', icon: <CalendarClock className="w-4 h-4" /> },
    {
      id: 'incidents',
      label: 'Incidents & Alerts',
      icon: <AlertOctagon className="w-4 h-4" />,
      badgeCount: overview?.unresolvedIncidents || 0,
    },
    {
      id: 'attendance',
      label: 'Attendance',
      icon: <ClipboardCheck className="w-4 h-4" />,
      badgeCount: overview?.pendingAttendanceRequests || 0,
    },
    { id: 'reports', label: 'Reports', icon: <FileBarChart2 className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ];

  return (
    <DashboardLayout
      roleLabel="ADMIN"
      roleColorClass="bg-[#FFA1AD]"
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      unreadNotifications={overview?.unresolvedIncidents || 0}
      onOpenAnnouncements={() => setActiveTab('incidents')}
    >
      {notice && (
        <div
          className={`nb-card p-3.5 text-sm font-extrabold text-[#111111] ${
            notice.isErr ? 'bg-[#FFA1AD]' : 'bg-[#B9EFA5]'
          }`}
        >
          {notice.msg}
        </div>
      )}

      {loading ? (
        <div className="nb-card bg-[#FFA1AD] text-[#111111] p-6 font-extrabold">
          Loading KEC Transport Admin Console...
        </div>
      ) : (
        <>
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="nb-card bg-[#FFA1AD] text-[#111111] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="nb-badge bg-[#FFDF00] text-xs px-2.5 py-0.5 mb-2">
                    KEC TRANSPORT CONTROL CENTER
                  </span>
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
                    Kongu Engineering CampusBus Admin
                  </h1>
                  <p className="text-xs font-bold mt-1">
                    All metrics below are computed live from MongoDB.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('fleet')}
                  className="nb-btn px-5 py-2.5 text-sm"
                >
                  Open Live Fleet Map
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Total Buses', value: overview.totalBuses, bg: 'bg-[#FFDF00]' },
                  { label: 'Active Buses', value: overview.activeBuses, bg: 'bg-[#B9EFA5]' },
                  { label: 'Idle Buses', value: overview.idleBuses, bg: 'bg-[#A2DCF3]' },
                  { label: 'Offline / Stale', value: overview.offlineBuses, bg: 'bg-[#FFA1AD]' },
                  { label: 'Total Routes', value: overview.totalRoutes, bg: 'bg-white dark:bg-[#1F1F1F]' },
                  { label: 'Total Drivers', value: overview.totalDrivers, bg: 'bg-white dark:bg-[#1F1F1F]' },
                  { label: 'Approved Students', value: overview.totalStudents, bg: 'bg-white dark:bg-[#1F1F1F]' },
                  { label: 'Active Trips', value: overview.activeTrips, bg: 'bg-[#B9EFA5]' },
                  { label: 'Delayed Buses', value: overview.delayedBuses, bg: 'bg-[#FFDF00]' },
                  { label: 'Unresolved Incidents', value: overview.unresolvedIncidents, bg: 'bg-[#FFA1AD]' },
                  { label: 'Pending Attendance', value: overview.pendingAttendanceRequests || 0, bg: 'bg-[#A2DCF3]' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`nb-card p-4 ${stat.bg} ${
                      stat.bg.includes('white') ? 'text-[#111111] dark:text-[#FAFBF1]' : 'text-[#111111]'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold uppercase opacity-80">
                      {stat.label}
                    </div>
                    <div className="font-display font-extrabold text-3xl mt-1">{stat.value}</div>
                  </div>
                ))}
              </div>

              <div className="nb-card-surface p-5">
                <h2 className="font-display font-extrabold text-xl mb-3">Recent Bus Activity</h2>
                {busActivity.length === 0 ? (
                  <p className="text-sm opacity-75">No recent bus activity</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                          <th className="py-2 pr-3 font-extrabold">Bus Number</th>
                          <th className="py-2 pr-3 font-extrabold">Driver Name</th>
                          <th className="py-2 pr-3 font-extrabold">Route Name</th>
                          <th className="py-2 pr-3 font-extrabold">Date</th>
                          <th className="py-2 pr-3 font-extrabold">GPS ON Time</th>
                          <th className="py-2 pr-3 font-extrabold">GPS OFF Time</th>
                          <th className="py-2 font-extrabold">Trip Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {busActivity.map((row) => {
                          const statusStyles =
                            row.status === 'Running'
                              ? { badge: 'bg-[#B9EFA5]', dot: 'bg-[#16A34A]' }
                              : row.status === 'Stopped'
                                ? { badge: 'bg-[#FFA1AD]', dot: 'bg-[#DC2626]' }
                                : { badge: 'bg-[#FFDF00]', dot: 'bg-[#D97706]' };
                          return (
                            <tr
                              key={row.sessionId}
                              className="border-b border-[#111111]/15 dark:border-[#FAFBF1]/15"
                            >
                              <td className="py-2.5 pr-3 font-extrabold">{row.busNumber}</td>
                              <td className="py-2.5 pr-3 font-bold">{row.driverName}</td>
                              <td className="py-2.5 pr-3 font-semibold">{row.routeName}</td>
                              <td className="py-2.5 pr-3 font-semibold">{row.date}</td>
                              <td className="py-2.5 pr-3 font-extrabold">{row.gpsOnTime}</td>
                              <td className="py-2.5 pr-3 font-extrabold">
                                {row.gpsOffTime || '—'}
                              </td>
                              <td className="py-2.5">
                                <span
                                  className={`nb-badge text-[10px] px-2.5 py-0.5 text-[#111111] ${statusStyles.badge}`}
                                >
                                  <span
                                    className={`w-2 h-2 rounded-full ${statusStyles.dot} inline-block`}
                                  />
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'fleet' && (
            <AdminLiveFleetPanel fleet={fleet} onRefresh={loadAll} setNotice={setNotice} />
          )}
          {activeTab === 'buses' && (
            <AdminBusManagementPanel
              buses={buses}
              drivers={drivers}
              routes={routes}
              onRefresh={loadAll}
              setNotice={setNotice}
              onOpenReplaceModal={(busId) =>
                setReplaceModalState({ open: true, busId, editing: null })
              }
            />
          )}
          {activeTab === 'routes' && (
            <AdminRouteManagementPanel
              routes={routes}
              onRefresh={loadAll}
              setNotice={setNotice}
            />
          )}
          {activeTab === 'drivers' && (
            <AdminDriverManagementPanel
              drivers={drivers}
              buses={buses}
              routes={routes}
              onRefresh={loadAll}
              setNotice={setNotice}
              onOpenReplaceModal={(busId) =>
                setReplaceModalState({ open: true, busId, editing: null })
              }
            />
          )}
          {activeTab === 'replacements' && (
            <AdminReplacementsPanel
              buses={buses}
              drivers={drivers}
              routes={routes}
              onOpenReplaceModal={(busId, editing) =>
                setReplaceModalState({ open: true, busId, editing: editing || null })
              }
              setNotice={setNotice}
              refreshSignal={replacementRefreshSignal}
            />
          )}
          {activeTab === 'students' && (
            <AdminStudentManagementPanel
              students={students}
              buses={buses}
              routes={routes}
              onRefresh={loadAll}
              setNotice={setNotice}
            />
          )}
          {activeTab === 'bus-fees' && (
            <AdminBusFeesPanel students={students} setNotice={setNotice} />
          )}
          {activeTab === 'schedules' && (
            <AdminScheduleAndTripPanel
              schedules={schedules}
              trips={trips}
              buses={buses}
              routes={routes}
              drivers={drivers}
              onRefresh={loadAll}
              setNotice={setNotice}
            />
          )}
          {activeTab === 'incidents' && (
            <AdminIncidentsAndAnnouncementsPanel
              incidents={incidents}
              announcements={announcements}
              routes={routes}
              onRefresh={loadAll}
              setNotice={setNotice}
            />
          )}
          {activeTab === 'attendance' && (
            <AdminAttendancePanel
              requests={attendanceRequests}
              onRefresh={loadAll}
              setNotice={setNotice}
            />
          )}
          {activeTab === 'reports' && <AdminReportsPanel />}
          {activeTab === 'profile' && <ProfilePanel />}
        </>
      )}

      {replaceModalState.open && (
        <ReplaceDriverModal
          buses={buses}
          drivers={drivers}
          routes={routes}
          initialBusId={replaceModalState.busId}
          editingReplacement={replaceModalState.editing || null}
          onClose={() => setReplaceModalState({ open: false })}
          onSaved={() => {
            setReplacementRefreshSignal((n) => n + 1);
            loadAll();
          }}
          setNotice={setNotice}
        />
      )}
    </DashboardLayout>
  );
};
