import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ArrowRight } from 'lucide-react';
import {
  BusLogoIcon,
  SparkLinesLeft,
  SparkLinesRight,
  StudentIllustration,
  DriverIllustration,
  AdminIllustration,
} from '../components/BrandIllustrations';
import { ThemeToggleButton } from '../components/ThemeToggleButton';

interface RoleCardConfig {
  id: 'student' | 'driver' | 'admin';
  bgClass: string;
  badgeLabel: string;
  description: string;
  features: string[];
  ctaText: string;
  to: string;
  illustration: React.ReactNode;
}

const ROLE_CARDS: RoleCardConfig[] = [
  {
    id: 'student',
    bgClass: 'bg-[#A2DCF3]',
    badgeLabel: 'STUDENT',
    description: 'Track campus buses, view schedules, routes, and live status updates.',
    features: [
      'View bus schedules',
      'See routes & stops',
      'Check running status',
      'Track buses live',
    ],
    ctaText: 'Continue as Student',
    to: '/login/student',
    illustration: <StudentIllustration className="w-36 h-32 mx-auto" />,
  },
  {
    id: 'driver',
    bgClass: 'bg-[#B9EFA5]',
    badgeLabel: 'DRIVER',
    description: 'Manage your trips, share your bus location, and update trip status.',
    features: [
      'Start & end trips',
      'View your assigned bus',
      'Share GPS location',
      'Update trip status',
    ],
    ctaText: 'Continue as Driver',
    to: '/login/driver',
    illustration: <DriverIllustration className="w-36 h-32 mx-auto" />,
  },
  {
    id: 'admin',
    bgClass: 'bg-[#FFA1AD]',
    badgeLabel: 'ADMIN',
    description: 'Manage the entire KEC bus system — buses, routes, drivers, and schedules.',
    features: [
      'Manage buses & routes',
      'Manage driver accounts',
      'Post announcements',
      'Monitor the live fleet',
    ],
    ctaText: 'Admin Login',
    to: '/login/admin',
    illustration: <AdminIllustration className="w-36 h-32 mx-auto" />,
  },
];

export const RoleSelectionPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFBF1] dark:bg-[#141414] text-[#111111] dark:text-[#FAFBF1] transition-colors">
      {/* Top Header */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-2 grid grid-cols-3 items-center">
        <div aria-hidden="true" />

        <div className="flex items-center justify-center gap-2.5 whitespace-nowrap">
          <BusLogoIcon className="w-9 h-9 shrink-0" />
          <span className="text-xl font-light opacity-40 select-none">|</span>
          <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight">
            Kongu Engineering{' '}
            <span className="bg-[#FFDF00] text-[#111111] px-2 py-0.5 rounded-[5px] inline-block">
              CampusBus
            </span>
          </span>
        </div>

        <div className="flex justify-end">
          <ThemeToggleButton />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-8 flex flex-col items-center">
        {/* Hero Heading Block */}
        <div className="flex flex-col items-center text-center mb-8 sm:mb-10">
          <div className="relative inline-flex items-center mb-3">
            <SparkLinesLeft className="w-7 h-7 -ml-8 -mt-5 mr-1 text-[#111111] dark:text-[#FAFBF1]" />
            <span className="bg-[#FFA1AD] text-[#111111] font-display font-extrabold text-xs sm:text-sm tracking-wider uppercase px-3.5 py-1 border-[3px] border-[#111111] shadow-[4px_4px_0_#111111] -rotate-2">
              LOGIN / SIGNUP
            </span>
          </div>

          <h1 className="font-display font-extrabold text-4xl sm:text-5xl md:text-[54px] leading-none tracking-[-0.03em] text-[#111111] bg-[#FFDF00] px-6 sm:px-8 py-2.5 -rotate-1 mb-4">
            Choose Your Role
          </h1>

          <div className="relative inline-flex items-center">
            <p className="font-bold text-base sm:text-lg tracking-tight">
              Select how you want to use KEC CampusBus.
            </p>
            <SparkLinesRight className="w-7 h-7 ml-2 -mb-2 text-[#111111] dark:text-[#FAFBF1] hidden sm:block" />
          </div>
        </div>

        {/* Three Equal-Width / Equal-Height Role Cards */}
        <section
          aria-label="User role selection"
          className="w-full grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-7 items-stretch"
        >
          {ROLE_CARDS.map((card) => (
            <article
              key={card.id}
              className={`nb-card ${card.bgClass} text-[#111111] p-6 flex flex-col justify-between`}
            >
              <div>
                {/* Cartoon Illustration + Overlapping Tilted Yellow Badge */}
                <div className="flex flex-col items-center mb-5">
                  <div className="relative flex flex-col items-center">
                    {card.illustration}
                    <span className="-mt-3 bg-[#FFDF00] text-[#111111] font-display font-extrabold text-base sm:text-lg tracking-wide uppercase px-5 py-0.5 border-[3px] border-[#111111] shadow-[3px_4px_0_#111111] -rotate-2">
                      {card.badgeLabel}
                    </span>
                  </div>
                </div>

                {/* Description */}
                <p className="font-display font-extrabold text-[17px] leading-[1.3] tracking-tight mb-4">
                  {card.description}
                </p>

                {/* Feature Checklist */}
                <ul className="space-y-1.5 mb-6">
                  {card.features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2 text-sm font-semibold">
                      <Check className="w-4 h-4 shrink-0 stroke-[3]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Full-Width Yellow CTA Button aligned at bottom */}
              <button
                type="button"
                onClick={() => navigate(card.to)}
                className="nb-btn w-full py-3 px-4 flex items-center justify-center gap-2 text-[15px]"
              >
                <span>{card.ctaText}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.8]" />
              </button>
            </article>
          ))}
        </section>

        {/* Bottom Student Registration Link */}
        <div className="mt-7 text-center">
          <Link
            to="/register/student"
            className="font-extrabold text-sm underline underline-offset-4 decoration-2 hover:bg-[#FFDF00] hover:text-[#111111] px-2 py-1 rounded transition-colors"
          >
            Create a student account
          </Link>
        </div>
      </main>

      {/* Minimal College Footer */}
      <footer className="w-full py-3 px-4 text-center text-xs font-semibold opacity-75 border-t-2 border-[#111111]/15 dark:border-[#FAFBF1]/15">
        Kongu Engineering College (KEC) • Perundurai, Erode, Tamil Nadu, India
      </footer>
    </div>
  );
};
