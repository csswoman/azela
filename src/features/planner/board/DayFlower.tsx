'use client';

import React, { useEffect, useRef, useState } from 'react';
import { BOARD_SLOTS, type PetalState } from '@/lib/planner/weekBoard';
import { SLOT } from './look';

const fillOf = (index: number, state: PetalState) => {
  const color = SLOT[BOARD_SLOTS[index]].color;
  if (state === 'done') return color;
  if (state === 'planned') return `color-mix(in srgb, ${color} 42%, var(--card))`;
  return 'var(--border-separator)';
};

/**
 * A day as a flower: one petal per slot, faint when empty, soft when planned and full once done.
 * Petals that fill up while the flower is on screen bloom. Decorative: the parent names the day.
 */
export const DayFlower: React.FC<{ petals: PetalState[]; label: string | number; today?: boolean; className?: string }> = ({ petals, label, today, className = 'w-full' }) => {
  const before = useRef(petals);
  const [bloomed, setBloomed] = useState<number[]>([]);
  const key = petals.join();
  useEffect(() => {
    const fresh = petals.flatMap((p, i) => (p !== 'empty' && before.current[i] === 'empty' ? [i] : []));
    before.current = petals;
    setBloomed(fresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <svg aria-hidden viewBox="0 0 100 100" className={`block ${className}`}>
      {petals.map((state, i) => (
        <g key={BOARD_SLOTS[i]} transform={`rotate(${i * 72} 50 50)`}>
          <ellipse cx="50" cy="23" rx="16.5" ry="21"
            className={`origin-center transition-[fill] duration-300 [transform-box:view-box] motion-reduce:transition-none ${bloomed.includes(i) ? 'motion-safe:animate-bloom-petal' : ''}`}
            style={{ fill: fillOf(i, state), animationDelay: `${i * 40}ms` }} />
        </g>
      ))}
      <circle cx="50" cy="50" r="19" className={today ? 'fill-foreground' : 'fill-card'} />
      <text x="50" y="57.5" textAnchor="middle" className={`text-[21px] font-semibold tracking-[-0.03em] ${today ? 'fill-background' : 'fill-foreground'}`}>{label}</text>
    </svg>
  );
};
