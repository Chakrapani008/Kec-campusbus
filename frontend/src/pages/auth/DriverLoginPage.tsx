import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';

export const DriverLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login('driver', { identifier, password }, true);
      navigate('/driver');
    } catch (err) {
      setError(extractErrorMessage(err, 'Driver login failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      badgeText="DRIVER PORTAL"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#B9EFA5]"
      title="Driver Login"
      subtitle="Use the Driver ID or email issued by KEC Transport Office."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-[#FFA1AD] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="driver-identifier">
            Driver ID or Email
          </label>
          <input
            id="driver-identifier"
            type="text"
            required
            placeholder="e.g. KEC-DRV-02 or driver@kongu.edu"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="nb-input"
          />
        </div>

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="driver-password">
            Password
          </label>
          <div className="relative">
            <input
              id="driver-password"
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Enter your password"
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
          <LogIn className="w-4 h-4 stroke-[2.8]" />
          {loading ? 'Signing in...' : 'Login as Driver'}
        </button>

        <p className="text-xs font-bold text-center opacity-85 pt-1">
          Driver accounts are provisioned exclusively by the KEC Transport Administrator.
        </p>

        <div className="pt-1 border-t-2 border-[#111111]/20 text-center">
          <button
            type="button"
            onClick={() => {
              setIdentifier('KEC-DRV-02');
              setPassword('Driver@123');
            }}
            className="text-xs font-extrabold underline underline-offset-4 hover:bg-[#FFDF00] px-2 py-1 rounded"
          >
            Fill Demo Driver Credentials
          </button>
        </div>
      </form>
    </AuthLayout>
  );
};
