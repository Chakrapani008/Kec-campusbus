import React from 'react';

export const BusLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
    {/* Side mirrors */}
    <rect x="3" y="20" width="6" height="12" rx="2" fill="#111111" />
    <rect x="55" y="20" width="6" height="12" rx="2" fill="#111111" />
    {/* Wheels */}
    <rect x="13" y="48" width="10" height="10" rx="2.5" fill="#111111" />
    <rect x="41" y="48" width="10" height="10" rx="2.5" fill="#111111" />
    {/* Bus body */}
    <rect
      x="9"
      y="8"
      width="46"
      height="44"
      rx="9"
      fill="#FFDF00"
      stroke="#111111"
      strokeWidth="3.5"
    />
    {/* Top destination sign */}
    <rect
      x="20"
      y="12"
      width="24"
      height="5"
      rx="2"
      fill="#111111"
    />
    {/* Windshield */}
    <rect
      x="14"
      y="20"
      width="36"
      height="16"
      rx="4"
      fill="#E8F6FF"
      stroke="#111111"
      strokeWidth="3"
    />
    {/* Windshield reflection */}
    <path d="M18 32 L25 23" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M25 32 L29 27" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    {/* Headlights */}
    <circle cx="17" cy="43" r="3.5" fill="#FFFFFF" stroke="#111111" strokeWidth="2.5" />
    <circle cx="47" cy="43" r="3.5" fill="#FFFFFF" stroke="#111111" strokeWidth="2.5" />
    {/* Front grill */}
    <line x1="25" y1="41" x2="39" y2="41" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
    <line x1="25" y1="45" x2="39" y2="45" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
);

export const SparkLinesLeft: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path d="M22 6 L26 14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M9 12 L18 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M6 25 L16 26" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const SparkLinesRight: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <path d="M12 10 L19 4" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M16 18 L27 16" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <path d="M13 25 L23 31" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export const StudentIllustration: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 140 125" fill="none" className={className} aria-hidden="true">
    {/* Top-right spark accents */}
    <path d="M104 20 L110 13" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M109 30 L118 28" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M106 38 L114 43" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />

    {/* Backpack behind shoulders */}
    <rect
      x="32"
      y="62"
      width="76"
      height="45"
      rx="14"
      fill="#111111"
      stroke="#111111"
      strokeWidth="3"
    />
    {/* Jacket / Torso */}
    <path
      d="M40 106 C40 80 50 70 70 70 C90 70 100 80 100 106 Z"
      fill="#FFDF00"
      stroke="#111111"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    {/* Backpack shoulder straps */}
    <rect x="46" y="72" width="10" height="32" rx="4" fill="#111111" />
    <rect x="84" y="72" width="10" height="32" rx="4" fill="#111111" />
    {/* Center zipper / shirt line */}
    <line x1="70" y1="73" x2="70" y2="104" stroke="#111111" strokeWidth="3" strokeLinecap="round" />

    {/* Neck */}
    <rect x="63" y="60" width="14" height="13" rx="4" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Ears */}
    <circle cx="48" cy="44" r="5.5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    <circle cx="92" cy="44" r="5.5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Face */}
    <circle cx="70" cy="42" r="22" fill="#FFFFFF" stroke="#111111" strokeWidth="3.2" />
    {/* Hair */}
    <path
      d="M48 40 C48 22 58 16 71 16 C85 16 93 24 92 40 C86 30 78 28 70 30 C61 32 54 31 48 40 Z"
      fill="#111111"
      stroke="#111111"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    {/* Eyes & smile */}
    <circle cx="62" cy="43" r="2.6" fill="#111111" />
    <circle cx="78" cy="43" r="2.6" fill="#111111" />
    <path d="M64 52 Q70 57 76 52" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
  </svg>
);

export const DriverIllustration: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 140 125" fill="none" className={className} aria-hidden="true">
    {/* Top-right spark accents */}
    <path d="M104 20 L110 13" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M109 30 L118 28" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M106 38 L114 43" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />

    {/* White uniform shirt */}
    <path
      d="M36 106 C37 80 50 70 70 70 C90 70 103 80 104 106 Z"
      fill="#FFFFFF"
      stroke="#111111"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    {/* Collar & Tie */}
    <path d="M58 70 L70 81 L82 70" stroke="#111111" strokeWidth="2.8" strokeLinejoin="round" fill="none" />
    <path d="M67 80 L73 80 L75 96 L70 101 L65 96 Z" fill="#111111" />
    {/* Steering wheel top arc */}
    <path d="M52 106 A20 20 0 0 1 88 106" stroke="#111111" strokeWidth="4.5" strokeLinecap="round" fill="none" />

    {/* Neck */}
    <rect x="63" y="60" width="14" height="12" rx="4" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Ears */}
    <circle cx="48" cy="46" r="5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    <circle cx="92" cy="46" r="5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Face */}
    <circle cx="70" cy="44" r="21" fill="#FFFFFF" stroke="#111111" strokeWidth="3.2" />

    {/* Driver Yellow Cap */}
    <path
      d="M46 33 C47 18 58 13 70 13 C82 13 93 18 94 33 Z"
      fill="#FFDF00"
      stroke="#111111"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    {/* Cap front badge */}
    <circle cx="70" cy="23" r="4" fill="#111111" />
    {/* Cap visor */}
    <path
      d="M45 33 Q70 39 95 33 Q82 29 70 29 Q58 29 45 33 Z"
      fill="#111111"
      stroke="#111111"
      strokeWidth="2.5"
    />

    {/* Eyes, mustache & smile */}
    <circle cx="62" cy="45" r="2.5" fill="#111111" />
    <circle cx="78" cy="45" r="2.5" fill="#111111" />
    <path d="M62 54 Q70 58 78 54" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
  </svg>
);

export const AdminIllustration: React.FC<{ className?: string }> = ({ className = 'w-32 h-32' }) => (
  <svg viewBox="0 0 140 125" fill="none" className={className} aria-hidden="true">
    {/* Top-right spark accents */}
    <path d="M104 20 L110 13" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M109 30 L118 28" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />
    <path d="M106 38 L114 43" stroke="#111111" strokeWidth="2.8" strokeLinecap="round" />

    {/* Yellow sweater torso */}
    <path
      d="M36 104 C38 78 50 68 70 68 C90 68 102 78 104 104 Z"
      fill="#FFDF00"
      stroke="#111111"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />

    {/* Neck */}
    <rect x="63" y="59" width="14" height="12" rx="4" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Ears */}
    <circle cx="48" cy="43" r="5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    <circle cx="92" cy="43" r="5" fill="#FFFFFF" stroke="#111111" strokeWidth="3" />
    {/* Face */}
    <circle cx="70" cy="42" r="21.5" fill="#FFFFFF" stroke="#111111" strokeWidth="3.2" />
    {/* Hair */}
    <path
      d="M48 39 C48 21 58 15 70 15 C83 15 92 22 92 39 C85 28 76 28 70 28 C61 28 53 31 48 39 Z"
      fill="#111111"
      stroke="#111111"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />

    {/* Round Glasses */}
    <circle cx="61" cy="43" r="7" fill="#FFFFFF" stroke="#111111" strokeWidth="2.8" />
    <circle cx="79" cy="43" r="7" fill="#FFFFFF" stroke="#111111" strokeWidth="2.8" />
    <line x1="68" y1="43" x2="72" y2="43" stroke="#111111" strokeWidth="2.8" />
    <circle cx="61" cy="43" r="2.2" fill="#111111" />
    <circle cx="79" cy="43" r="2.2" fill="#111111" />
    {/* Smile */}
    <path d="M64 54 Q70 58 76 54" stroke="#111111" strokeWidth="2.6" strokeLinecap="round" fill="none" />

    {/* Silver Laptop */}
    <path
      d="M46 74 L98 74 L93 103 L51 103 Z"
      fill="#D1D5DB"
      stroke="#111111"
      strokeWidth="3.2"
      strokeLinejoin="round"
    />
    <rect x="42" y="102" width="60" height="6" rx="3" fill="#9CA3AF" stroke="#111111" strokeWidth="2.8" />
  </svg>
);
