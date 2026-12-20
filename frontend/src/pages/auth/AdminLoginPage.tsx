import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login('admin', { email, password }, true);
      navigate('/admin');
    } catch (err) {
      setError(extractErrorMessage(err, 'Admin login failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      badgeText="ADMIN PORTAL"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#FFA1AD]"
      title="Admin Login"
      subtitle="Authorized KEC Transport Office administrators only."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-[#FFFFFF] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="admin-email">
            Registered Admin Email
          </label>
          <input
            id="admin-email"
            type="email"
            required
            placeholder="admin@kongu.edu"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="nb-input"
          />
        </div>

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="admin-password">
            Password
          </label>
          <div className="relative">
            <input
              id="admin-password"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Enter admin password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="nb-input pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#111111]"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="text-right text-sm font-bold">
          <Link to="/forgot-password" className="underline underline-offset-2">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="nb-btn w-full py-3 flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4 stroke-[2.8]" />
          {loading ? 'Verifying...' : 'Login as Admin'}
        </button>

        <div className="pt-2 border-t-2 border-[#111111]/20 text-center">
          <button
            type="button"
            onClick={() => {
              setEmail('admin@kongu.edu');
              setPassword('KecAdmin@2026');
            }}
            className="text-xs font-extrabold underline underline-offset-4 hover:bg-[#FFDF00] px-2 py-1 rounded"
          >
            Fill Demo Admin Credentials
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
