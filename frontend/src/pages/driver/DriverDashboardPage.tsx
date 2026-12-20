import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  LayoutDashboard,
  Bus as BusIcon,
  Navigation,
  AlertOctagon,
  Bell,
  History,
  User,
  Play,
  Square,
  CheckCircle2,
  LocateFixed,
  LocateOff,
} from 'lucide-react';
import { DashboardLayout, NavTab } from '../../layouts/DashboardLayout';
import { ProfilePanel } from '../../components/ProfilePanel';
import { api, extractErrorMessage } from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  AnnouncementItem,
  Bus,
  BusRoute,
  DriverReplacementItem,
  ScheduleItem,
  Trip,
} from '../../types';
import { useAuth } from '../../context/AuthContext';

type GpsState =
  | 'idle'
  | 'watching'
  | 'permission_denied'
  | 'unavailable'
  | 'network_error'
  | 'inaccurate';

export const DriverDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('trip');
  const [assignedBus, setAssignedBus] = useState<Bus | null>(null);
  const [assignedRoute, setAssignedRoute] = useState<BusRoute | null>(null);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [recentTrips, setRecentTrips] = useState<Trip[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [temporaryAssignments, setTemporaryAssignments] = useState<DriverReplacementItem[]>([]);
  const [coveredShifts, setCoveredShifts] = useState<DriverReplacementItem[]>([]);
  const [todayIST, setTodayIST] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [shift, setShift] = useState<'morning' | 'evening'>('morning');
  const [actionMsg, setActionMsg] = useState<string>('');
  const [actionErr, setActionErr] = useState<string>('');

  // GPS state
  const watchIdRef = useRef<number | null>(null);
  const lastCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const [gpsSharing, setGpsSharing] = useState<boolean>(false);
  const [gpsState, setGpsState] = useState<GpsState>('idle');
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string>('');
  const [lastGpsInfo, setLastGpsInfo] = useState<{
    lat: number;
    lng: number;
    accuracy: number | null;
    speed: number | null;
    time: string;
  } | null>(null);

  // Incident form
  const [incidentForm, setIncidentForm] = useState({
    type: 'traffic_delay',
    title: '',
    description: '',
  });
  const [submittingIncident, setSubmittingIncident] = useState(false);

  const loadDriverDashboard = useCallback(async () => {
    try {
      const res = await api.get('/drivers/dashboard');
      const d = res.data.dashboard;
      setAssignedBus(d.assignedBus);
      setAssignedRoute(d.assignedRoute);
      setActiveTrip(d.activeTrip);
      setSchedules(d.schedules || []);
      setRecentTrips(d.recentTrips || []);
      setAnnouncements(d.announcements || []);
      setTemporaryAssignments(d.temporaryAssignments || []);
      setCoveredShifts(d.coveredShifts || []);
      setTodayIST(d.todayIST || '');
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDriverDashboard();
  }, [loadDriverDashboard]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const handleRefresh = () => loadDriverDashboard();
    socket.on('driver:replacement-updated', handleRefresh);
    socket.on('trip:updated', handleRefresh);
    return () => {
      socket.off('driver:replacement-updated', handleRefresh);
      socket.off('trip:updated', handleRefresh);
    };
  }, [loadDriverDashboard]);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setGpsSharing(false);
    setGpsState('idle');
  }, []);

  const handleConfirmStopGps = async () => {
    stopGpsWatch();
    if (!activeTrip) return;
    try {
      await api.post('/tracking/gps/stop', {
        tripId: activeTrip._id,
        busId: activeTrip.bus?._id || activeTrip.bus,
      });
      setActionMsg('GPS sharing stopped and session closed.');
    } catch (err) {
      setActionErr(extractErrorMessage(err, 'Failed to record GPS stop on server.'));
    }
  };

  // Automatically stop GPS tracking on unmount / logout or when trip is no longer active
  useEffect(() => {
    if (!activeTrip || activeTrip.status !== 'active') {
      stopGpsWatch();
    }
  }, [activeTrip, stopGpsWatch]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const sendGpsCoordinate = async (
    trip: Trip,
    latitude: number,
    longitude: number,
    accuracy: number | null,
    speedMs: number | null,
    heading: number | null
  ) => {
    const speedKmh = typeof speedMs === 'number' && speedMs >= 0 ? speedMs * 3.6 : null;
    try {
      await api.post('/tracking/gps', {
        tripId: trip._id,
        busId: trip.bus._id || trip.bus,
        latitude,
        longitude,
        accuracy,
        speed: speedKmh,
        heading,
      });
      lastCoordsRef.current = { lat: latitude, lng: longitude };
      setLastGpsInfo({
        lat: latitude,
        lng: longitude,
        accuracy,
        speed: speedKmh,
        time: new Date().toLocaleTimeString(),
      });
      setGpsState(accuracy && accuracy > 500 ? 'inaccurate' : 'watching');
      setGpsErrorMsg('');
    } catch (err) {
      setGpsState('network_error');
      setGpsErrorMsg(extractErrorMessage(err, 'Failed to transmit GPS update to server.'));
    }
  };

  const startGpsWatch = () => {
    if (!activeTrip) {
      setActionErr('Please start your trip before sharing live GPS.');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsState('unavailable');
      setGpsErrorMsg('Browser Geolocation API is unavailable on this device.');
      return;
    }

    setGpsErrorMsg('');
    setGpsSharing(true);
    setGpsState('watching');

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed, heading } = pos.coords;
        sendGpsCoordinate(activeTrip, latitude, longitude, accuracy, speed, heading);
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setGpsState('permission_denied');
          setGpsErrorMsg('Location permission denied. Enable GPS access in browser settings.');
          setGpsSharing(false);
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          setGpsState('unavailable');
          setGpsErrorMsg('GPS position unavailable. Move to an area with clear sky signal.');
        } else {
          setGpsState('unavailable');
          setGpsErrorMsg(geoErr.message || 'GPS timeout occurred.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  };

  const handleStartTrip = async (overrideBusId?: string, overrideShift?: 'morning' | 'evening') => {
    setActionErr('');
    setActionMsg('');
    try {
      const res = await api.post('/trips/start', {
        shift: overrideShift || shift,
        ...(overrideBusId ? { busId: overrideBusId } : {}),
      });
      setActiveTrip(res.data.trip);
      setActionMsg('Trip started! You can now activate GPS sharing.');
      loadDriverDashboard();
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    }
  };

  const handleEndTrip = async () => {
    if (!activeTrip) return;
    setActionErr('');
    setActionMsg('');
    try {
      stopGpsWatch();
      await api.post(`/trips/${activeTrip._id}/end`);
      setActiveTrip(null);
      setActionMsg('Trip ended and GPS sharing stopped automatically.');
      loadDriverDashboard();
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    }
  };

  const handleConfirmStop = async (stopIndex: number) => {
    if (!activeTrip) return;
    setActionErr('');
    try {
      const res = await api.post(`/trips/${activeTrip._id}/confirm-stop`, { stopIndex });
      setActiveTrip(res.data.trip);
      setActionMsg('Stop arrival confirmed!');
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    }
  };

  const handleConditionChange = async (condition: 'on_time' | 'delayed' | 'breakdown') => {
    if (!activeTrip) return;
    try {
      const res = await api.patch(`/trips/${activeTrip._id}/status`, {
        tripCondition: condition,
        delayMinutes: condition === 'delayed' ? 15 : 0,
      });
      setActiveTrip(res.data.trip);
      setActionMsg(`Trip status updated to ${condition.replace('_', ' ')}.`);
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    }
  };

  const handleReportIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingIncident(true);
    setActionErr('');
    setActionMsg('');
    try {
      await api.post('/incidents', {
        ...incidentForm,
        tripId: activeTrip?._id || null,
        latitude: lastCoordsRef.current?.lat ?? null,
        longitude: lastCoordsRef.current?.lng ?? null,
      });
      setActionMsg('Emergency / incident report sent directly to KEC Transport Admin.');
      setIncidentForm({ type: 'traffic_delay', title: '', description: '' });
    } catch (err) {
      setActionErr(extractErrorMessage(err));
    } finally {
      setSubmittingIncident(false);
    }
  };

  const currentBus = activeTrip?.bus || assignedBus;
  const currentRoute = activeTrip?.route || assignedRoute;
  const stops = [...(currentRoute?.stops || [])].sort((a, b) => a.order - b.order);
  const completedIndices = activeTrip?.completedStopIndices || [];
  const currentStopIdx = activeTrip?.currentStopIndex ?? 0;

  const isCoveredForSelectedShift = coveredShifts.some(
    (c) => c.shift === 'full_day' || c.shift === shift
  );

  const tabs: NavTab[] = [
    { id: 'trip', label: 'Trip & GPS', icon: <Navigation className="w-4 h-4" /> },
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'bus', label: 'My Bus', icon: <BusIcon className="w-4 h-4" /> },
    { id: 'emergency', label: 'Report Incident', icon: <AlertOctagon className="w-4 h-4" /> },
    { id: 'announcements', label: 'Announcements', icon: <Bell className="w-4 h-4" /> },
    { id: 'history', label: 'Trip History', icon: <History className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  ];

  return (
    <DashboardLayout
      roleLabel="DRIVER"
      roleColorClass="bg-[#B9EFA5]"
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
    >
      {actionErr && (
        <div className="nb-card bg-[#FFA1AD] text-[#111111] p-4 font-extrabold text-sm">
          {actionErr}
        </div>
      )}
      {actionMsg && (
        <div className="nb-card bg-[#B9EFA5] text-[#111111] p-4 font-extrabold text-sm">
          {actionMsg}
        </div>
      )}

      {loading ? (
        <div className="nb-card bg-[#B9EFA5] text-[#111111] p-6 font-extrabold">
          Loading Driver Console...
        </div>
      ) : (
        <>
          {/* MOBILE-FIRST TRIP & GPS MANAGEMENT */}
          {activeTab === 'trip' && (
            <div className="space-y-6">
              {coveredShifts.length > 0 && (
                <div className="nb-card bg-[#FFDF00] text-[#111111] p-4 space-y-1">
                  <div className="font-display font-extrabold text-sm uppercase">
                    Shift Temporarily Covered
                  </div>
                  {coveredShifts.map((c) => (
                    <p key={c._id} className="text-xs font-bold">
                      Bus {c.busId?.busNumber} ({c.shift.replace('_', ' ')} shift) is temporarily
                      assigned to {c.replacementDriverId?.name} ({c.startDate} to {c.endDate}).
                    </p>
                  ))}
                </div>
              )}

              {temporaryAssignments.length > 0 && (
                <div className="nb-card bg-[#A2DCF3] text-[#111111] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display font-extrabold text-lg">
                      Temporary Replacement Assignments
                    </h2>
                    <span className="nb-badge bg-[#FFDF00] text-[#111111] text-xs px-2.5 py-0.5">
                      Temporary Driver
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {temporaryAssignments.map((rep) => {
                      const isActiveToday =
                        Boolean(todayIST) &&
                        rep.startDate <= todayIST &&
                        rep.endDate >= todayIST;
                      const defaultRepShift =
                        rep.shift === 'evening' ? 'evening' : 'morning';
                      return (
                        <div
                          key={rep._id}
                          className="p-3.5 rounded-xl border-[2.5px] border-[#111111] bg-white space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-extrabold text-base">
                              {rep.busId?.busNumber}
                            </span>
                            <span className="nb-badge bg-[#B9EFA5] text-[10px] px-2 py-0.5">
                              {rep.status} • {rep.shift.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-xs font-bold">
                            Route: {rep.routeId?.routeName || 'Assigned Route'}
                          </div>
                          <div className="text-xs font-semibold opacity-80">
                            Dates: {rep.startDate} to {rep.endDate} (IST)
                          </div>
                          {isActiveToday && !activeTrip && (
                            <div className="flex gap-2 pt-1">
                              {(rep.shift === 'full_day'
                                ? (['morning', 'evening'] as const)
                                : ([defaultRepShift] as const)
                              ).map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => handleStartTrip(rep.busId._id, s)}
                                  className="nb-btn px-3 py-2 text-xs inline-flex items-center gap-1.5"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  Start {s} Trip
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="nb-card bg-[#B9EFA5] text-[#111111] p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="nb-badge bg-[#FFDF00] text-xs px-2.5 py-0.5">
                        {currentBus?.busNumber || 'NO BUS ASSIGNED'}
                      </span>
                      {activeTrip?.replacement && (
                        <span className="nb-badge bg-[#A2DCF3] text-xs px-2.5 py-0.5">
                          Temporary Driver
                        </span>
                      )}
                    </div>
                    <h1 className="font-display font-extrabold text-2xl sm:text-3xl">
                      {currentRoute?.routeName || 'No Route Assigned'}
                    </h1>
                    <p className="text-sm font-bold mt-1">
                      Driver: {user?.name} ({user?.driverId})
                    </p>
                  </div>

                  {!activeTrip ? (
                    <div className="flex flex-col sm:flex-row gap-3">
                      <select
                        value={shift}
                        onChange={(e) => setShift(e.target.value as 'morning' | 'evening')}
                        className="nb-input w-full sm:w-36 font-extrabold"
                      >
                        <option value="morning">Morning</option>
                        <option value="evening">Evening</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleStartTrip()}
                        disabled={!assignedBus || !assignedRoute || isCoveredForSelectedShift}
                        className="nb-btn px-6 py-4 text-base inline-flex items-center justify-center gap-2"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        START TRIP
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleEndTrip}
                      className="nb-btn bg-[#FFA1AD] px-6 py-4 text-base inline-flex items-center justify-center gap-2"
                    >
                      <Square className="w-5 h-5 fill-current" />
                      END TRIP
                    </button>
                  )}
                </div>
              </div>

              {/* Large GPS Sharing Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="nb-card-surface p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-extrabold text-xl">Live GPS Sharing</h2>
                    <span
                      className={`nb-badge text-xs px-3 py-1 text-[#111111] ${
                        gpsSharing ? 'bg-[#B9EFA5]' : 'bg-[#FFDF00]'
                      }`}
                    >
                      {gpsSharing ? 'GPS ACTIVE' : 'GPS OFF'}
                    </span>
                  </div>

                  {gpsErrorMsg && (
                    <div className="bg-[#FFA1AD] text-[#111111] border-2 border-[#111111] rounded-lg p-3 text-xs font-extrabold">
                      {gpsErrorMsg}
                    </div>
                  )}

                  {!gpsSharing ? (
                    <button
                      type="button"
                      disabled={!activeTrip}
                      onClick={startGpsWatch}
                      className="nb-btn w-full py-5 text-lg flex items-center justify-center gap-2.5"
                    >
                      <LocateFixed className="w-6 h-6" />
                      START GPS SHARING
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleConfirmStopGps}
                      className="nb-btn bg-[#FFA1AD] w-full py-5 text-lg flex items-center justify-center gap-2.5"
                    >
                      <LocateOff className="w-6 h-6" />
                      STOP GPS SHARING
                    </button>
                  )}

                  <div className="text-xs font-bold space-y-1.5 pt-2 border-t-2 border-[#111111]/15">
                    <div>
                      Status: <span className="uppercase">{gpsState.replace('_', ' ')}</span>
                    </div>
                    {lastGpsInfo ? (
                      <>
                        <div>
                          Coordinates: {lastGpsInfo.lat.toFixed(5)}, {lastGpsInfo.lng.toFixed(5)}
                        </div>
                        <div>
                          Accuracy: {lastGpsInfo.accuracy ? `${Math.round(lastGpsInfo.accuracy)} m` : '—'} •
                          Speed: {lastGpsInfo.speed != null ? `${lastGpsInfo.speed.toFixed(1)} km/h` : '—'}
                        </div>
                        <div>Last Sent: {lastGpsInfo.time}</div>
                      </>
                    ) : (
                      <div className="opacity-75">
                        Keep screen unlocked before driving. HTTPS is required on mobile browsers
                        for Geolocation API, and mobile OSes pause background tabs when locked.
                      </div>
                    )}
                  </div>
                </div>

                {/* Trip Status Quick Controls */}
                <div className="nb-card-surface p-6 space-y-4">
                  <h2 className="font-display font-extrabold text-xl">Trip Status</h2>
                  <p className="text-xs font-semibold opacity-75">
                    One-tap status updates — set before moving.
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    {(['on_time', 'delayed', 'breakdown'] as const).map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        disabled={!activeTrip}
                        onClick={() => handleConditionChange(cond)}
                        className={`py-4 px-2 rounded-lg border-[3px] border-[#111111] font-extrabold text-xs uppercase transition-all ${
                          activeTrip?.tripCondition === cond
                            ? 'bg-[#FFDF00] text-[#111111] shadow-[4px_4px_0_#111111]'
                            : 'bg-white dark:bg-[#262626]'
                        }`}
                      >
                        {cond.replace('_', ' ')}
                      </button>
                    ))}
                  </div>

                  {activeTrip && (
                    <div className="pt-2 space-y-2">
                      <div className="text-xs font-extrabold uppercase opacity-75">
                        Current / Next Stop
                      </div>
                      <div className="p-3.5 rounded-lg border-[2.5px] border-[#111111] bg-[#A2DCF3] text-[#111111] flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold">Next Stop</div>
                          <div className="font-display font-extrabold text-lg">
                            {stops[currentStopIdx]?.name || 'Final Stop Reached'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConfirmStop(currentStopIdx)}
                          className="nb-btn px-4 py-3 text-xs shrink-0"
                        >
                          Confirm Arrival
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Ordered Stops Checklist */}
              {stops.length > 0 && (
                <div className="nb-card-surface p-5">
                  <h2 className="font-display font-extrabold text-xl mb-3">
                    Route Stops ({completedIndices.length}/{stops.length} completed)
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {stops.map((stop, idx) => {
                      const done = completedIndices.includes(idx);
                      return (
                        <div
                          key={stop._id || idx}
                          className={`p-3.5 rounded-lg border-[2.5px] border-[#111111] flex items-center justify-between gap-2 ${
                            done
                              ? 'bg-[#B9EFA5] text-[#111111]'
                              : idx === currentStopIdx
                                ? 'bg-[#FFDF00] text-[#111111]'
                                : 'bg-white dark:bg-[#262626]'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-extrabold">Stop {idx + 1}</div>
                            <div className="font-extrabold text-sm">{stop.name}</div>
                            <div className="text-[11px] font-semibold">
                              {stop.morningTime} / {stop.eveningTime}
                            </div>
                          </div>
                          {done ? (
                            <CheckCircle2 className="w-5 h-5 shrink-0" />
                          ) : (
                            activeTrip && (
                              <button
                                type="button"
                                onClick={() => handleConfirmStop(idx)}
                                className="nb-btn-white px-2.5 py-1.5 text-xs"
                              >
                                Arrived
                              </button>
                            )
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="nb-card-surface p-6 space-y-3">
                <h2 className="font-display font-extrabold text-xl">Today&apos;s Assignment</h2>
                <div className="text-sm font-bold space-y-2">
                  <div>Driver: {user?.name} ({user?.driverId})</div>
                  <div>Bus: {assignedBus?.busNumber || 'Unassigned'}</div>
                  <div>Route: {assignedRoute?.routeName || 'Unassigned'}</div>
                  <div>Active Trip: {activeTrip ? `Running (${activeTrip.shift})` : 'None'}</div>
                </div>
              </div>
              <div className="nb-card-surface p-6 space-y-3">
                <h2 className="font-display font-extrabold text-xl">Today&apos;s Schedules</h2>
                {schedules.length === 0 ? (
                  <p className="text-sm opacity-75">No schedules assigned.</p>
                ) : (
                  schedules.map((s) => (
                    <div
                      key={s._id}
                      className="p-3 rounded-lg border-2 border-[#111111] flex justify-between text-xs font-extrabold"
                    >
                      <span>
                        {s.shift.toUpperCase()} — {s.route?.routeName}
                      </span>
                      <span>
                        {s.departureTime} → {s.arrivalTime}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === 'bus' && (
            <div className="nb-card-surface p-6 space-y-4">
              <h2 className="font-display font-extrabold text-2xl">My Assigned Bus</h2>
              {assignedBus ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                  <div className="p-4 border-2 border-[#111111] rounded-lg bg-[#FFDF00] text-[#111111]">
                    <div className="text-xs font-extrabold uppercase">Bus Number</div>
                    <div className="font-display font-extrabold text-xl mt-1">
                      {assignedBus.busNumber}
                    </div>
                  </div>
                  <div className="p-4 border-2 border-[#111111] rounded-lg">
                    <div className="text-xs font-extrabold uppercase opacity-70">Registration</div>
                    <div className="font-extrabold text-lg mt-1">
                      {assignedBus.registrationNumber}
                    </div>
                  </div>
                  <div className="p-4 border-2 border-[#111111] rounded-lg">
                    <div className="text-xs font-extrabold uppercase opacity-70">Seating Capacity</div>
                    <div className="font-extrabold text-lg mt-1">{assignedBus.capacity} Seats</div>
                  </div>
                  <div className="p-4 border-2 border-[#111111] rounded-lg">
                    <div className="text-xs font-extrabold uppercase opacity-70">Assigned Route</div>
                    <div className="font-extrabold text-base mt-1">
                      {assignedRoute?.routeName || '—'}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="font-bold">No bus assigned yet. Contact KEC Transport Admin.</p>
              )}
            </div>
          )}

          {activeTab === 'emergency' && (
            <div className="nb-card-surface p-6 max-w-2xl">
              <h2 className="font-display font-extrabold text-2xl mb-1">
                Emergency & Incident Reporting
              </h2>
              <p className="text-xs font-semibold opacity-75 mb-4">
                Reports go directly to the KEC Transport Administrator dashboard.
              </p>
              <form onSubmit={handleReportIncident} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">
                    Incident Category
                  </label>
                  <select
                    value={incidentForm.type}
                    onChange={(e) => setIncidentForm({ ...incidentForm, type: e.target.value })}
                    className="nb-input"
                  >
                    <option value="breakdown">Vehicle Breakdown</option>
                    <option value="traffic_delay">Traffic Delay</option>
                    <option value="accident">Accident</option>
                    <option value="medical_emergency">Medical Emergency</option>
                    <option value="route_obstruction">Route Obstruction</option>
                    <option value="other">Other Incident</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">Short Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Heavy traffic block at Nasiyanur"
                    value={incidentForm.title}
                    onChange={(e) => setIncidentForm({ ...incidentForm, title: e.target.value })}
                    className="nb-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold uppercase mb-1">
                    Details / Assistance Needed
                  </label>
                  <textarea
                    required
                    rows={4}
                    placeholder="Describe the situation and whether a backup bus or medical help is needed..."
                    value={incidentForm.description}
                    onChange={(e) =>
                      setIncidentForm({ ...incidentForm, description: e.target.value })
                    }
                    className="nb-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingIncident}
                  className="nb-btn bg-[#FFA1AD] w-full py-4 text-base"
                >
                  {submittingIncident ? 'Sending Report...' : 'SEND INCIDENT REPORT TO ADMIN'}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'announcements' && (
            <div className="nb-card-surface p-6 space-y-4">
              <h2 className="font-display font-extrabold text-xl">KEC Transport Announcements</h2>
              {announcements.map((a) => (
                <div
                  key={a._id}
                  className="border-2 border-[#111111] rounded-lg p-4 space-y-1"
                >
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold">{a.title}</span>
                    <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[10px] px-2 py-0.5">
                      {a.category.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-xs font-semibold">{a.message}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="nb-card-surface p-6">
              <h2 className="font-display font-extrabold text-xl mb-4">My Trip History</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b-2 border-[#111111]">
                      <th className="py-2 pr-3 font-extrabold">Date</th>
                      <th className="py-2 pr-3 font-extrabold">Route</th>
                      <th className="py-2 pr-3 font-extrabold">Shift</th>
                      <th className="py-2 pr-3 font-extrabold">Status</th>
                      <th className="py-2 font-extrabold">Condition</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTrips.map((t) => (
                      <tr key={t._id} className="border-b border-[#111111]/15">
                        <td className="py-2.5 pr-3 font-semibold">
                          {new Date(t.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 pr-3 font-bold">{t.route?.routeName}</td>
                        <td className="py-2.5 pr-3 uppercase font-bold text-xs">{t.shift}</td>
                        <td className="py-2.5 pr-3 uppercase font-extrabold text-xs">{t.status}</td>
                        <td className="py-2.5 uppercase font-bold text-xs">{t.tripCondition}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'profile' && <ProfilePanel />}
        </>
      )}
    </DashboardLayout>
  );
};
