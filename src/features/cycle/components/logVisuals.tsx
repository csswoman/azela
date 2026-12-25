'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { Mood } from '@/types';
import { stressPath } from '@/lib/cycle/dailyLogView';

/** Shapes and small pieces shared by the cards of the daily log. */

export type Lang = 'es' | 'en';
/** Text and icons over a solid support color. */
export const onSolid = 'text-white dark:text-[#2A1A22]';
export const focusRing = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
export const cardTitle = 'text-inherit text-xl font-semibold tracking-[-0.02em] leading-tight';

const FACES: Record<Mood, { color: string; path: string }> = {
  [Mood.ROUGH]: { color: 'var(--lila)', path: 'M8 9l2 1.2M16 9l-2 1.2M8.5 16.2c2-2.8 5-2.8 7 0' },
  [Mood.DOWN]: { color: 'var(--agua)', path: 'M9 10h.01M15 10h.01M8.8 15.8c2-1.7 4.4-1.7 6.4 0' },
  [Mood.OKAY]: { color: 'var(--durazno)', path: 'M9 10h.01M15 10h.01M9 15h6' },
  [Mood.GOOD]: { color: 'var(--verde)', path: 'M9 10h.01M15 10h.01M8.5 14c2 2.2 5 2.2 7 0' },
  [Mood.GREAT]: { color: 'var(--rosa)', path: 'M8 10.3c.5-1 1.5-1 2 0M14 10.3c.5-1 1.5-1 2 0M8 13.5h8c-.5 4-7.5 4-8 0z' },
};

/** A face. In color only when `filled`; otherwise an outline. */
export const MoodFace: React.FC<{ mood: Mood; filled?: boolean; color?: string; className?: string }> = ({ mood, filled = false, color, className = '' }) => (
  <svg viewBox="2.2 2.2 19.6 19.6" aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="9" strokeWidth="1.3" style={filled ? { fill: color ?? FACES[mood].color } : { stroke: 'currentColor' }} />
    <path d={FACES[mood].path} strokeWidth="1.3" stroke={filled ? '#2A1A22' : 'currentColor'} />
  </svg>
);

/** The face that matches a pain level from 0 to 10. `filled={false}` draws its outline only. */
export const PainFace: React.FC<{ pain: number | null; filled?: boolean; className?: string }> = ({ pain, filled = true, className }) => {
  if (pain == null) return <MoodFace mood={Mood.OKAY} className={className} />;
  const [mood, color] = pain < 2 ? [Mood.GOOD, 'var(--verde)'] : pain < 5 ? [Mood.OKAY, 'var(--durazno)'] : pain < 8 ? [Mood.DOWN, 'var(--rosa)'] : [Mood.ROUGH, 'var(--lila)'];
  return <MoodFace mood={mood} filled={filled} color={color} className={className} />;
};

/** 0 to 10 slider. Touching it without moving records the level it shows, so 0 can be logged. */
export const PainSlider: React.FC<{ id: string; value: number | null; onChange: (v: number) => void; label?: string; className?: string }> = ({ id, value, onChange, label, className = '' }) => (
  <input
    id={id} type="range" min={0} max={10} step={1} value={value ?? 0} aria-label={label}
    aria-valuetext={value == null ? '–' : `${value}/10`}
    onChange={(e) => onChange(Number(e.target.value))}
    onPointerUp={(e) => { if (value == null) onChange(Number(e.currentTarget.value)); }}
    className={`w-full h-10 cursor-pointer ${className}`}
  />
);

const SLEEP_WAVES = {
  restless: 'M3 13l6-9 6 18 7-16 6 14 7-17 6 15 6-9 12 4',
  solid: 'M3 13c7-13 13-13 20 0s13 13 20 0 13-11 16-6',
  deep: 'M3 13c14-5 24-5 34 0s16 3 22 0',
} as const;

export const SleepWave: React.FC<{ quality: keyof typeof SLEEP_WAVES; className?: string }> = ({ quality, className = '' }) => (
  <svg viewBox="0 0 62 26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d={SLEEP_WAVES[quality]} />
  </svg>
);

const STRESS_PATHS = { 1: stressPath(1), 2: stressPath(2), 3: stressPath(3) };

export const StressShape: React.FC<{ level: 1 | 2 | 3; filled: boolean; className?: string }> = ({ level, filled, className = '' }) => (
  <svg viewBox="0 0 80 80" aria-hidden="true" strokeWidth="2.5" strokeLinejoin="round" className={`stroke-agua ${filled ? 'fill-agua' : 'fill-none'} ${className}`}>
    <path d={STRESS_PATHS[level]} />
  </svg>
);

/** How much of a day is logged, as a ring around its number. */
export const DayRing: React.FC<{ value: number; total: number; selected: boolean }> = ({ value, total, selected }) => (
  <svg viewBox="0 0 44 44" aria-hidden="true" fill="none" strokeWidth="3.5" strokeLinecap="round" className="absolute inset-0 size-full -rotate-90">
    <circle cx="22" cy="22" r="20" className={selected ? 'stroke-muted-foreground' : 'stroke-border-separator'} />
    {value > 0 && <circle cx="22" cy="22" r="20" pathLength={total} strokeDasharray={value >= total ? undefined : `${value} ${total + 2}`} className="stroke-rosa" />}
  </svg>
);

/** A test strip: one line for negative, two for positive, blank when not done. */
export const TestStrip: React.FC<{ value: 'negative' | 'positive' | null | undefined; color: string }> = ({ value, color }) => (
  <svg viewBox="0 0 230 34" aria-hidden="true" className="w-full max-w-[230px]" style={{ color }}>
    <rect x="1" y="1" width="228" height="32" rx="12" className="fill-card" />
    <rect x="176" y="1" width="53" height="32" rx="12" fill="currentColor" />
    <rect x="62" y="8" width="70" height="18" rx="7" className="fill-border-separator" />
    {value && <path d="M112 9v16" stroke="currentColor" strokeWidth="5" />}
    {value === 'positive' && <path d="M86 9v16" stroke="currentColor" strokeWidth="5" />}
  </svg>
);

/** Yes or no option with a visible box. `solid` is for dark cards. */
export const CheckPill: React.FC<{ on: boolean; onChange: (v: boolean) => void; children: React.ReactNode; solid?: boolean }> = ({ on, onChange, children, solid }) => (
  <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
    className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full pl-3 pr-4 text-left text-sm transition-colors ${focusRing} ${solid
      ? on ? 'bg-white font-semibold text-[#A3164F]' : 'bg-white/15 font-medium text-white hover:bg-white/25'
      : on ? 'bg-foreground font-semibold text-background' : 'bg-secondary font-medium text-foreground hover:bg-segmented'}`}>
    <span className="grid size-5 shrink-0 place-items-center rounded-[7px] border-2 border-current">{on && <Icon name="check" size={12} weight="bold" />}</span>
    {children}
  </button>
);

/** Options side by side with equal widths; the text can wrap. */
export function Choice<T extends string | number>({ label, value, options, onChange, className = 'bg-segmented', onDark = false }: {
  label: string; value: T | null | undefined; options: { id: T; label: string }[]; onChange: (v: T) => void; className?: string; onDark?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`grid auto-cols-fr grid-flow-col gap-0.5 rounded-full p-1 ${className}`}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-10 min-w-0 cursor-pointer rounded-full px-1.5 text-[13px] leading-tight transition-colors sm:text-sm ${focusRing} ${value === o.id
            ? onDark ? 'bg-white font-semibold text-[#2A1A22]' : 'bg-foreground font-semibold text-background'
            : 'font-medium hover:bg-foreground/5'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
