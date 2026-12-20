import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { BusLogoIcon } from '../../components/BrandIllustrations';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';

interface AuthLayoutProps {
  badgeText: string;
  badgeColor: string;
  cardBg: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  badgeText,
  badgeColor,
  cardBg,
  title,
  subtitle,
  children,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF1] dark:bg-[#141414] text-[#111111] dark:text-[#FAFBF1]">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-2 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 font-extrabold text-sm underline underline-offset-4 decoration-2 hover:bg-[#FFDF00] hover:text-[#111111] px-2 py-1 rounded transition-colors"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.8]" />
          Back to Role Selection
        </Link>

        <div className="hidden sm:flex items-center gap-2">
          <BusLogoIcon className="w-8 h-8" />
          <span className="font-display font-extrabold text-base">
            Kongu Engineering{' '}
            <span className="bg-[#FFDF00] text-[#111111] px-1.5 py-0.5 rounded">CampusBus</span>
          </span>
        </div>

        <ThemeToggleButton />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className={`w-full max-w-md nb-card ${cardBg} text-[#111111] p-6 sm:p-8`}>
          <div className="mb-5">
            <span
              className={`nb-badge ${badgeColor} text-[#111111] text-xs px-3 py-1 -rotate-1 mb-3`}
            >
              {badgeText}
            </span>
            <h1 className="font-display font-extrabold text-3xl tracking-tight leading-tight">
              {title}
            </h1>
            <p className="text-sm font-semibold mt-1 opacity-90">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>

      <footer className="py-3 text-center text-xs font-semibold opacity-75">
        Kongu Engineering College (KEC) • Perundurai, Erode, Tamil Nadu
      </footer>
    </div>
  );
};
