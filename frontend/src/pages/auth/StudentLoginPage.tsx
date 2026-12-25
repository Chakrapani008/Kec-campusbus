import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage, getRememberedIdentifier } from '../../services/api';

export const StudentLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, forgetSavedLogin } = useAuth();
  const [hasRemembered, setHasRemembered] = useState<boolean>(() =>
    Boolean(getRememberedIdentifier('student'))
  );
  const [identifier, setIdentifier] = useState<string>(() =>
    getRememberedIdentifier('student')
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
        const saved = getRememberedIdentifier('student');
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
      await login('student', { identifier, password }, rememberMe);
      setIdentifier('');
      setPassword('');
      setRememberMe(false);
      setShowPassword(false);
      navigate('/student', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Student login failed.'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgetSaved = async () => {
    await forgetSavedLogin('student');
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
      badgeText="STUDENT PORTAL"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#A2DCF3]"
      title="Student Login"
      subtitle="Sign in with your KEC roll number or registered college email."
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
          <div className="bg-[#B9EFA5] border-[2.5px] border-[#111111] rounded-lg p-3 text-xs font-bold">
            {infoMsg}
          </div>
        )}

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="student-identifier">
            College Email / Roll Number
          </label>
          <input
            id="student-identifier"
            name="student_identifier"
            type="text"
            required
            autoComplete={rememberMe ? 'username' : 'off'}
            placeholder="Enter college email or roll number"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            className="nb-input"
          />
        </div>

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="student-password">
            Password
          </label>
          <div className="relative">
            <input
              id="student-password"
              name="student_password"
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

        <div className="pt-1 text-center text-sm font-bold">
          New to KEC CampusBus?{' '}
          <Link to="/register/student" className="underline underline-offset-4 font-extrabold">
            Create a student account
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
};
