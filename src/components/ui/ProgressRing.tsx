'use client';

import React from 'react';

interface ProgressRingProps {
  value: number;
  goal: number;
  /** Previews what would be added, as a lighter stretch. */
  extra?: number;
  /** Amount pointed out with a dot on the ring, such as a minimum. */
  mark?: number;
  stroke?: string;
  track?: string;
  width?: number;
  className?: string;
  children?: React.ReactNode;
}

/** Progress ring with content in the middle. */
export const ProgressRing: React.FC<ProgressRingProps> = ({ value, goal, extra = 0, mark, stroke = 'stroke-rosa', track = 'stroke-border-separator', width = 9, className = 'size-28', children }) => {
  const r = 50 - width / 2;
  const pct = (n: number) => (goal > 0 ? Math.min(100, Math.max(0, (n / goal) * 100)) : 0);
  const arc = (n: number, cls: string) => (n > 0 ? <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width} strokeLinecap="round" pathLength={100} strokeDasharray={`${n} 100`} className={`transition-[stroke-dasharray] duration-300 motion-reduce:transition-none ${cls}`} /> : null);
  const angle = mark ? (pct(mark) / 100) * 2 * Math.PI : 0;
  return (
    <span className={`relative grid place-items-center shrink-0 ${className}`}>
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width} className={track} />
        {extra > 0 && arc(pct(value + extra), `${stroke} opacity-40`)}
        {arc(pct(value), stroke)}
        {mark ? <circle cx={50 + r * Math.cos(angle)} cy={50 + r * Math.sin(angle)} r={width * 0.32} className="fill-foreground" /> : null}
      </svg>
      <span className="relative flex flex-col items-center text-center leading-none">{children}</span>
    </span>
  );
};
