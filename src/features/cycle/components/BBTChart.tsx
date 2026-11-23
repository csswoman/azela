'use client';

import React from 'react';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import type { BBTReading, CycleSign, TemperatureShift } from '@/lib/cycle/fertilitySigns';

const DAY_MS = 86400000;
const cycleDayOf = (date: string, start: string) =>
  Math.round((parseLocalDate(date).getTime() - parseLocalDate(start).getTime()) / DAY_MS) + 1;

// Typical two-level pattern for the empty state: low until day 14, higher afterwards.
// Slightly irregular on purpose, with a missing day, so it does not pass for real data.
const GHOST: BBTReading[] = Array.from({ length: 28 }, (_, i) => ({
  date: String(i + 1),
  celsius: (i < 14 ? [36.35, 36.42, 36.28, 36.4, 36.33, 36.38][i % 6] : [36.72, 36.8, 36.68, 36.78, 36.74][i % 5]),
})).filter((r) => r.date !== '5' && r.date !== '20');
// Coverline of the example: just above the highest of the six readings before the rise (days 9 to 14).
const GHOST_COVERLINE = Math.max(...GHOST.filter((r) => Number(r.date) >= 9 && Number(r.date) <= 14).map((r) => r.celsius)) + 0.02;

export interface BBTChartCopy {
  day: string; temperature: string; example: string; lh: string; bleeding: string; coverline: string; ovulation: string; disturbed: string;
}

interface Props {
  readings: BBTReading[];
  signs: CycleSign[];
  cycleStart: string | null;
  shift?: TemperatureShift | null;
  label: string;
  copy: BBTChartCopy;
  /** Draws the typical example pattern instead of real data. */
  ghost?: boolean;
  compact?: boolean;
}

/**
 * Temperature line by cycle day. Days without a reading leave a gap (no interpolation), disturbed
 * readings are hollow grey points outside the line, and the shift adds phase bands and a coverline.
 */
export const BBTChart: React.FC<Props> = ({ readings, signs, cycleStart, shift, label, copy, ghost = false, compact = false }) => {
  const W = 340, H = compact ? 130 : 190, L = 36, R = 10, T = 10, B = 34;
  const dayOf = (iso: string) => (ghost || !cycleStart ? Number(iso) : cycleDayOf(iso, cycleStart));
  const pts = (ghost ? GHOST : readings)
    .map((r) => ({ day: dayOf(r.date), celsius: r.celsius, disturbed: !!r.disturbed }))
    .filter((p) => p.day >= 1)
    .sort((a, b) => a.day - b.day);
  const days = Math.max(28, ...pts.map((p) => p.day));
  const ovDay = ghost ? 14 : shift && cycleStart ? dayOf(shift.ovulationDate) : null;
  const coverline = ghost ? GHOST_COVERLINE : shift?.coverline;
  const temps = pts.map((p) => p.celsius).concat(coverline != null ? [coverline] : []);
  let min = Math.min(...temps) - 0.1, max = Math.max(...temps) + 0.1;
  if (max - min < 0.5) { const mid = (max + min) / 2; min = mid - 0.25; max = mid + 0.25; }
  const x = (d: number) => L + ((d - 1) / (days - 1)) * (W - L - R);
  const y = (c: number) => T + (1 - (c - min) / (max - min)) * (H - T - B);
  const valid = pts.filter((p) => !p.disturbed);
  // A new sub-path after every missing day keeps the gaps visible.
  const path = valid.map((p, i) => `${i && valid[i - 1].day === p.day - 1 ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.celsius).toFixed(1)}`).join(' ');
  const marks = ghost || !cycleStart ? [] : signs
    .filter((s) => s.date >= cycleStart && (s.lhTest === 'positive' || s.flow || s.spotting))
    .map((s) => ({ day: dayOf(s.date), lh: s.lhTest === 'positive', bleed: !!(s.flow || s.spotting) }));
  const ticks = [1, 7, 14, 21, 28].filter((d) => d <= days);
  const split = ovDay != null ? x(ovDay + 0.5) : null;
  const hasDisturbed = pts.some((p) => p.disturbed);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className={`w-full h-auto text-primary ${ghost ? 'opacity-45' : ''}`} role="img" aria-label={label} aria-hidden={ghost || undefined}>
          {split != null && (
            <>
              <rect x={L} y={T} width={split - L} height={H - T - B} className="fill-secondary" opacity="0.5" />
              <rect x={split} y={T} width={W - R - split} height={H - T - B} className="fill-primary" opacity="0.08" />
            </>
          )}
          <text x={2} y={y(max - 0.05) + 4} className="fill-foreground" fillOpacity="0.8" fontSize="12">{(max - 0.05).toFixed(1)}°</text>
          <text x={2} y={y(min + 0.05) + 4} className="fill-foreground" fillOpacity="0.8" fontSize="12">{(min + 0.05).toFixed(1)}°</text>
          {coverline != null && (
            <line x1={L} x2={W - R} y1={y(coverline)} y2={y(coverline)} stroke="currentColor" strokeOpacity="0.5" strokeDasharray="4 3" />
          )}
          <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeDasharray={ghost ? '5 4' : undefined} />
          {pts.map((p) => (
            <circle key={p.day} cx={x(p.day)} cy={y(p.celsius)} r={3} fill={p.disturbed ? 'none' : 'currentColor'}
              stroke={p.disturbed ? 'currentColor' : 'none'} strokeOpacity={p.disturbed ? 0.45 : 1} className={p.disturbed ? 'text-muted-foreground' : ''} />
          ))}
          {!ghost && shift && cycleStart && (
            <circle cx={x(dayOf(shift.confirmedDate))} cy={y(pts.find((p) => p.day === dayOf(shift.confirmedDate))?.celsius ?? shift.coverline)} r={6} fill="none" className="stroke-sun" strokeWidth="2" />
          )}
          {marks.map((m) => (
            <g key={m.day}>
              {m.bleed && <polygon points={`${x(m.day)},${H - B + 5} ${x(m.day) + 3.5},${H - B + 8.5} ${x(m.day)},${H - B + 12} ${x(m.day) - 3.5},${H - B + 8.5}`} className="fill-destructive" />}
              {m.lh && <polygon points={`${x(m.day)},${H - B + 11} ${x(m.day) - 4},${H - B + 19} ${x(m.day) + 4},${H - B + 19}`} className="fill-sun" />}
            </g>
          ))}
          {ticks.map((d) => (
            <text key={d} x={x(d)} y={H - 4} textAnchor="middle" className="fill-foreground" fillOpacity="0.8" fontSize="12">{d}</text>
          ))}
        </svg>
        {ghost && (
          <span className="absolute top-0 right-0 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-foreground">{copy.example}</span>
        )}
      </div>
      {!compact && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/80">
          <li>{copy.day}</li>
          <li className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-primary" />{copy.temperature}</li>
          <li className="flex items-center gap-1"><span className="w-4 border-t-2 border-dashed border-primary/60" />{copy.coverline}</li>
          {split != null && !ghost && <li className="flex items-center gap-1"><span className="size-2.5 rounded-full border-2 border-sun" />{copy.ovulation}</li>}
          {hasDisturbed && <li className="flex items-center gap-1"><span className="size-2.5 rounded-full border border-muted-foreground" />{copy.disturbed}</li>}
          <li className="flex items-center gap-1"><span className="text-sun">▲</span>{copy.lh}</li>
          <li className="flex items-center gap-1"><span className="size-2.5 rotate-45 rounded-[1px] bg-destructive inline-block" />{copy.bleeding}</li>
        </ul>
      )}
    </div>
  );
};
