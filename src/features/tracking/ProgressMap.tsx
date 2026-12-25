'use client';

import React from 'react';
import type { Lang } from '@/features/skincare/ui';
import type { TrackingMap } from '@/lib/tracking/map';

const MID = 'color-mix(in srgb, var(--c) 38%, transparent)';

function Arc({ x, y, r, width, share, stroke = 'var(--c)' }: { x: number; y: number; r: number; width: number; share: number; stroke?: string }) {
  if (share <= 0) return null;
  return <circle cx={x} cy={y} r={r} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.min(1, share) * 100} 100`} transform={`rotate(-90 ${x} ${y})`} />;
}

const columns = (unit: TrackingMap['unit'], n: number) =>
  unit === 'cycles' ? Math.min(n, n > 6 ? 6 : 3)
    : unit === 'weeks' ? (n <= 4 ? n : n <= 8 ? 4 : n <= 12 ? 6 : Math.ceil(Math.sqrt(n * 2.4)))
      : (n <= 10 ? Math.max(n, 5) : n <= 21 ? 7 : n <= 40 ? 10 : Math.ceil(Math.sqrt(n * 2.4)));

/** Progress drawn in the unit of the tracking: a dot per day, a ring per week or a large ring per cycle. */
export function ProgressMap({ map, lang, hideNumbers, className = '' }: { map: TrackingMap; lang: Lang; hideNumbers: boolean; className?: string }) {
  const es = lang === 'es';
  const n = map.cells.length;
  const cols = columns(map.unit, n);
  const size = map.unit === 'cycles' ? 92 : map.unit === 'weeks' ? 52 : 30;
  const at = (i: number) => ({ x: size / 2 + (i % cols) * size, y: size / 2 + Math.floor(i / cols) * size });
  const reached = map.cells.filter((c) => c.state !== 'future').length;
  const unitName = { days: es ? 'día' : 'day', weeks: es ? 'semana' : 'week', cycles: es ? 'ciclo' : 'cycle' }[map.unit];
  const label = hideNumbers ? (es ? 'Avance del periodo' : 'Progress through the period') : `${unitName} ${reached} ${es ? 'de' : 'of'} ${n}`;

  return (
    <svg viewBox={`0 0 ${cols * size} ${Math.ceil(n / cols) * size}`} role="img" aria-label={label} className={`block h-auto w-full ${className}`}>
      {map.unit === 'days' && map.cells.map((c, i) => {
        const { x, y } = at(i);
        return (
          <g key={i}>
            {c.state === 'future' ? <circle cx={x} cy={y} r={4} fill={MID} />
              : c.recorded ? <circle cx={x} cy={y} r={10} fill="var(--c)" />
                : <circle cx={x} cy={y} r={9} fill="none" stroke={MID} strokeWidth={2.5} />}
            {c.state === 'current' && <circle cx={x} cy={y} r={13.5} fill="none" stroke="var(--foreground)" strokeWidth={2} />}
          </g>
        );
      })}
      {map.unit === 'weeks' && map.cells.map((c, i) => {
        const { x, y } = at(i);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={19} fill={c.state === 'current' ? 'var(--card)' : 'none'} stroke={MID} strokeWidth={c.state === 'future' ? 2 : 6} />
            <Arc x={x} y={y} r={19} width={6} share={c.recorded / 7} />
            {!hideNumbers && <text x={x} y={y + 4.5} textAnchor="middle" className={`text-[13px] ${c.state === 'current' ? 'fill-foreground font-bold' : 'fill-muted-foreground font-medium'}`}>{i + 1}</text>}
          </g>
        );
      })}
      {map.unit === 'cycles' && map.cells.map((c, i) => {
        const { x, y } = at(i);
        if (c.state === 'future') {
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={34} fill="none" stroke={MID} strokeWidth={3} strokeLinecap="round" strokeDasharray="2 9" />
              {!hideNumbers && <text x={x} y={y + 5} textAnchor="middle" className="fill-muted-foreground text-[14px] font-medium">{i + 1}</text>}
            </g>
          );
        }
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={34} fill="none" stroke={MID} strokeWidth={9} />
            <Arc x={x} y={y} r={34} width={9} share={c.state === 'current' ? Math.min(0.94, c.days / c.expected) : 1} />
            <Arc x={x} y={y} r={34} width={9} share={c.periodDays / Math.max(1, c.expected)} stroke="light-dark(#A3164F, #FFFFFF)" />
            {!hideNumbers && (
              <>
                <text x={x} y={y + 1} textAnchor="middle" className="fill-foreground text-[20px] font-semibold">{c.days}</text>
                <text x={x} y={y + 15} textAnchor="middle" className="fill-muted-foreground text-[12px] font-medium">{es ? (c.state === 'current' || c.days === 1 ? 'día' : 'días') : (c.state === 'current' || c.days === 1 ? 'day' : 'days')}</text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
