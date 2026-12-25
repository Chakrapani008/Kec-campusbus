import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, getRememberedIdentifier } from '../../services/api';

export const DriverLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, forgetSavedLogin } = useAuth();
  const [hasRemembered, setHasRemembered] = useState<boolean>(() =>
    Boolean(getRememberedIdentifier('driver'))
  );
  const [identifier, setIdentifier] = useState<string>(() =>
    getRememberedIdentifier('driver')
  );
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        const saved = getRememberedIdentifier('driver');
        setHasRemembered(Boolean(saved));
        setIdentifier(saved);
        setPassword('');
        setRememberMe(false);
        setShowPassword(false);
        setError('');
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setLoading(true);
    try {
      await login('driver', { identifier, password }, rememberMe);
      setIdentifier('');
      setPassword('');
      setRememberMe(false);
      setShowPassword(false);
      navigate('/driver', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Driver login failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgetSaved = async () => {
    await forgetSavedLogin('driver');
    setHasRemembered(false);
    setIdentifier('');
    setPassword('');
    setRememberMe(false);
    setShowPassword(false);
    setError('');
    setInfoMsg(
      'Saved login details cleared. If you also saved credentials in your browser password manager, you can remove them in browser password settings.'
    );
  };

  return (
    <AuthLayout
      badgeText="DRIVER PORTAL"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#B9EFA5]"
      title="Driver Login"
      subtitle="Use the Driver ID or email issued by KEC Transport Office."
    >
      <form
        onSubmit={handleSubmit}
        autoComplete={rememberMe ? 'on' : 'off'}
        className="space-y-4"
      >
        {error && (
          <div className="bg-[#FFA1AD] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {error}
          </div>
        )}
        {infoMsg && (
          <div className="bg-[#FFDF00] border-[2.5px] border-[#111111] rounded-lg p-3 text-xs font-bold">
            {infoMsg}
          </div>
        )}

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="driver-identifier">
            Driver ID / Email
          </label>
          <input
            id="driver-identifier"
            name="driver_identifier"
            type="text"
            required
            autoComplete={rememberMe ? 'username' : 'off'}
            placeholder="Enter Driver ID or email"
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
              name="driver_password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete={rememberMe ? 'current-password' : 'off'}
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

        <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-[#111111]"
            />
            Remember Password
          </label>
          <Link to="/forgot-password" className="underline underline-offset-2">
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="nb-btn w-full py-3 flex items-center justify-center gap-2"
        >
          <LogIn className="w-4 h-4 stroke-[2.8]" />
          {loading ? 'Signing in...' : 'Login'}
        </button>

        {hasRemembered && (
          <div className="text-center">
            <button
              type="button"
              onClick={handleForgetSaved}
              className="text-xs font-extrabold underline underline-offset-4 hover:bg-[#FFDF00] px-2 py-1 rounded"
            >
              Forget saved login
            </button>
          </div>
        )}

        <p className="text-xs font-bold text-center opacity-85 pt-1">
          Driver accounts are provisioned exclusively by the KEC Transport Administrator.
        </p>
      </form>
    </AuthLayout>
  );
};
