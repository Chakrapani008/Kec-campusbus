import React, { useState } from 'react';
import { LogOut, Menu, X, Bell } from 'lucide-react';
import { BusLogoIcon } from '../components/BrandIllustrations';
import { ThemeToggleButton } from '../components/ThemeToggleButton';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export interface NavTab {
  id: string;
  label: string;
  icon: React.ReactNode;
  badgeCount?: number;
}

interface DashboardLayoutProps {
  roleLabel: string;
  roleColorClass: string;
  tabs: NavTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  unreadNotifications?: number;
  onOpenAnnouncements?: () => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  roleLabel,
  roleColorClass,
  tabs,
  activeTab,
  onTabChange,
  unreadNotifications = 0,
  onOpenAnnouncements,
  children,
}) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF1] dark:bg-[#141414] text-[#111111] dark:text-[#FAFBF1]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FAFBF1]/95 dark:bg-[#141414]/95 backdrop-blur border-b-[3px] border-[#111111] dark:border-[#FAFBF1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden nb-btn-white p-2"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="flex items-center gap-2">
              <BusLogoIcon className="w-8 h-8 shrink-0" />
              <div className="leading-tight">
                <div className="font-display font-extrabold text-sm sm:text-base tracking-tight">
                  Kongu Engineering{' '}
                  <span className="bg-[#FFDF00] text-[#111111] px-1.5 py-0.5 rounded">
                    CampusBus
                  </span>
                </div>
                <div className="text-[11px] font-bold opacity-75 hidden sm:block">
                  Perundurai, Erode • Transport Portal
                </div>
              </div>
            </div>
            <span
              className={`hidden sm:inline-flex nb-badge ${roleColorClass} text-[#111111] text-xs px-2.5 py-0.5 -rotate-1`}
            >
              {roleLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {onOpenAnnouncements && (
              <button
                type="button"
                onClick={onOpenAnnouncements}
                className="relative nb-btn-white p-2.5"
                title="Announcements & Alerts"
              >
                <Bell className="w-4 h-4 stroke-[2.5]" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-2 -right-2 bg-[#FFA1AD] text-[#111111] border-2 border-[#111111] rounded-full w-5 h-5 text-[10px] font-extrabold flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}
            <ThemeToggleButton className="w-10 h-10" />
            <div className="hidden md:block text-right leading-tight px-1">
              <div className="text-xs font-extrabold">{user?.name}</div>
              <div className="text-[11px] font-semibold opacity-75">
                {user?.rollNumber || user?.driverId || user?.email}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="nb-btn-white px-3 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
        {/* Sidebar Navigation (Desktop + Mobile Drawer) */}
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block w-full lg:w-64 shrink-0`}
        >
          <nav className="nb-card-surface p-3 space-y-1.5 sticky top-20">
            {tabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onTabChange(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-[8px] font-bold text-sm border-[2.5px] transition-all ${
                    active
                      ? 'bg-[#FFDF00] text-[#111111] border-[#111111] shadow-[3px_3px_0_#111111]'
                      : 'bg-transparent border-transparent hover:border-[#111111] dark:hover:border-[#FAFBF1] hover:bg-[#FAFBF1] dark:hover:bg-[#2A2A2A]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {tab.icon}
                    <span>{tab.label}</span>
                  </span>
                  {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                    <span className="bg-[#FFA1AD] text-[#111111] border-2 border-[#111111] rounded-full px-2 py-0.5 text-[11px] font-extrabold">
                      {tab.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 space-y-6">{children}</main>
      </div>
    </div>
  );
};
