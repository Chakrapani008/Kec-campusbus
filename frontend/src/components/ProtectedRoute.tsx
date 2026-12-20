import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

export const ProtectedRoute: React.FC<{
  allowedRoles: UserRole[];
  children: React.ReactNode;
}> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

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
