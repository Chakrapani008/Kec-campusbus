import React, { useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export const ProtectedRoute: React.FC<{
  allowedRoles: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { user, loading, refreshUser } = useAuth();
  const navigate = useNavigate();

  // Guard against browser bfcache restoring a protected page after explicit logout
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        refreshUser().then(() => {
          const hasToken =
            localStorage.getItem('kec_token') || sessionStorage.getItem('kec_token');
          if (!hasToken) {
            navigate(`/login/${allowedRoles[0]}`, { replace: true });
          }
        });
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [allowedRoles, navigate, refreshUser]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFBF1] dark:bg-[#141414]">
        <div className="nb-card bg-[#FFDF00] px-6 py-4 font-extrabold text-lg text-[#111111]">
          Loading KEC CampusBus...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to={`/login/${allowedRoles[0]}`} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={`/${user.role}`} replace />;
  }

  return <>{children}</>;
};
