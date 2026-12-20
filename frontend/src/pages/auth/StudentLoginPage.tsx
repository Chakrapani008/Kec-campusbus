import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { AuthLayout } from './AuthLayout';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';

export const StudentLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login('student', { identifier, password }, rememberMe);
      navigate('/student');
    } catch (err) {
      setError(extractErrorMessage(err, 'Student login failed.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      badgeText="STUDENT PORTAL"
      badgeColor="bg-[#FFDF00]"
      cardBg="bg-[#A2DCF3]"
      title="Student Login"
      subtitle="Sign in with your KEC roll number or registered college email."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="bg-[#FFA1AD] border-[2.5px] border-[#111111] rounded-lg p-3 text-sm font-bold">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-extrabold mb-1" htmlFor="student-identifier">
            Roll Number or College Email
          </label>
          <input
            id="student-identifier"
            type="text"
            required
            placeholder="e.g. 22CSR015 or student@kongu.edu"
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

        <div className="flex items-center justify-between text-sm font-bold">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-[#111111]"
            />
            Remember me
          </label>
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
          {loading ? 'Signing in...' : 'Login as Student'}
        </button>

        <div className="pt-2 text-center text-sm font-bold space-y-2">
          <div>
            New to KEC CampusBus?{' '}
            <Link to="/register/student" className="underline underline-offset-4 font-extrabold">
              Create a student account
            </Link>
          </div>
          <div>
            <button
              type="button"
              onClick={() => {
                setIdentifier('22CSR015');
                setPassword('Student@123');
              }}
              className="text-xs font-extrabold underline underline-offset-4 hover:bg-[#FFDF00] px-2 py-1 rounded"
            >
              Fill Demo Student Credentials
            </button>
          </div>
        </div>
      </form>
    </AuthLayout>
  );
};
