import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { api, extractErrorMessage } from '../../services/api';

const KEC_DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Communication Engineering',
  'Electrical & Electronics Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Artificial Intelligence & Data Science',
  'Chemical Engineering',
  'Mechatronics Engineering',
  'MBA / MCA',
];

export const StudentRegisterPage: React.FC = () => {
  const [form, setForm] = useState({
    name: '',
    rollNumber: '',
    department: KEC_DEPARTMENTS[0],
    year: 2,
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/register/student', {
        name: form.name,
        rollNumber: form.rollNumber,
        department: form.department,
        year: Number(form.year),
        email: form.email,
        password: form.password,
      });
      setSuccessMsg(res.data.message);
      setForm({
        name: '',
        rollNumber: '',
        department: KEC_DEPARTMENTS[0],
        year: 2,
        email: '',
        password: '',
        confirmPassword: '',
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      badgeText="STUDENT REGISTRATION"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#A2DCF3]"
      title="Create Student Account"
      subtitle="KEC Transport Office will verify and approve your student account."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div className="bg-[#FFA1AD] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="bg-[#B9EFA5] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {successMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-extrabold uppercase mb-1">Full Name</label>
          <input
            type="text"
            required
            placeholder="e.g. Arjun Krishnan"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="nb-input"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">Roll Number</label>
            <input
              type="text"
              required
              placeholder="e.g. 22CSR015"
              value={form.rollNumber}
              onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
              className="nb-input"
            />
          </div>
          <div>
            <label className="block text-xs font-extrabold uppercase mb-1">Year</label>
            <select
              value={form.year}
              onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
              className="nb-input"
            >
              <option value={1}>1st Year</option>
              <option value={2}>2nd Year</option>
              <option value={3}>3rd Year</option>
              <option value={4}>4th Year</option>
              <option value={5}>PG / 5th Year</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-extrabold uppercase mb-1">Department</label>
          <select
            value={form.department}
            onChange={(e) => setForm({ ...form, department: e.target.value })}
            className="nb-input"
          >
            {KEC_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-extrabold uppercase mb-1">College Email</label>
          <input
            type="email"
            required
            placeholder="e.g. arjun.22csr015@kongu.edu"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="nb-input"
          />
        </div>

        <div>
          <label className="block text-xs font-extrabold uppercase mb-1">Password</label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="Minimum 6 characters"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="nb-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#111111]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-extrabold uppercase mb-1">Confirm Password</label>
          <input
            type={showPassword ? 'text' : 'password'}
            required
            minLength={6}
            placeholder="Re-enter password"
            value={form.confirmPassword}
            onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
            className="nb-input"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="nb-btn w-full py-3 flex items-center justify-center gap-2"
        >
          <UserPlus className="w-4 h-4 stroke-[2.8]" />
          {loading ? 'Submitting...' : 'Submit Student Registration'}
        </button>

        <div className="text-center text-sm font-bold pt-1">
          Already approved?{' '}
          <Link to="/login/student" className="underline underline-offset-4 font-extrabold">
            Student Login
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
