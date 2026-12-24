'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { CurveChart, niceTicks } from '@/components/ui/CurveChart';
import type { CareProgressRange, MovementProgressSummary } from '@/lib/summary/careProgress';
import type { CareTimeline } from '@/lib/summary/careTimeline';
import { addDays, parseISODate } from '@/lib/planner/week';
import { CareCard } from './CareCard';
import { count, num, periodWords, shortDay, WEEKDAY_INITIALS } from './text';

interface Props {
  isEn: boolean;
  hideNumbers: boolean;
  range: CareProgressRange;
  movement: MovementProgressSummary;
  timeline: CareTimeline;
  className?: string;
}

/** Minutes accumulated against the previous period, sessions, distance and best weight per exercise. */
export const MovementCard: React.FC<Props> = ({ isEn, hideNumbers, range, movement, timeline, className }) => {
  const words = periodWords(range, isEn);
  const { minutes, prevMinutes } = timeline;
  const total = range.totalDays;
  const place = (length: number) => Array.from({ length }, (_, i) => (total > 1 ? Math.min(1, i / (total - 1)) : 0));
  const ticks = niceTicks(Math.max(movement.minutes, movement.prevMinutes, 10));
  const every = { week: 1, month: 7, '3m': 31, year: 91 }[range.period];
  const marks = [];
  for (let i = 0; i < total; i += every) {
    const date = addDays(range.start, i);
    marks.push({
      at: total > 1 ? i / (total - 1) : 0,
      text: range.period === 'week' ? WEEKDAY_INITIALS[isEn ? 'en' : 'es'][(parseISODate(date).getDay() + 6) % 7] : shortDay(date, isEn),
    });
  }
  const heaviest = Math.max(1, ...movement.exerciseEvolution.flatMap((e) => [e.currentBestKg ?? 0, e.previousBestKg ?? 0])) * 1.06;

  return (
    <CareCard icon="fitness_center" tone="lila" title={isEn ? 'Movement' : 'Movimiento'} href="/routines" link={isEn ? 'Open' : 'Ver'} className={className}>
      <div className="flex flex-col gap-3">
        <p className="text-base text-muted-foreground tabular-nums">
          {hideNumbers ? (
            <><b className="block text-2xl font-semibold leading-tight tracking-tight text-foreground">{movement.qualitative}</b>{isEn ? 'Before' : 'Antes'}: {movement.qualitativePrev.toLowerCase()}</>
          ) : (
            <><b className="text-4xl font-semibold leading-none tracking-tight text-foreground">{num(movement.minutes, isEn)}</b> {isEn ? `minutes, ${num(movement.prevMinutes, isEn)} before` : `minutos, antes ${num(movement.prevMinutes, isEn)}`}</>
          )}
        </p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2"><svg viewBox="0 0 18 18" aria-hidden="true" className="size-[18px]"><path d="M1.5 9h15" stroke="var(--lila)" strokeWidth="3" strokeLinecap="round" /></svg>{words.now}</span>
          <span className="inline-flex items-center gap-2"><svg viewBox="0 0 18 18" aria-hidden="true" className="size-[18px]"><path d="M1 9h16" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="2 5" strokeLinecap="round" /></svg>{words.before}</span>
        </p>
      </div>

      <CurveChart
        label={isEn ? 'Minutes added up over the period' : 'Minutos acumulados en el periodo'}
        min={0}
        max={ticks[ticks.length - 1]}
        ticks={hideNumbers ? [] : ticks.map((v) => ({ value: v, text: num(v, isEn) }))}
        marks={marks}
        curves={[
          { x: place(minutes.length), y: minutes, color: 'var(--lila)', fill: 'var(--lila-soft)' },
          { x: place(prevMinutes.length), y: prevMinutes, color: 'var(--muted-foreground)', dashed: true },
        ]}
        read={(i) => {
          const day = shortDay(addDays(range.start, i), isEn);
          const prev = prevMinutes[i];
          if (hideNumbers) {
            if (prev == null) return [day];
            return [day, minutes[i] > prev ? (isEn ? 'Ahead of before' : 'Más que antes') : minutes[i] < prev ? (isEn ? 'Behind before' : 'Menos que antes') : (isEn ? 'Same as before' : 'Igual que antes')];
          }
          return [day, isEn ? `${num(minutes[i], isEn)} min in total` : `${num(minutes[i], isEn)} min en total`, ...(prev != null ? [`${isEn ? 'Before' : 'Antes'}: ${num(prev, isEn)} min`] : [])];
        }}
      />

      {!hideNumbers && (
        <div className="flex flex-wrap gap-x-7 gap-y-3 text-sm text-muted-foreground tabular-nums">
          <Figure icon="bolt" value={isEn ? count(movement.sessions, 'session', 'sessions', isEn) : count(movement.sessions, 'sesión', 'sesiones', isEn)} hint={`${isEn ? 'before' : 'antes'} ${movement.prevSessions}`} />
          {movement.knownDistanceKm != null && (
            <Figure icon="directions_walk" value={`${num(movement.knownDistanceKm, isEn, 2)} km`} hint={movement.prevKnownDistanceKm != null ? `${isEn ? 'before' : 'antes'} ${num(movement.prevKnownDistanceKm, isEn, 2)} km` : isEn ? 'logged distance' : 'distancia registrada'} />
          )}
        </div>
      )}

      {!hideNumbers && movement.exerciseEvolution.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-base font-semibold text-foreground">{isEn ? 'Your best weight per exercise' : 'Tu mejor peso por ejercicio'}</h3>
          <ul className="flex flex-col gap-1">
            {movement.exerciseEvolution.map((e) => {
              const now = ((e.currentBestKg ?? 0) / heaviest) * 100;
              const then = e.previousBestKg != null ? (e.previousBestKg / heaviest) * 100 : null;
              return (
                <li key={e.key} className="grid min-h-9 grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_auto] items-center gap-3 text-sm">
                  <span className="text-foreground leading-tight">{e.name}</span>
                  <span aria-hidden="true" className="relative h-4 bg-[radial-gradient(circle,var(--border-separator)_1.5px,transparent_2px)] bg-[length:12px_16px] bg-[position:0_50%]">
                    {then != null && (
                      <>
                        <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-lila" style={{ left: `${Math.min(now, then)}%`, width: `${Math.abs(now - then)}%` }} />
                        <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-card ring-2 ring-inset ring-lila" style={{ left: `${then}%` }} />
                      </>
                    )}
                    <span className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lila" style={{ left: `${now}%` }} />
                  </span>
                  <span className="min-w-[5.75rem] text-right font-semibold text-foreground tabular-nums">
                    {num(e.currentBestKg ?? 0, isEn)} kg
                    {e.deltaKg != null && e.deltaKg !== 0 && <small className="ml-1 text-[13px] font-medium text-muted-foreground">{e.deltaKg > 0 ? '+' : '−'}{num(Math.abs(e.deltaKg), isEn)}</small>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </CareCard>
  );
};

export const Figure: React.FC<{ icon: string; value: string; hint: string }> = ({ icon, value, hint }) => (
  <div className="flex items-center gap-2.5 text-sm leading-tight text-muted-foreground tabular-nums">
    <span aria-hidden="true" className="size-11 shrink-0 rounded-full grid place-items-center bg-[var(--c1)] text-[var(--ct)]"><Icon name={icon} size={22} /></span>
    <span><b className="block text-xl font-semibold leading-tight tracking-tight text-foreground">{value}</b>{hint}</span>
  </div>
);
