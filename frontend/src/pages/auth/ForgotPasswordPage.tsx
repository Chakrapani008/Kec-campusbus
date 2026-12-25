import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Mail, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { api, extractErrorMessage, clearAllRememberedLogins } from '../../services/api';

const LOGIN_ROUTE_BY_ROLE: Record<string, string> = {
  student: '/login/student',
  driver: '/login/driver',
  admin: '/login/admin',
};

export const ForgotPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlToken = searchParams.get('token') || '';

  const [email, setEmail] = useState('');
  const [token, setToken] = useState(urlToken);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step, setStep] = useState<'request' | 'reset'>(urlToken ? 'reset' : 'request');
  const [resetRole, setResetRole] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (urlToken) {
      setToken(urlToken);
      setStep('reset');
    }
  }, [urlToken]);

  useEffect(() => {
    if (!resetRole) return;
    const targetRoute = LOGIN_ROUTE_BY_ROLE[resetRole] || '/';
    const timer = window.setTimeout(() => {
      navigate(targetRoute, { replace: true });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [resetRole, navigate]);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
      setStep('reset');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        token: token.trim(),
        newPassword,
      });
      clearAllRememberedLogins();
      localStorage.removeItem('kec_token');
      sessionStorage.removeItem('kec_token');
      setEmail('');
      setToken('');
      setNewPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setMessage(res.data.message);
      setResetRole(res.data.role || 'student');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      badgeText="ACCOUNT RECOVERY"
      badgeColor="bg-[#FFA1AD]"
      cardBg="bg-[#FFFFFF]"
      title="Reset Password"
      subtitle="Recover access to your KEC CampusBus account via registered email."
    >
      {error && (
        <div className="bg-[#FFA1AD] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold mb-4">
          {error}
        </div>
      )}
      {message && (
        <div className="bg-[#B9EFA5] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold mb-4 space-y-2">
          <div>{message}</div>
          {resetRole && (
            <Link
              to={LOGIN_ROUTE_BY_ROLE[resetRole] || '/'}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold underline underline-offset-4"
            >
              Redirecting to {resetRole} login... <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      )}

      {step === 'request' ? (
        <form onSubmit={handleRequest} className="space-y-4">
          <div>
            <label className="block text-sm font-extrabold mb-1">Registered Email</label>
            <input
              type="email"
              required
              placeholder="name@kongu.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="nb-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="nb-btn w-full py-3 flex items-center justify-center gap-2"
          >
            <Mail className="w-4 h-4" />
            {loading ? 'Sending Reset Email...' : 'Request Reset Token'}
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setMessage('');
              setStep('reset');
            }}
            className="w-full text-xs font-extrabold underline underline-offset-4 pt-1"
          >
            Already have a reset token from your email?
          </button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="block text-sm font-extrabold mb-1">Email Reset Token</label>
            <input
              type="text"
              required
              placeholder="Paste the reset token from your email"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="nb-input font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-extrabold mb-1">New Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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
          <div>
            <label className="block text-sm font-extrabold mb-1">Confirm New Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              minLength={6}
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="nb-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading || Boolean(resetRole)}
            className="nb-btn w-full py-3 flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            {loading ? 'Updating Password...' : 'Reset Password'}
          </button>
          {!resetRole && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setMessage('');
                setStep('request');
              }}
              className="w-full text-xs font-extrabold underline underline-offset-4 pt-1"
            >
              Request a new reset email
            </button>
          )}
        </form>
      )}

      <div className="mt-4 text-center text-sm font-bold">
        <Link to="/" className="underline underline-offset-4">
          Return to Role Selection
        </Link>
      </div>
    </AuthLayout>
  );
};
