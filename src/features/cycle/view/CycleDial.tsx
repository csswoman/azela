import React from 'react';
import { PHASE_STYLE } from '@/features/cycle/patterns/phaseStyle';
import { addDays, parseLocalDate, type CycleEstimate } from '@/lib/cycle/cycleEngine';
import { cycleArc } from '@/lib/cycle/cycleView';
import { dialArc, dialPoint } from '@/lib/cycle/patternsView';
import { fmtDay, type Lang } from './shared';

const C = 130, R = 100;

/** The current cycle as an arc: phases already lived are thick, and the dotted end is when the period may arrive. */
export const CycleDial: React.FC<{ day: number; start: string; estimate: CycleEstimate; plain?: boolean; lang: Lang }> = ({ day, start, estimate, plain, lang }) => {
  const es = lang === 'es';
  const { phases, window } = cycleArc(estimate);
  const max = Math.max(window.to, day);
  const arc = (from: number, to: number) => dialArc(R, from, to, max, C, C);
  const point = (at: number) => dialPoint(R, at, max, C, C);
  const last = fmtDay(addDays(parseLocalDate(start), window.to), lang);
  const [startX, startY] = point(0);
  const [x, y] = point(day - 0.5);
  // Without ovulation (hormonal contraception) there are no phases to tell apart.
  const stretches = plain ? [{ phase: 'menstrual' as const, from: 0, to: phases[0].to }, { phase: null, from: phases[0].to, to: window.from }] : phases;
  const lived = day - 0.5;
  const text = es
    ? `Día ${day} de tu ciclo. Tu regla podría llegar entre el día ${window.from + 1} y el ${window.to + 1}, hasta el ${last}.`
    : `Day ${day} of your cycle. Your period could start between day ${window.from + 1} and day ${window.to + 1}, until ${last}.`;
  return (
    <div className="relative mx-auto w-full max-w-[280px]">
      <svg viewBox="16 16 228 200" role="img" aria-label={text} fill="none" className="block w-full">
        {window.to > lived && <path d={arc(Math.max(window.from, lived), window.to)} stroke="var(--rosa)" strokeWidth="9" strokeDasharray="3 6" opacity=".65" />}
        {stretches.map((p) => {
          const color = p.phase ? PHASE_STYLE[p.phase].color : 'var(--border-empty)';
          return (
            <g key={`${p.phase}${p.from}`} stroke={color}>
              <path d={arc(p.from, p.to)} strokeWidth="8" opacity=".4" />
              {lived > p.from && <path d={arc(p.from, Math.min(p.to, lived))} strokeWidth="17" />}
            </g>
          );
        })}
        {lived > window.from && <path d={arc(window.from, lived)} stroke={plain ? 'var(--border-empty)' : PHASE_STYLE.luteal.color} strokeWidth="17" />}
        <circle cx={startX} cy={startY} r="8.5" fill={PHASE_STYLE.menstrual.color} />
        <circle cx={x} cy={y} r="13" fill="var(--foreground)" stroke="var(--card)" strokeWidth="4" />
        <circle cx={x} cy={y} r="4.5" fill="var(--card)" />
      </svg>
      <div aria-hidden="true" className="absolute inset-x-0 top-[29%] text-center text-[15px] leading-none text-muted-foreground">
        {es ? 'Día' : 'Day'}<b className="block text-[64px] font-semibold leading-none tracking-[-0.05em] text-foreground">{day}</b>
      </div>
      {day <= window.to && <span aria-hidden="true" className="absolute inset-x-0 bottom-0.5 text-center text-[13px] text-muted-foreground">{es ? `hasta el ${last}` : `until ${last}`}</span>}
    </div>
  );
};
