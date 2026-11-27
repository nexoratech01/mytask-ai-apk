import React from 'react';

interface AiBotIllustrationProps {
  size?: number;
  className?: string;
}

export const AiBotIllustration: React.FC<AiBotIllustrationProps> = ({
  size = 84,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="botAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="botShell" x1="22" y1="16" x2="74" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#E9D5FF" />
          <stop offset="100%" stopColor="#A78BFA" />
        </linearGradient>
        <linearGradient id="botVisor" x1="28" y1="28" x2="68" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1338" />
          <stop offset="100%" stopColor="#0C0817" />
        </linearGradient>
      </defs>

      <circle cx="48" cy="50" r="44" fill="url(#botAura)" />

      {/* Antenna */}
      <rect x="46" y="10" width="4" height="10" rx="2" fill="#C084FC" />
      <circle cx="48" cy="9" r="4.5" fill="#F0ABFC" />

      {/* Ears / Side Pods */}
      <rect x="17" y="30" width="7" height="16" rx="3.5" fill="#C084FC" />
      <rect x="72" y="30" width="7" height="16" rx="3.5" fill="#C084FC" />

      {/* Head */}
      <rect x="22" y="20" width="52" height="36" rx="17" fill="url(#botShell)" />
      <rect x="28" y="27" width="40" height="21" rx="10" fill="url(#botVisor)" />

      {/* Eyes */}
      <circle cx="39" cy="37.5" r="4" fill="#38BDF8" />
      <circle cx="57" cy="37.5" r="4" fill="#38BDF8" />
      <circle cx="40.2" cy="36.3" r="1.3" fill="#E0F2FE" />
      <circle cx="58.2" cy="36.3" r="1.3" fill="#E0F2FE" />

      {/* Torso */}
      <rect x="28" y="59" width="40" height="26" rx="12" fill="url(#botShell)" />
      <circle cx="48" cy="72" r="6" fill="#7C3AED" />
      <circle cx="48" cy="72" r="2.8" fill="#F0ABFC" />

      {/* Side Arms */}
      <rect x="17" y="62" width="8" height="17" rx="4" fill="#DDD6FE" />
      <rect x="71" y="62" width="8" height="17" rx="4" fill="#DDD6FE" />
    </svg>
  );
};
