import React, { useState } from 'react';
import { Plus, ArrowUp, ArrowDown, Trash2, Power, Edit3, RefreshCw } from 'lucide-react';
import { LiveBusMap } from '../../components/LiveBusMap';
import { api, extractErrorMessage } from '../../services/api';
import { Bus, BusRoute, FleetTrackingItem, UserSummary } from '../../types';

interface FleetMonitoringProps {
  fleet: FleetTrackingItem[];
  onRefresh: () => void;
}

function getFleetStatusMeta(item: FleetTrackingItem): { label: string; badgeClass: string } {
  if (!item.driver || item.trackingStatus === 'needs_driver') {
    return { label: 'NEEDS DRIVER', badgeClass: 'bg-[#FFA1AD] text-[#111111]' };
  }
  if (item.trackingStatus === 'live') {
    return { label: 'LIVE', badgeClass: 'bg-[#B9EFA5] text-[#111111]' };
  }
  if (item.trackingStatus === 'offline_stale') {
    return { label: 'GPS OFFLINE', badgeClass: 'bg-[#EF4444] text-white' };
  }
  if (item.trackingStatus === 'waiting_for_gps') {
    return { label: 'WAITING FOR GPS', badgeClass: 'bg-[#D1D5DB] text-[#111111]' };
  }
  if (item.trackingStatus === 'completed') {
    return { label: 'COMPLETED', badgeClass: 'bg-[#B9EFA5] text-[#111111]' };
  }
  if (item.trackingStatus === 'maintenance') {
    return { label: 'MAINTENANCE', badgeClass: 'bg-[#FFDF00] text-[#111111]' };
  }
  return { label: 'IDLE', badgeClass: 'bg-[#FFDF00] text-[#111111]' };
}

export const AdminLiveFleetPanel: React.FC<FleetMonitoringProps> = ({
  fleet,
  onRefresh,
}) => {
  return (
    <div className="space-y-5">
      <div className="nb-card bg-[#FFA1AD] text-[#111111] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display font-extrabold text-2xl">Live Fleet Monitoring</h2>
        <button type="button" onClick={onRefresh} className="nb-btn px-4 py-2 text-xs">
          Refresh Snapshot
        </button>
      </div>

      <LiveBusMap fleet={fleet} height="430px" />

      <div className="nb-card-surface p-5 overflow-x-auto">
        {fleet.length === 0 ? (
          <p className="text-sm font-semibold opacity-75">No operational buses found.</p>
        ) : (
          <table className="w-full text-sm text-left table-auto">
            <thead>
              <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                <th className="py-2 pr-4 font-extrabold">Bus</th>
                <th className="py-2 pr-4 font-extrabold">Route</th>
                <th className="py-2 pr-4 font-extrabold">Driver</th>
                <th className="py-2 pr-4 font-extrabold">Status</th>
                <th className="py-2 pr-4 font-extrabold">Next Stop</th>
                <th className="py-2 pr-4 font-extrabold">ETA</th>
                <th className="py-2 font-extrabold">Last Updated</th>
              </tr>
            </thead>
            <tbody>
              {fleet.map((item) => {
                const statusMeta = getFleetStatusMeta(item);
                return (
                  <tr
                    key={item.bus._id}
                    className="border-b border-[#111111]/15 dark:border-[#FAFBF1]/15"
                  >
                    <td className="py-3 pr-4 font-extrabold whitespace-nowrap">
                      {item.bus.busNumber}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      {item.route?.routeName || '—'}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{item.driver?.name || 'Unassigned'}</span>
                        {item.driverAssignmentStatus === 'Temporary' && (
                          <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[9px] px-1.5 py-0">
                            Temporary Driver
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={`nb-badge text-[10px] px-2.5 py-0.5 ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-bold">
                      {item.progress.nextStop?.name || '—'}
                    </td>
                    <td className="py-3 pr-4 font-extrabold whitespace-nowrap">
                      {item.eta.etaLabel}
                    </td>
                    <td className="py-3 text-xs font-semibold whitespace-nowrap">
                      {item.activeTrip?.lastLocationAt
                        ? new Date(item.activeTrip.lastLocationAt).toLocaleTimeString()
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

interface BusManagementProps {
  buses: Bus[];
  drivers: UserSummary[];
  routes: BusRoute[];
  onRefresh: () => void;
  setNotice: (msg: string, isErr?: boolean) => void;
  onOpenReplaceModal?: (busId: string) => void;
}

export const AdminBusManagementPanel: React.FC<BusManagementProps> = ({
  buses,
  drivers,
  routes,
  onRefresh,
  setNotice,
  onOpenReplaceModal,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    busNumber: '',
    registrationNumber: '',
    capacity: 52,
    modelName: 'Ashok Leyland Lynx',
    assignedDriver: '',
    assignedRoute: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        capacity: Number(form.capacity),
        assignedDriver: form.assignedDriver || null,
        assignedRoute: form.assignedRoute || null,
      };
      if (editingId) {
        await api.put(`/buses/${editingId}`, payload);
        setNotice('Bus updated successfully.');
      } else {
        await api.post('/buses', payload);
        setNotice('Bus added successfully.');
      }
      setEditingId(null);
      setForm({
        busNumber: '',
        registrationNumber: '',
        capacity: 52,
        modelName: 'Ashok Leyland Lynx',
        assignedDriver: '',
        assignedRoute: '',
      });
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleEdit = (bus: Bus) => {
    setEditingId(bus._id);
    setForm({
      busNumber: bus.busNumber,
      registrationNumber: bus.registrationNumber,
      capacity: bus.capacity,
      modelName: bus.modelName || 'Ashok Leyland Lynx',
      assignedDriver: bus.assignedDriver?._id || '',
      assignedRoute: bus.assignedRoute?._id || '',
    });
  };

  const toggleBusActive = async (busId: string) => {
    try {
      await api.patch(`/buses/${busId}/toggle-active`);
      setNotice('Bus status toggled.');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="nb-card-surface p-5">
        <h2 className="font-display font-extrabold text-xl mb-4">
          {editingId ? 'Edit Bus' : 'Add New Bus'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Bus Number (e.g. KEC-12)"
            value={form.busNumber}
            onChange={(e) => setForm({ ...form, busNumber: e.target.value })}
            className="nb-input text-sm"
          />
          <input
            type="text"
            required
            placeholder="Registration (e.g. TN 33 KEC 1212)"
            value={form.registrationNumber}
            onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            className="nb-input text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={10}
              max={100}
              required
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              placeholder="Model"
              value={form.modelName}
              onChange={(e) => setForm({ ...form, modelName: e.target.value })}
              className="nb-input text-sm"
            />
          </div>
          <select
            value={form.assignedDriver}
            onChange={(e) => setForm({ ...form, assignedDriver: e.target.value })}
            className="nb-input text-sm"
          >
            <option value="">-- Assign Driver (optional) --</option>
            {drivers.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name} ({d.driverId})
              </option>
            ))}
          </select>
          <select
            value={form.assignedRoute}
            onChange={(e) => setForm({ ...form, assignedRoute: e.target.value })}
            className="nb-input text-sm"
          >
            <option value="">-- Assign Route (optional) --</option>
            {routes.map((r) => (
              <option key={r._id} value={r._id}>
                {r.routeCode} — {r.routeName}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <button type="submit" className="nb-btn flex-1 py-2.5 text-sm inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" />
              {editingId ? 'Save Changes' : 'Add Bus'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="nb-btn-white px-3 py-2.5 text-sm"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="lg:col-span-2 nb-card-surface p-5 overflow-x-auto">
        <h2 className="font-display font-extrabold text-xl mb-4">KEC Bus Fleet ({buses.length})</h2>
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b-2 border-[#111111]">
              <th className="py-2 pr-3 font-extrabold">Bus #</th>
              <th className="py-2 pr-3 font-extrabold">Reg No</th>
              <th className="py-2 pr-3 font-extrabold">Driver</th>
              <th className="py-2 pr-3 font-extrabold">Route</th>
              <th className="py-2 pr-3 font-extrabold">State</th>
              <th className="py-2 font-extrabold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {buses.map((b) => (
              <tr key={b._id} className="border-b border-[#111111]/15">
                <td className="py-2.5 pr-3 font-extrabold">{b.busNumber}</td>
                <td className="py-2.5 pr-3 font-semibold">{b.registrationNumber}</td>
                <td className="py-2.5 pr-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{b.assignedDriver?.name || '—'}</span>
                    {(b.requiresDriverAssignment || !b.assignedDriver) && (
                      <span className="nb-badge bg-[#FFA1AD] text-[#111111] text-[9px] px-1.5 py-0">
                        Needs Driver
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-2.5 pr-3">{b.assignedRoute?.routeCode || '—'}</td>
                <td className="py-2.5 pr-3">
                  <span
                    className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                      b.isActive ? 'bg-[#B9EFA5]' : 'bg-[#FFA1AD]'
                    }`}
                  >
                    {b.isActive ? b.status : 'inactive'}
                  </span>
                </td>
                <td className="py-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEdit(b)}
                    className="nb-btn-white p-1.5"
                    title="Edit bus"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {onOpenReplaceModal && (
                    <button
                      type="button"
                      onClick={() => onOpenReplaceModal(b._id)}
                      className="nb-btn px-2 py-1 text-[11px] inline-flex items-center gap-1"
                      title="Replace Driver"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Replace Driver
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleBusActive(b._id)}
                    className="nb-btn-white p-1.5"
                    title="Toggle active"
                  >
                    <Power className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface RouteManagementProps {
  routes: BusRoute[];
  onRefresh: () => void;
  setNotice: (msg: string, isErr?: boolean) => void;
}

export const AdminRouteManagementPanel: React.FC<RouteManagementProps> = ({
  routes,
  onRefresh,
  setNotice,
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>(routes[0]?._id || '');
  const [routeForm, setRouteForm] = useState({
    routeCode: '',
    routeName: '',
    origin: '',
    distanceKm: 15,
    estimatedDurationMin: 30,
  });
  const [stopForm, setStopForm] = useState({
    name: '',
    latitude: '11.2742',
    longitude: '77.6070',
    morningTime: '08:00 AM',
    eveningTime: '04:50 PM',
  });

  const activeRoute = routes.find((r) => r._id === selectedRouteId) || routes[0] || null;

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/routes', {
        ...routeForm,
        distanceKm: Number(routeForm.distanceKm),
        estimatedDurationMin: Number(routeForm.estimatedDurationMin),
        stops: [],
      });
      setNotice(`Route ${res.data.route.routeCode} created.`);
      setRouteForm({
        routeCode: '',
        routeName: '',
        origin: '',
        distanceKm: 15,
        estimatedDurationMin: 30,
      });
      setSelectedRouteId(res.data.route._id);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleAddStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoute) return;
    try {
      await api.post(`/routes/${activeRoute._id}/stops`, {
        name: stopForm.name,
        latitude: Number(stopForm.latitude),
        longitude: Number(stopForm.longitude),
        morningTime: stopForm.morningTime,
        eveningTime: stopForm.eveningTime,
      });
      setNotice(`Stop "${stopForm.name}" added.`);
      setStopForm({ ...stopForm, name: '' });
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleMoveStop = async (idx: number, dir: -1 | 1) => {
    if (!activeRoute) return;
    const stops = [...activeRoute.stops].sort((a, b) => a.order - b.order);
    const target = idx + dir;
    if (target < 0 || target >= stops.length) return;
    [stops[idx], stops[target]] = [stops[target], stops[idx]];
    const stopIds = stops.map((s) => s._id!).filter(Boolean);
    await api.put(`/routes/${activeRoute._id}/stops/reorder`, { stopIds });
    onRefresh();
  };

  const handleRemoveStop = async (stopId: string) => {
    if (!activeRoute) return;
    await api.delete(`/routes/${activeRoute._id}/stops/${stopId}`);
    setNotice('Stop removed.');
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="nb-card-surface p-5 space-y-4">
          <h2 className="font-display font-extrabold text-xl">Create Route</h2>
          <form onSubmit={handleCreateRoute} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Route Code (e.g. KEC-R06)"
              value={routeForm.routeCode}
              onChange={(e) => setRouteForm({ ...routeForm, routeCode: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              required
              placeholder="Route Name (e.g. Kangayam to KEC)"
              value={routeForm.routeName}
              onChange={(e) => setRouteForm({ ...routeForm, routeName: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              required
              placeholder="Origin Town"
              value={routeForm.origin}
              onChange={(e) => setRouteForm({ ...routeForm, origin: e.target.value })}
              className="nb-input text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Distance (km)"
                value={routeForm.distanceKm}
                onChange={(e) => setRouteForm({ ...routeForm, distanceKm: Number(e.target.value) })}
                className="nb-input text-sm"
              />
              <input
                type="number"
                placeholder="Duration (min)"
                value={routeForm.estimatedDurationMin}
                onChange={(e) =>
                  setRouteForm({ ...routeForm, estimatedDurationMin: Number(e.target.value) })
                }
                className="nb-input text-sm"
              />
            </div>
            <button type="submit" className="nb-btn w-full py-2.5 text-sm">
              Create KEC Route
            </button>
          </form>

          <div className="pt-3 border-t-2 border-[#111111]/15">
            <label className="block text-xs font-extrabold uppercase mb-1">
              Select Route to Manage Stops
            </label>
            <select
              value={activeRoute?._id || ''}
              onChange={(e) => setSelectedRouteId(e.target.value)}
              className="nb-input text-sm"
            >
              {routes.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.routeCode} — {r.routeName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {activeRoute && (
          <div className="lg:col-span-2 space-y-5">
            <LiveBusMap route={activeRoute} height="300px" />

            <div className="nb-card-surface p-5 space-y-4">
              <h3 className="font-display font-extrabold text-lg">
                Manage Stops — {activeRoute.routeName}
              </h3>

              <form onSubmit={handleAddStop} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Stop Name"
                  value={stopForm.name}
                  onChange={(e) => setStopForm({ ...stopForm, name: e.target.value })}
                  className="nb-input text-xs sm:col-span-2"
                />
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Latitude"
                  value={stopForm.latitude}
                  onChange={(e) => setStopForm({ ...stopForm, latitude: e.target.value })}
                  className="nb-input text-xs"
                />
                <input
                  type="number"
                  step="any"
                  required
                  placeholder="Longitude"
                  value={stopForm.longitude}
                  onChange={(e) => setStopForm({ ...stopForm, longitude: e.target.value })}
                  className="nb-input text-xs"
                />
                <button type="submit" className="nb-btn text-xs py-2">
                  + Add Stop
                </button>
              </form>

              <div className="space-y-2">
                {[...activeRoute.stops]
                  .sort((a, b) => a.order - b.order)
                  .map((stop, idx) => (
                    <div
                      key={stop._id || idx}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-lg border-2 border-[#111111]"
                    >
                      <div className="text-xs">
                        <span className="font-extrabold">#{idx + 1} {stop.name}</span>{' '}
                        <span className="opacity-70">
                          ({stop.latitude.toFixed(4)}, {stop.longitude.toFixed(4)})
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveStop(idx, -1)}
                          className="nb-btn-white p-1"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveStop(idx, 1)}
                          className="nb-btn-white p-1"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        {stop._id && (
                          <button
                            type="button"
                            onClick={() => handleRemoveStop(stop._id!)}
                            className="nb-btn-white p-1 text-red-600"
                            title="Remove stop"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
