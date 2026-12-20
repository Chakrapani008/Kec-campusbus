import React, { useState } from 'react';
import {
  Check,
  X,
  Download,
  UserPlus,
  Archive,
  Send,
  History,
  Power,
  Eye,
  Edit3,
  Trash2,
  RefreshCw,
  ArrowRightLeft,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { api, extractErrorMessage } from '../../services/api';
import {
  AnnouncementItem,
  AttendanceRequestItem,
  Bus,
  BusRoute,
  IncidentItem,
  ScheduleItem,
  Trip,
  UserSummary,
} from '../../types';

interface SharedProps {
  onRefresh: () => void;
  setNotice: (msg: string, isErr?: boolean) => void;
}

/* 1. DRIVER MANAGEMENT */
export const AdminDriverManagementPanel: React.FC<
  SharedProps & {
    drivers: UserSummary[];
    buses: Bus[];
    routes: BusRoute[];
    onOpenReplaceModal?: (busId?: string) => void;
  }
> = ({ drivers, buses, routes, onRefresh, setNotice, onOpenReplaceModal }) => {
  const [form, setForm] = useState({
    name: '',
    email: '',
    driverId: '',
    phone: '',
    licenseNumber: '',
    password: '',
    assignedBus: '',
    assignedRoute: '',
  });
  const [historyDriver, setHistoryDriver] = useState<UserSummary | null>(null);
  const [driverTrips, setDriverTrips] = useState<Trip[]>([]);
  const [viewingDriver, setViewingDriver] = useState<UserSummary | null>(null);
  const [editingDriver, setEditingDriver] = useState<UserSummary | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    licenseNumber: '',
    assignedBus: '',
    assignedRoute: '',
    profilePhotoUrl: '',
  });
  const [deletingDriver, setDeletingDriver] = useState<UserSummary | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/drivers', {
        ...form,
        assignedBus: form.assignedBus || null,
        assignedRoute: form.assignedRoute || null,
      });
      setNotice('Driver account created.');
      setForm({
        name: '',
        email: '',
        driverId: '',
        phone: '',
        licenseNumber: '',
        password: '',
        assignedBus: '',
        assignedRoute: '',
      });
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const viewDetails = async (driver: UserSummary) => {
    try {
      const res = await api.get(`/drivers/${driver._id}`);
      setViewingDriver(res.data.driver || driver);
    } catch {
      setViewingDriver(driver);
    }
  };

  const openEditDriver = (driver: UserSummary) => {
    setEditingDriver(driver);
    setEditForm({
      name: driver.name || '',
      phone: driver.phone || '',
      licenseNumber: driver.licenseNumber || '',
      assignedBus: driver.assignedBus?._id || '',
      assignedRoute: driver.assignedRoute?._id || '',
      profilePhotoUrl: driver.profilePhotoUrl || '',
    });
  };

  const handleUpdateDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDriver) return;
    try {
      await api.put(`/drivers/${editingDriver._id}`, {
        name: editForm.name,
        phone: editForm.phone,
        licenseNumber: editForm.licenseNumber,
        assignedBus: editForm.assignedBus || null,
        assignedRoute: editForm.assignedRoute || null,
        profilePhotoUrl: editForm.profilePhotoUrl || '',
      });
      setNotice('Driver details updated.');
      setEditingDriver(null);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const viewTrips = async (driver: UserSummary) => {
    setHistoryDriver(driver);
    const res = await api.get(`/drivers/${driver._id}/trips`);
    setDriverTrips(res.data.trips || []);
  };

  const toggleActive = async (id: string) => {
    try {
      await api.patch(`/drivers/${id}/toggle-active`);
      setNotice('Driver active status updated.');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleConfirmDeleteDriver = async () => {
    if (!deletingDriver) return;
    setDeletingBusy(true);
    try {
      const res = await api.delete(`/drivers/${deletingDriver._id}`);
      setNotice(res.data.message || 'Driver deleted safely.');
      setDeletingDriver(null);
      if (viewingDriver?._id === deletingDriver._id) setViewingDriver(null);
      if (historyDriver?._id === deletingDriver._id) setHistoryDriver(null);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="nb-card-surface p-5">
          <h2 className="font-display font-extrabold text-xl mb-4 flex items-center gap-2">
            <UserPlus className="w-5 h-5" />
            Create Driver Account
          </h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Driver Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              required
              placeholder="Driver ID (e.g. KEC-DRV-06)"
              value={form.driverId}
              onChange={(e) => setForm({ ...form, driverId: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email (e.g. driver6@kongu.edu)"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              required
              placeholder="Phone Number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="text"
              required
              placeholder="Driving License Number"
              value={form.licenseNumber}
              onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
              className="nb-input text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              placeholder="Initial Password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="nb-input text-sm"
            />
            <select
              value={form.assignedBus}
              onChange={(e) => setForm({ ...form, assignedBus: e.target.value })}
              className="nb-input text-sm"
            >
              <option value="">-- Assign Bus (optional) --</option>
              {buses.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.busNumber}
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
            <button type="submit" className="nb-btn w-full py-2.5 text-sm">
              Create Driver
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 nb-card-surface p-5 overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display font-extrabold text-xl">
              Driver Roster ({drivers.length})
            </h2>
            {onOpenReplaceModal && (
              <button
                type="button"
                onClick={() => onOpenReplaceModal()}
                className="nb-btn px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Replace Driver
              </button>
            )}
          </div>
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b-2 border-[#111111]">
                <th className="py-2 pr-3 font-extrabold">Driver</th>
                <th className="py-2 pr-3 font-extrabold">ID</th>
                <th className="py-2 pr-3 font-extrabold">Bus</th>
                <th className="py-2 pr-3 font-extrabold">Status</th>
                <th className="py-2 font-extrabold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {drivers.map((d) => (
                <tr key={d._id} className="border-b border-[#111111]/15">
                  <td className="py-2.5 pr-3">
                    <div className="font-extrabold">{d.name}</div>
                    <div className="text-xs opacity-75">{d.phone}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-bold">{d.driverId}</td>
                  <td className="py-2.5 pr-3 font-bold">{d.assignedBus?.busNumber || '—'}</td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                        d.isActive ? 'bg-[#B9EFA5]' : 'bg-[#FFA1AD]'
                      }`}
                    >
                      {d.isActive ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => viewDetails(d)}
                        className="nb-btn-white px-2 py-1 text-xs inline-flex items-center gap-1"
                        title="View Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View Details
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditDriver(d)}
                        className="nb-btn-white px-2 py-1 text-xs inline-flex items-center gap-1"
                        title="Edit Driver"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Driver
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(d._id)}
                        className="nb-btn-white px-2 py-1 text-xs inline-flex items-center gap-1"
                        title={d.isActive ? 'Deactivate' : 'Activate'}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {d.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => viewTrips(d)}
                        className="nb-btn-white px-2 py-1 text-xs inline-flex items-center gap-1"
                        title="Trip History"
                      >
                        <History className="w-3.5 h-3.5" />
                        Trip History
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingDriver(d)}
                        className="px-2.5 py-1 text-xs font-extrabold rounded-[8px] border-[2.5px] border-[#111111] shadow-[2px_3px_0_#111111] bg-[#EF4444] text-white inline-flex items-center gap-1 hover:opacity-95"
                        title="Delete Driver"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Driver
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Details Modal */}
      {viewingDriver && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Driver Details — {viewingDriver.name}
              </h3>
              <button
                type="button"
                onClick={() => setViewingDriver(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs font-bold">
              <div>Driver ID: {viewingDriver.driverId}</div>
              <div>Email: {viewingDriver.email}</div>
              <div>Phone: {viewingDriver.phone || '—'}</div>
              <div>License Number: {viewingDriver.licenseNumber || '—'}</div>
              <div>Assigned Bus: {viewingDriver.assignedBus?.busNumber || 'Unassigned'}</div>
              <div>Assigned Route: {viewingDriver.assignedRoute?.routeName || 'Unassigned'}</div>
              <div>Status: {viewingDriver.isActive ? 'Active' : 'Inactive'}</div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Driver Modal */}
      {editingDriver && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Edit Driver — {editingDriver.driverId}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDriver(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateDriver} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Driver Name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="text"
                required
                placeholder="Phone"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="text"
                required
                placeholder="License Number"
                value={editForm.licenseNumber}
                onChange={(e) => setEditForm({ ...editForm, licenseNumber: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="text"
                placeholder="Profile Photo URL (optional)"
                value={editForm.profilePhotoUrl}
                onChange={(e) => setEditForm({ ...editForm, profilePhotoUrl: e.target.value })}
                className="nb-input text-sm"
              />
              <select
                value={editForm.assignedBus}
                onChange={(e) => setEditForm({ ...editForm, assignedBus: e.target.value })}
                className="nb-input text-sm"
              >
                <option value="">-- Unassigned Bus --</option>
                {buses.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.busNumber}
                  </option>
                ))}
              </select>
              <select
                value={editForm.assignedRoute}
                onChange={(e) => setEditForm({ ...editForm, assignedRoute: e.target.value })}
                className="nb-input text-sm"
              >
                <option value="">-- Unassigned Route --</option>
                {routes.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.routeCode} — {r.routeName}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingDriver(null)}
                  className="nb-btn-white flex-1 py-2 text-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="nb-btn flex-1 py-2 text-sm">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Driver Confirmation Dialog */}
      {deletingDriver && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center gap-2 text-red-600">
              <Trash2 className="w-5 h-5" />
              <h3 className="font-display font-extrabold text-lg">
                Delete Driver — {deletingDriver.name}
              </h3>
            </div>
            <p className="text-sm font-bold leading-relaxed">
              Are you sure you want to delete this driver? The driver will lose access to the
              system and will be removed from active assignments.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingDriver(null)}
                className="nb-btn-white flex-1 py-2.5 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={handleConfirmDeleteDriver}
                className="flex-1 py-2.5 text-sm font-extrabold rounded-[8px] border-[3px] border-[#111111] shadow-[3px_4px_0_#111111] bg-[#EF4444] text-white"
              >
                {deletingBusy ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {historyDriver && (
        <div className="nb-card-surface p-5">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-display font-extrabold text-lg">
              Trip History — {historyDriver.name} ({historyDriver.driverId})
            </h3>
            <button
              type="button"
              onClick={() => setHistoryDriver(null)}
              className="nb-btn-white px-3 py-1 text-xs"
            >
              Close
            </button>
          </div>
          {driverTrips.length === 0 ? (
            <p className="text-sm opacity-75">No trips recorded for this driver.</p>
          ) : (
            <div className="space-y-2 text-xs font-bold">
              {driverTrips.map((t) => (
                <div
                  key={t._id}
                  className="p-2.5 border-2 border-[#111111] rounded-lg flex justify-between"
                >
                  <span>
                    {new Date(t.createdAt).toLocaleString()} — {t.route?.routeName} (
                    {t.bus?.busNumber})
                  </span>
                  <span className="uppercase">{t.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* 2. STUDENT MANAGEMENT */
export const AdminStudentManagementPanel: React.FC<
  SharedProps & { students: UserSummary[]; buses: Bus[]; routes: BusRoute[] }
> = ({ students, buses, routes, onRefresh, setNotice }) => {
  const [search, setSearch] = useState('');

  const filtered = students.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      (s.rollNumber || '').toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.department || '').toLowerCase().includes(q)
    );
  });

  const handleApproval = async (id: string, approvalStatus: 'approved' | 'rejected') => {
    try {
      await api.patch(`/students/${id}/approval`, { approvalStatus });
      setNotice(`Student ${approvalStatus}.`);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleAssign = async (id: string, assignedBus: string) => {
    try {
      const busObj = buses.find((b) => b._id === assignedBus);
      await api.patch(`/students/${id}/assign`, {
        assignedBus: assignedBus || null,
        assignedRoute: busObj?.assignedRoute?._id || null,
      });
      setNotice('Student bus/route updated.');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const toggleActive = async (id: string) => {
    await api.patch(`/students/${id}/toggle-active`);
    setNotice('Student account status updated.');
    onRefresh();
  };

  return (
    <div className="nb-card-surface p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="font-display font-extrabold text-xl">
          Student Management ({filtered.length})
        </h2>
        <input
          type="text"
          placeholder="Search name, roll number, dept..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="nb-input sm:w-72 text-sm"
        />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b-2 border-[#111111]">
              <th className="py-2 pr-3 font-extrabold">Student</th>
              <th className="py-2 pr-3 font-extrabold">Roll / Dept</th>
              <th className="py-2 pr-3 font-extrabold">Approval</th>
              <th className="py-2 pr-3 font-extrabold">Assign Bus</th>
              <th className="py-2 font-extrabold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => (
              <tr key={s._id} className="border-b border-[#111111]/15">
                <td className="py-2.5 pr-3">
                  <div className="font-extrabold">{s.name}</div>
                  <div className="text-xs opacity-75">{s.email}</div>
                </td>
                <td className="py-2.5 pr-3 text-xs font-bold">
                  <div>{s.rollNumber}</div>
                  <div className="opacity-75">
                    {s.department} (Yr {s.year})
                  </div>
                </td>
                <td className="py-2.5 pr-3">
                  <span
                    className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                      s.approvalStatus === 'approved'
                        ? 'bg-[#B9EFA5]'
                        : s.approvalStatus === 'pending'
                          ? 'bg-[#FFDF00]'
                          : 'bg-[#FFA1AD]'
                    }`}
                  >
                    {s.approvalStatus}
                  </span>
                </td>
                <td className="py-2.5 pr-3">
                  <select
                    value={s.assignedBus?._id || ''}
                    onChange={(e) => handleAssign(s._id, e.target.value)}
                    className="nb-input text-xs py-1.5"
                  >
                    <option value="">-- Unassigned --</option>
                    {buses.map((b) => (
                      <option key={b._id} value={b._id}>
                        {b.busNumber} ({b.assignedRoute?.routeCode || 'No route'})
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2.5 flex items-center gap-1.5">
                  {s.approvalStatus !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleApproval(s._id, 'approved')}
                      className="nb-btn px-2 py-1 text-xs inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  )}
                  {s.approvalStatus === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleApproval(s._id, 'rejected')}
                      className="nb-btn bg-[#FFA1AD] px-2 py-1 text-xs inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleActive(s._id)}
                    className="nb-btn-white px-2 py-1 text-xs"
                    title={s.isActive ? 'Deactivate' : 'Activate'}
                  >
                    {s.isActive ? 'Deactivate' : 'Activate'}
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

/* 3. SCHEDULES & TRIPS */
export const AdminScheduleAndTripPanel: React.FC<
  SharedProps & {
    schedules: ScheduleItem[];
    trips: Trip[];
    buses: Bus[];
    routes: BusRoute[];
    drivers: UserSummary[];
  }
> = ({ schedules, trips, buses, routes, drivers, onRefresh, setNotice }) => {
  const [schedForm, setSchedForm] = useState({
    route: routes[0]?._id || '',
    bus: buses[0]?._id || '',
    driver: drivers[0]?._id || '',
    shift: 'morning' as 'morning' | 'evening',
    departureTime: '07:30 AM',
    arrivalTime: '08:20 AM',
  });

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/schedules', schedForm);
      setNotice('Schedule created.');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    await api.delete(`/schedules/${id}`);
    setNotice('Schedule deleted.');
    onRefresh();
  };

  const [handoverTripTarget, setHandoverTripTarget] = useState<Trip | null>(null);
  const [handoverDriverId, setHandoverDriverId] = useState('');
  const [handoverReason, setHandoverReason] = useState('');

  const handleCancelTrip = async (id: string) => {
    await api.patch(`/trips/${id}/status`, { status: 'cancelled' });
    setNotice('Trip marked cancelled.');
    onRefresh();
  };

  const handleCompleteTrip = async (id: string) => {
    try {
      await api.post(`/trips/${id}/end`);
      setNotice('Trip completed.');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const handleHandoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoverTripTarget || !handoverDriverId) return;
    try {
      await api.post(`/trips/${handoverTripTarget._id}/handover`, {
        newDriverId: handoverDriverId,
        reason: handoverReason,
      });
      setNotice('Authorized mid-trip driver handover completed.');
      setHandoverTripTarget(null);
      setHandoverDriverId('');
      setHandoverReason('');
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="nb-card-surface p-5">
          <h2 className="font-display font-extrabold text-xl mb-4">Add Bus Schedule</h2>
          <form onSubmit={handleCreateSchedule} className="space-y-3">
            <select
              required
              value={schedForm.route}
              onChange={(e) => setSchedForm({ ...schedForm, route: e.target.value })}
              className="nb-input text-sm"
            >
              <option value="">-- Select Route --</option>
              {routes.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.routeCode} — {r.routeName}
                </option>
              ))}
            </select>
            <select
              required
              value={schedForm.bus}
              onChange={(e) => setSchedForm({ ...schedForm, bus: e.target.value })}
              className="nb-input text-sm"
            >
              <option value="">-- Select Bus --</option>
              {buses.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.busNumber}
                </option>
              ))}
            </select>
            <select
              required
              value={schedForm.driver}
              onChange={(e) => setSchedForm({ ...schedForm, driver: e.target.value })}
              className="nb-input text-sm"
            >
              <option value="">-- Select Driver --</option>
              {drivers.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name} ({d.driverId})
                </option>
              ))}
            </select>
            <select
              value={schedForm.shift}
              onChange={(e) =>
                setSchedForm({ ...schedForm, shift: e.target.value as 'morning' | 'evening' })
              }
              className="nb-input text-sm"
            >
              <option value="morning">Morning Trip</option>
              <option value="evening">Evening Trip</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Departure"
                value={schedForm.departureTime}
                onChange={(e) => setSchedForm({ ...schedForm, departureTime: e.target.value })}
                className="nb-input text-sm"
              />
              <input
                type="text"
                required
                placeholder="Arrival"
                value={schedForm.arrivalTime}
                onChange={(e) => setSchedForm({ ...schedForm, arrivalTime: e.target.value })}
                className="nb-input text-sm"
              />
            </div>
            <button type="submit" className="nb-btn w-full py-2.5 text-sm">
              Save Schedule
            </button>
          </form>
        </div>

        <div className="lg:col-span-2 nb-card-surface p-5 overflow-x-auto">
          <h2 className="font-display font-extrabold text-xl mb-4">
            Schedules ({schedules.length})
          </h2>
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b-2 border-[#111111]">
                <th className="py-2 pr-3 font-extrabold">Shift</th>
                <th className="py-2 pr-3 font-extrabold">Route</th>
                <th className="py-2 pr-3 font-extrabold">Bus / Driver</th>
                <th className="py-2 pr-3 font-extrabold">Timings</th>
                <th className="py-2 font-extrabold">Action</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s._id} className="border-b border-[#111111]/15">
                  <td className="py-2 pr-3 uppercase font-extrabold text-xs">{s.shift}</td>
                  <td className="py-2 pr-3 font-bold">{s.route?.routeName}</td>
                  <td className="py-2 pr-3 text-xs font-semibold">
                    {s.bus?.busNumber} • {s.driver?.name}
                  </td>
                  <td className="py-2 pr-3 text-xs font-extrabold">
                    {s.departureTime} → {s.arrivalTime}
                  </td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteSchedule(s._id)}
                      className="nb-btn-white px-2 py-1 text-xs"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Trip Management Table */}
      <div className="nb-card-surface p-5 overflow-x-auto">
        <h2 className="font-display font-extrabold text-xl mb-4">Trip Management & History</h2>
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b-2 border-[#111111]">
              <th className="py-2 pr-3 font-extrabold">Date</th>
              <th className="py-2 pr-3 font-extrabold">Bus</th>
              <th className="py-2 pr-3 font-extrabold">Route</th>
              <th className="py-2 pr-3 font-extrabold">Driver</th>
              <th className="py-2 pr-3 font-extrabold">Status</th>
              <th className="py-2 font-extrabold">Action</th>
            </tr>
          </thead>
          <tbody>
            {trips.map((t) => (
              <tr key={t._id} className="border-b border-[#111111]/15">
                <td className="py-2 pr-3 text-xs font-semibold">
                  {new Date(t.createdAt).toLocaleString()}
                </td>
                <td className="py-2 pr-3 font-extrabold">{t.bus?.busNumber}</td>
                <td className="py-2 pr-3 font-bold">{t.route?.routeName}</td>
                <td className="py-2 pr-3">{t.driver?.name}</td>
                <td className="py-2 pr-3">
                  <span className="nb-badge bg-[#FFDF00] text-[#111111] text-[10px] px-2 py-0.5">
                    {t.status} ({t.tripCondition})
                  </span>
                </td>
                <td className="py-2">
                  <div className="flex flex-wrap gap-1.5">
                    {t.status === 'active' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setHandoverTripTarget(t);
                            setHandoverDriverId('');
                            setHandoverReason('');
                          }}
                          className="nb-btn px-2.5 py-1 text-xs inline-flex items-center gap-1"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          Handover
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCompleteTrip(t._id)}
                          className="nb-btn-white px-2.5 py-1 text-xs"
                        >
                          Complete Trip
                        </button>
                      </>
                    )}
                    {(t.status === 'active' || t.status === 'scheduled') && (
                      <button
                        type="button"
                        onClick={() => handleCancelTrip(t._id)}
                        className="nb-btn-white px-2.5 py-1 text-xs"
                      >
                        Cancel Trip
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {handoverTripTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="nb-card-surface p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-lg">
                Driver Handover — {handoverTripTarget.bus?.busNumber}
              </h3>
              <button
                type="button"
                onClick={() => setHandoverTripTarget(null)}
                className="nb-btn-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs font-bold opacity-80">
              Current Driver: {handoverTripTarget.driver?.name}. Earlier GPS session records stay
              preserved under the outgoing driver.
            </p>
            <form onSubmit={handleHandoverSubmit} className="space-y-3">
              <select
                required
                value={handoverDriverId}
                onChange={(e) => setHandoverDriverId(e.target.value)}
                className="nb-input text-sm"
              >
                <option value="">-- Select Incoming Driver --</option>
                {drivers
                  .filter(
                    (d) =>
                      d.isActive &&
                      !d.deletedAt &&
                      String(d._id) !== String(handoverTripTarget.driver?._id)
                  )
                  .map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.driverId})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                placeholder="Handover reason (optional)"
                value={handoverReason}
                onChange={(e) => setHandoverReason(e.target.value)}
                className="nb-input text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setHandoverTripTarget(null)}
                  className="nb-btn-white flex-1 py-2 text-sm"
                >
                  Cancel
                </button>
                <button type="submit" className="nb-btn flex-1 py-2 text-sm">
                  Confirm Handover
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* 4. INCIDENTS & ANNOUNCEMENTS */
export const AdminIncidentsAndAnnouncementsPanel: React.FC<
  SharedProps & {
    incidents: IncidentItem[];
    announcements: AnnouncementItem[];
    routes: BusRoute[];
  }
> = ({ incidents, announcements, routes, onRefresh, setNotice }) => {
  const [annForm, setAnnForm] = useState({
    title: '',
    message: '',
    category: 'general',
    targetRoute: '',
  });
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const updateIncident = async (
    id: string,
    status: 'acknowledged' | 'in_progress' | 'resolved',
    publishStudentAlert = false
  ) => {
    try {
      await api.patch(`/incidents/${id}`, {
        status,
        adminNotes: notesById[id] || '',
        publishStudentAlert,
      });
      setNotice(`Incident marked ${status}.`);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const createAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/announcements', {
        ...annForm,
        targetRoute: annForm.targetRoute || null,
        targetRoles: ['student', 'driver'],
        isPublished: true,
      });
      setNotice('Announcement published to students & drivers.');
      setAnnForm({ title: '', message: '', category: 'general', targetRoute: '' });
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  const archiveAnnouncement = async (id: string) => {
    await api.put(`/announcements/${id}`, { isArchived: true });
    setNotice('Announcement archived.');
    onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Incidents */}
      <div className="nb-card-surface p-5 space-y-4">
        <h2 className="font-display font-extrabold text-xl">
          Driver Emergency & Incident Reports ({incidents.length})
        </h2>
        {incidents.length === 0 ? (
          <p className="text-sm opacity-75">No incidents reported.</p>
        ) : (
          <div className="space-y-3">
            {incidents.map((inc) => (
              <div
                key={inc._id}
                className="border-[2.5px] border-[#111111] rounded-lg p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm">
                    {inc.bus?.busNumber} — {inc.title}
                  </span>
                  <span
                    className={`nb-badge text-[10px] px-2 py-0.5 text-[#111111] ${
                      inc.status === 'resolved' ? 'bg-[#B9EFA5]' : 'bg-[#FFA1AD]'
                    }`}
                  >
                    {inc.status}
                  </span>
                </div>
                <p className="text-xs font-semibold">{inc.description}</p>
                <div className="text-[11px] opacity-75">
                  Driver: {inc.driver?.name} ({inc.driver?.phone}) • Type:{' '}
                  {inc.type.replace('_', ' ')}
                </div>
                {inc.status !== 'resolved' && (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      placeholder="Admin note / resolution action..."
                      value={notesById[inc._id] || ''}
                      onChange={(e) =>
                        setNotesById({ ...notesById, [inc._id]: e.target.value })
                      }
                      className="nb-input text-xs py-1.5"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => updateIncident(inc._id, 'acknowledged', false)}
                        className="nb-btn-white px-2.5 py-1 text-xs"
                      >
                        Acknowledge
                      </button>
                      <button
                        type="button"
                        onClick={() => updateIncident(inc._id, 'resolved', false)}
                        className="nb-btn px-2.5 py-1 text-xs"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => updateIncident(inc._id, 'acknowledged', true)}
                        className="nb-btn bg-[#FFA1AD] px-2.5 py-1 text-xs"
                      >
                        Publish Student Alert
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Announcements */}
      <div className="nb-card-surface p-5 space-y-5">
        <div>
          <h2 className="font-display font-extrabold text-xl mb-3">Publish Announcement</h2>
          <form onSubmit={createAnnouncement} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Announcement Title"
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="nb-input text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={annForm.category}
                onChange={(e) => setAnnForm({ ...annForm, category: e.target.value })}
                className="nb-input text-sm"
              >
                <option value="general">General</option>
                <option value="route_change">Route Change</option>
                <option value="schedule_change">Schedule Change</option>
                <option value="delay_alert">Delay Alert</option>
                <option value="emergency">Emergency</option>
              </select>
              <select
                value={annForm.targetRoute}
                onChange={(e) => setAnnForm({ ...annForm, targetRoute: e.target.value })}
                className="nb-input text-sm"
              >
                <option value="">All KEC Routes</option>
                {routes.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.routeCode} — {r.origin}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Announcement message..."
              value={annForm.message}
              onChange={(e) => setAnnForm({ ...annForm, message: e.target.value })}
              className="nb-input text-sm"
            />
            <button type="submit" className="nb-btn w-full py-2.5 text-sm inline-flex items-center justify-center gap-2">
              <Send className="w-4 h-4" />
              Publish Announcement
            </button>
          </form>
        </div>

        <div className="space-y-2.5 pt-3 border-t-2 border-[#111111]/15">
          <h3 className="font-display font-extrabold text-base">Active Announcements</h3>
          {announcements.map((a) => (
            <div key={a._id} className="p-3 border-2 border-[#111111] rounded-lg space-y-1">
              <div className="flex justify-between items-center gap-2">
                <span className="font-extrabold text-xs">{a.title}</span>
                <button
                  type="button"
                  onClick={() => archiveAnnouncement(a._id)}
                  className="nb-btn-white p-1"
                  title="Archive"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs opacity-85">{a.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 5. REPORTS & CSV EXPORT */
export const AdminReportsPanel: React.FC = () => {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reports, setReports] = useState<{
    dailyTrips: Trip[];
    busUtilization: { busNumber: string; totalTrips: number; completedTrips: number; delayedTrips: number }[];
    delays: Trip[];
    incidents: IncidentItem[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchReports = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const res = await api.get(`/admin/reports?${params.toString()}`);
      setReports(res.data.reports);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    fetchReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownloadCsv = async (type: 'trips' | 'incidents') => {
    const params = new URLSearchParams({ format: 'csv', type });
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const res = await api.get(`/admin/reports?${params.toString()}`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `kec-campusbus-${type}-report.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div className="space-y-6">
      <div className="nb-card-surface p-5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="nb-input text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="nb-input text-sm"
            />
          </div>
          <button type="button" onClick={fetchReports} className="nb-btn px-4 py-2.5 text-xs">
            {loading ? 'Filtering...' : 'Apply Filter'}
          </button>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleDownloadCsv('trips')}
            className="nb-btn px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Trips CSV
          </button>
          <button
            type="button"
            onClick={() => handleDownloadCsv('incidents')}
            className="nb-btn-white px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Export Incidents CSV
          </button>
        </div>
      </div>

      {reports && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="nb-card-surface p-5">
            <h3 className="font-display font-extrabold text-lg mb-4">Bus Utilization Chart</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reports.busUtilization}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="busNumber" tick={{ fontSize: 11, fontWeight: 700 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="totalTrips" name="Total Trips" fill="#FFDF00" stroke="#111111" strokeWidth={2} />
                  <Bar dataKey="completedTrips" name="Completed" fill="#B9EFA5" stroke="#111111" strokeWidth={2} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="nb-card-surface p-5 space-y-3">
            <h3 className="font-display font-extrabold text-lg">Report Totals</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-4 border-2 border-[#111111] rounded-lg bg-[#A2DCF3] text-[#111111]">
                <div className="text-xs font-extrabold uppercase">Total Trips</div>
                <div className="font-display font-extrabold text-2xl">
                  {reports.dailyTrips.length}
                </div>
              </div>
              <div className="p-4 border-2 border-[#111111] rounded-lg bg-[#FFA1AD] text-[#111111]">
                <div className="text-xs font-extrabold uppercase">Delayed Trips</div>
                <div className="font-display font-extrabold text-2xl">{reports.delays.length}</div>
              </div>
              <div className="p-4 border-2 border-[#111111] rounded-lg bg-[#FFDF00] text-[#111111]">
                <div className="text-xs font-extrabold uppercase">Incidents</div>
                <div className="font-display font-extrabold text-2xl">
                  {reports.incidents.length}
                </div>
              </div>
              <div className="p-4 border-2 border-[#111111] rounded-lg bg-[#B9EFA5] text-[#111111]">
                <div className="text-xs font-extrabold uppercase">Active Fleet Buses</div>
                <div className="font-display font-extrabold text-2xl">
                  {reports.busUtilization.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* 6. LATE-BUS ATTENDANCE REQUESTS */
export const AdminAttendancePanel: React.FC<
  SharedProps & { requests: AttendanceRequestItem[] }
> = ({ requests, onRefresh, setNotice }) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>(
    'all'
  );
  const [remarksById, setRemarksById] = useState<Record<string, string>>({});

  const filtered = requests.filter((r) =>
    statusFilter === 'all' ? true : r.status === statusFilter
  );

  const handleReview = async (id: string, status: 'approved' | 'rejected') => {
    try {
      await api.patch(`/attendance/${id}/review`, {
        status,
        adminRemarks: remarksById[id] || '',
      });
      setNotice(`Attendance request ${status}. Student has been notified.`);
      onRefresh();
    } catch (err) {
      setNotice(extractErrorMessage(err), true);
    }
  };

  return (
    <div className="nb-card-surface p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-extrabold text-2xl">
            Late-Bus & Issue Attendance Requests ({filtered.length})
          </h2>
          <p className="text-xs font-semibold opacity-75">
            Review student attendance requests caused by bus breakdowns, route issues, or arrivals
            after KEC reporting time.
          </p>
        </div>
        <div className="flex gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase border-2 border-[#111111] ${
                statusFilter === s
                  ? 'bg-[#FFDF00] text-[#111111] shadow-[2px_3px_0_#111111]'
                  : 'bg-white dark:bg-[#262626]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm font-semibold opacity-75">
          No attendance requests match this filter.
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => (
            <div
              key={req._id}
              className="border-[2.5px] border-[#111111] rounded-lg p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-display font-extrabold text-base">
                    {req.student?.name} ({req.student?.rollNumber})
                  </span>
                  <span className="text-xs font-bold opacity-75 ml-2">
                    {req.student?.department} • Year {req.student?.year}
                  </span>
                </div>
                <span
                  className={`nb-badge text-[10px] px-2.5 py-0.5 text-[#111111] ${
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

              <div className="text-xs font-extrabold flex flex-wrap gap-3">
                <span>Date: {req.attendanceDate}</span>
                <span>Bus: {req.bus?.busNumber}</span>
                <span>Reason: {req.reasonCategory.replace('_', ' ')}</span>
                <span>Cutoff: {req.collegeCutoffTime}</span>
                {req.actualArrivalTime && <span>Arrived: {req.actualArrivalTime}</span>}
                {req.delayMinutes > 0 && <span>Delay: {req.delayMinutes} min</span>}
              </div>

              <p className="text-xs font-semibold">{req.description}</p>

              {req.incident && (
                <div className="text-[11px] font-bold bg-[#FFA1AD]/40 px-2.5 py-1 rounded border border-[#111111] inline-block">
                  Linked Bus Incident: {req.incident.title} ({req.incident.status})
                </div>
              )}

              {req.status === 'pending' ? (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Admin remarks (optional)..."
                    value={remarksById[req._id] || ''}
                    onChange={(e) =>
                      setRemarksById({ ...remarksById, [req._id]: e.target.value })
                    }
                    className="nb-input text-xs py-1.5 flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleReview(req._id, 'approved')}
                    className="nb-btn bg-[#B9EFA5] px-4 py-2 text-xs inline-flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve Attendance
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(req._id, 'rejected')}
                    className="nb-btn bg-[#FFA1AD] px-4 py-2 text-xs inline-flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              ) : (
                req.adminRemarks && (
                  <div className="text-xs font-bold opacity-80">
                    Admin Remarks: {req.adminRemarks}
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
