import React, { useState } from 'react';
import { Lock, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, extractErrorMessage } from '../services/api';
import { useNavigate } from 'react-router-dom';

export const ProfilePanel: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    setSaving(true);
    try {
      const res = await api.put('/auth/change-password', { currentPassword, newPassword });
      setMsg(res.data.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (error) {
      setErr(extractErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="nb-card-surface p-6 space-y-4">
        <h2 className="font-display font-extrabold text-xl">Account Profile</h2>
        <div className="space-y-2.5 text-sm">
          <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
            <span className="font-bold opacity-75">Name</span>
            <span className="font-extrabold">{user?.name}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
            <span className="font-bold opacity-75">Email</span>
            <span className="font-extrabold">{user?.email}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
            <span className="font-bold opacity-75">Role</span>
            <span className="nb-badge bg-[#FFDF00] text-[#111111] text-xs px-2 py-0.5">
              {user?.role}
            </span>
          </div>
          {user?.rollNumber && (
            <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
              <span className="font-bold opacity-75">Roll Number</span>
              <span className="font-extrabold">{user.rollNumber}</span>
            </div>
          )}
          {user?.department && (
            <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
              <span className="font-bold opacity-75">Department</span>
              <span className="font-extrabold">{user.department}</span>
            </div>
          )}
          {user?.driverId && (
            <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
              <span className="font-bold opacity-75">Driver ID</span>
              <span className="font-extrabold">{user.driverId}</span>
            </div>
          )}
          {user?.assignedBus && (
            <div className="flex justify-between py-2 border-b border-[#111111]/15 dark:border-[#FAFBF1]/15">
              <span className="font-bold opacity-75">Assigned Bus</span>
              <span className="font-extrabold">
                {user.assignedBus.busNumber} ({user.assignedBus.registrationNumber})
              </span>
            </div>
          )}
          {user?.assignedRoute && (
            <div className="flex justify-between py-2">
              <span className="font-bold opacity-75">Assigned Route</span>
              <span className="font-extrabold">{user.assignedRoute.routeName}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/', { replace: true });
          }}
          className="nb-btn-white px-4 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          Logout of KEC CampusBus
        </button>
      </div>

      <div className="nb-card-surface p-6">
        <h2 className="font-display font-extrabold text-xl mb-4 flex items-center gap-2">
          <Lock className="w-5 h-5" />
          Change Password
        </h2>
        <form onSubmit={handlePasswordChange} className="space-y-4">
          {err && (
            <div className="bg-[#FFA1AD] text-[#111111] border-2 border-[#111111] rounded-lg p-3 text-sm font-bold">
              {err}
            </div>
          )}
          {msg && (
            <div className="bg-[#B9EFA5] text-[#111111] border-2 border-[#111111] rounded-lg p-3 text-sm font-bold">
              {msg}
            </div>
          )}
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="nb-input"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="nb-input"
            />
          </div>
          <button type="submit" disabled={saving} className="nb-btn px-5 py-2.5 text-sm">
            {saving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
