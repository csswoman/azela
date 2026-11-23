'use client';

import React from 'react';

interface CompanionAvatarProps {
  size?: number;
  mood?: 'happy' | 'listening' | 'supportive';
  className?: string;
}

/**
 * Luna / Capi Companion Avatar
 * An organic, warm and mindful botanical mascot for CycleSync.
 * Grounded in the app's palette (blossom, leaf, warm terracotta).
 */
export const CompanionAvatar: React.FC<CompanionAvatarProps> = ({
  size = 40,
  mood = 'happy',
  className = '',
}) => {
  return (
    <div
      role="img"
      aria-label="CycleSync Companion"
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-sm select-none"
      >
        {/* Soft background glow */}
        <circle cx="50" cy="50" r="46" fill="var(--blossom)" fillOpacity="0.12" />

        {/* Ears */}
        <ellipse cx="28" cy="30" rx="8" ry="12" fill="var(--primary)" fillOpacity="0.85" transform="rotate(-15 28 30)" />
        <ellipse cx="28" cy="30" rx="4" ry="7" fill="var(--card)" fillOpacity="0.7" transform="rotate(-15 28 30)" />

        <ellipse cx="72" cy="30" rx="8" ry="12" fill="var(--primary)" fillOpacity="0.85" transform="rotate(15 72 30)" />
        <ellipse cx="72" cy="30" rx="4" ry="7" fill="var(--card)" fillOpacity="0.7" transform="rotate(15 72 30)" />

        {/* Head / Body rounded base */}
        <ellipse cx="50" cy="56" rx="34" ry="32" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" />

        {/* Cheeks */}
        <circle cx="32" cy="62" r="5" fill="var(--blossom)" fillOpacity="0.4" />
        <circle cx="68" cy="62" r="5" fill="var(--blossom)" fillOpacity="0.4" />

        {/* Eyes (friendly curve or relaxed dots) */}
        {mood === 'happy' ? (
          <>
            <path d="M30 50 Q36 44 42 50" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M58 50 Q64 44 70 50" stroke="var(--foreground)" strokeWidth="3" strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <circle cx="36" cy="50" r="3" fill="var(--foreground)" />
            <circle cx="64" cy="50" r="3" fill="var(--foreground)" />
          </>
        )}

        {/* Snout & gentle smile */}
        <ellipse cx="50" cy="60" rx="8" ry="6" fill="var(--primary)" fillOpacity="0.15" />
        <path d="M47 58 Q50 61 53 58" stroke="var(--foreground)" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <path d="M50 60 L50 64 Q50 67 46 67 M50 64 Q50 67 54 67" stroke="var(--foreground)" strokeWidth="2" strokeLinecap="round" fill="none" />

        {/* Small botanical sprout on head */}
        <path d="M50 26 Q46 16 38 18 Q46 22 50 26" fill="var(--leaf)" />
        <path d="M50 26 Q54 14 62 16 Q54 20 50 26" fill="var(--leaf)" />
        <path d="M50 26 Q49 20 50 16" stroke="var(--leaf)" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </div>
  );
};
