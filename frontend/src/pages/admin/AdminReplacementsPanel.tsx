import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, UserCheck, X, Edit3, Ban } from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { Bus, BusRoute, DriverReplacementItem, UserSummary } from '../../types';

function getTodayIstDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

interface ReplaceDriverModalProps {
  buses: Bus[];
  drivers: UserSummary[];
  routes: BusRoute[];
  initialBusId?: string;
  editingReplacement?: DriverReplacementItem | null;
  onClose: () => void;
  onSaved: () => void;
  setNotice: (msg: string, isErr?: boolean) => void;
}

export const ReplaceDriverModal: React.FC<ReplaceDriverModalProps> = ({
  buses,
  drivers,
  routes,
  initialBusId = '',
  editingReplacement = null,
  onClose,
  onSaved,
  setNotice,
}) => {
  const todayIst = getTodayIstDate();
  const [busId, setBusId] = useState(
    editingReplacement?.busId?._id || initialBusId || buses[0]?._id || ''
  );
  const selectedBus = buses.find((b) => b._id === busId) || null;
  const [routeId, setRouteId] = useState(
    editingReplacement?.routeId?._id || selectedBus?.assignedRoute?._id || ''
  );
  const [replacementDriverId, setReplacementDriverId] = useState(
    editingReplacement?.replacementDriverId?._id || ''
  );
  const [replacementDate, setReplacementDate] = useState(
    editingReplacement?.startDate || todayIst
  );
  const [startDate, setStartDate] = useState(editingReplacement?.startDate || todayIst);
  const [endDate, setEndDate] = useState(editingReplacement?.endDate || todayIst);
  const [shift, setShift] = useState<'morning' | 'evening' | 'full_day'>(
    editingReplacement?.shift || 'full_day'
  );
  const [reason, setReason] = useState<DriverReplacementItem['reason']>(
    editingReplacement?.reason || 'Driver leave'
  );
  const [reasonNotes, setReasonNotes] = useState(editingReplacement?.reasonNotes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editingReplacement && selectedBus?.assignedRoute?._id) {
      setRouteId(selectedBus.assignedRoute._id);
    }
  }, [selectedBus, editingReplacement]);

  const regularDriverName =
    selectedBus?.assignedDriver?.name ||
    editingReplacement?.originalDriverId?.name ||
    'Unassigned';

  const eligibleReplacementDrivers = drivers.filter(
    (d) =>
      d.isActive &&
      !d.deletedAt &&
      String(d._id) !== String(selectedBus?.assignedDriver?._id || '')
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        busId,
        routeId: routeId || selectedBus?.assignedRoute?._id || undefined,
        replacementDriverId,
        startDate,
        endDate,
        shift,
        reason,
        reasonNotes,
      };

      if (editingReplacement) {
        await api.put(`/replacements/${editingReplacement._id}`, payload);
        setNotice('Temporary driver replacement updated.');
      } else {
        await api.post('/replacements', payload);
        setNotice('Temporary driver replacement confirmed and dashboards notified.');
      }
      onSaved();
      onClose();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="nb-card-surface p-6 w-full max-w-lg max-h-[92vh] overflow-y-auto space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-extrabold text-xl flex items-center gap-2">
            <RefreshCw className="w-5 h-5" />
            {editingReplacement ? 'Modify Driver Replacement' : 'Replace Driver'}
          </h3>
          <button type="button" onClick={onClose} className="nb-btn-white p-1.5">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Bus Number
              </label>
              <select
                required
                value={busId}
                onChange={(e) => setBusId(e.target.value)}
                className="nb-input text-sm"
              >
                <option value="">-- Select Bus --</option>
                {buses
                  .filter((b) => b.isActive)
                  .map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.busNumber}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Route Name
              </label>
              <select
                required
                value={routeId}
                onChange={(e) => setRouteId(e.target.value)}
                className="nb-input text-sm"
              >
                <option value="">-- Select Route --</option>
                {routes.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.routeCode} — {r.routeName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Regular Driver Name
              </label>
              <input
                type="text"
                readOnly
                value={regularDriverName}
                className="nb-input text-sm opacity-80"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Replacement Driver
              </label>
              <select
                required
                value={replacementDriverId}
                onChange={(e) => setReplacementDriverId(e.target.value)}
                className="nb-input text-sm"
              >
                <option value="">-- Select Replacement Driver --</option>
                {eligibleReplacementDrivers.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name} ({d.driverId})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Replacement Date
              </label>
              <input
                type="date"
                value={replacementDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setReplacementDate(val);
                  setStartDate(val);
                  if (endDate < val) setEndDate(val);
                }}
                className="nb-input text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Start Date (IST)
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="nb-input text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                End Date (IST)
              </label>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="nb-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">Shift</label>
              <select
                value={shift}
                onChange={(e) =>
                  setShift(e.target.value as 'morning' | 'evening' | 'full_day')
                }
                className="nb-input text-sm"
              >
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
                <option value="full_day">Full Day</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase mb-1">
                Reason for Replacement
              </label>
              <select
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value as DriverReplacementItem['reason'])
                }
                className="nb-input text-sm"
              >
                <option value="Driver leave">Driver leave</option>
                <option value="Medical leave">Medical leave</option>
                <option value="Emergency">Emergency</option>
                <option value="Personal reasons">Personal reasons</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold uppercase mb-1">
              Internal Notes (Admin only — hidden from students)
            </label>
            <textarea
              rows={2}
              placeholder="Optional internal remarks..."
              value={reasonNotes}
              onChange={(e) => setReasonNotes(e.target.value)}
              className="nb-input text-sm"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="nb-btn-white flex-1 py-2.5 text-sm"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="nb-btn flex-1 py-2.5 text-sm">
              {saving ? 'Saving...' : 'Confirm Replacement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AdminReplacementsPanelProps {
  buses: Bus[];
  drivers: UserSummary[];
  routes: BusRoute[];
  onOpenReplaceModal: (busId?: string, editing?: DriverReplacementItem | null) => void;
  setNotice: (msg: string, isErr?: boolean) => void;
  refreshSignal: number;
}

export const AdminReplacementsPanel: React.FC<AdminReplacementsPanelProps> = ({
  onOpenReplaceModal,
  setNotice,
  refreshSignal,
}) => {
  const [replacements, setReplacements] = useState<DriverReplacementItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadReplacements = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await api.get(`/replacements?${params.toString()}`);
      setReplacements(res.data.replacements || []);
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Failed to load driver replacements.'), true);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, setNotice]);

  useEffect(() => {
    loadReplacements();
  }, [loadReplacements, refreshSignal]);

  const handleCancel = async (id: string) => {
    try {
      await api.patch(`/replacements/${id}/cancel`);
      setNotice('Driver replacement cancelled.');
      loadReplacements();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="nb-card bg-[#A2DCF3] text-[#111111] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-extrabold text-2xl flex items-center gap-2">
            <UserCheck className="w-6 h-6" />
            Temporary Driver Replacements
          </h2>
          <p className="text-xs font-bold mt-1">
            Assign temporary drivers by date and shift (Asia/Kolkata) without altering regular bus
            ownership or historical trip records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenReplaceModal()}
          className="nb-btn px-4 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Replace Driver
        </button>
      </div>

      <div className="nb-card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display font-extrabold text-lg">
            Replacement History ({replacements.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {(['all', 'Active', 'Scheduled', 'Completed', 'Cancelled'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold border-2 border-[#111111] ${
                  statusFilter === s
                    ? 'bg-[#FFDF00] text-[#111111]'
                    : 'bg-white dark:bg-[#262626]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="text-sm font-bold">Loading replacements...</p>
        ) : replacements.length === 0 ? (
          <p className="text-sm font-semibold opacity-75">
            No temporary driver replacements found.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b-2 border-[#111111] dark:border-[#FAFBF1]">
                  <th className="py-2 pr-3 font-extrabold">Bus / Route</th>
                  <th className="py-2 pr-3 font-extrabold">Regular Driver</th>
                  <th className="py-2 pr-3 font-extrabold">Replacement Driver</th>
                  <th className="py-2 pr-3 font-extrabold">Dates & Shift (IST)</th>
                  <th className="py-2 pr-3 font-extrabold">Reason</th>
                  <th className="py-2 pr-3 font-extrabold">Status</th>
                  <th className="py-2 font-extrabold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {replacements.map((rep) => (
                  <tr
                    key={rep._id}
                    className="border-b border-[#111111]/15 dark:border-[#FAFBF1]/15"
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-extrabold">{rep.busId?.busNumber || '—'}</div>
                      <div className="opacity-75">{rep.routeId?.routeName || '—'}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-bold">
                      {rep.originalDriverId?.name || 'Unassigned'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-extrabold flex items-center gap-1.5">
                        <span>{rep.replacementDriverId?.name || '—'}</span>
                        <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[9px] px-1.5 py-0">
                          Temporary Driver
                        </span>
                      </div>
                      <div className="opacity-75">{rep.replacementDriverId?.phone}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-bold">
                      <div>
                        {rep.startDate} → {rep.endDate}
                      </div>
                      <div className="uppercase text-[10px] opacity-75">
                        {rep.shift.replace('_', ' ')}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold">{rep.reason}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                          rep.status === 'Active'
                            ? 'bg-[#B9EFA5]'
                            : rep.status === 'Scheduled'
                              ? 'bg-[#FFDF00]'
                              : rep.status === 'Cancelled'
                                ? 'bg-[#FFA1AD]'
                                : 'bg-[#A2DCF3]'
                        }`}
                      >
                        {rep.status}
                      </span>
                      {rep.reassignmentRequired && (
                        <div className="text-[10px] text-red-600 font-extrabold mt-1">
                          Reassignment Required
                        </div>
                      )}
                    </td>
                    <td className="py-2.5">
                      {(rep.status === 'Active' || rep.status === 'Scheduled') && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenReplaceModal(rep.busId?._id, rep)}
                            className="nb-btn-white p-1.5"
                            title="Modify Replacement"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancel(rep._id)}
                            className="nb-btn-white p-1.5 text-red-600"
                            title="Cancel Replacement"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
