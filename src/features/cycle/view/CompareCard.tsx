'use client';

import React, { useMemo, useState } from 'react';
import { card } from '@/components/ui/classes';
import { TONES } from '@/features/health/pmos/visuals';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN } from '@/lib/cycle/cycleAnalysis';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { dialArc, dialPoint, dialSector, type CycleInterval } from '@/lib/cycle/patternsView';
import { daysText, sub, title, type Lang } from './shared';

/** One color per cycle, so each keeps its own while the choice changes. */
const COLORS = [TONES.agua.color, TONES.rosa.color, TONES.lila.color, TONES.durazno.color, TONES.verde.color, 'var(--foreground)'];
const DEFAULT_SHOWN = 4;

/** Several cycles from day 1, one arc each. */
export const CompareCard: React.FC<{ lang: Lang; cycles: CycleInterval[]; className?: string }> = ({ lang, cycles, className = '' }) => {
  const es = lang === 'es';
  const [chosen, setChosen] = useState<string[] | null>(null);
  const kept = chosen && cycles.filter((c) => chosen.includes(c.start));
  const shown = kept?.length ? kept : cycles.slice(-DEFAULT_SHOWN);
  const max = Math.max(NORMAL_CYCLE_MAX, ...shown.map((c) => c.length));
  const inner = 100 - shown.length * 14 + 2;
  const color = (c: CycleInterval) => COLORS[cycles.indexOf(c) % COLORS.length];
  const name = useMemo(() => {
    const long = new Intl.DateTimeFormat(lang, { month: 'long' }), short = new Intl.DateTimeFormat(lang, { month: 'short' });
    return (iso: string) => {
      const d = parseLocalDate(iso);
      const text = d.getFullYear() === new Date().getFullYear() ? long.format(d) : `${short.format(d).replace('.', '')} ${d.getFullYear()}`;
      return text.charAt(0).toUpperCase() + text.slice(1);
    };
  }, [lang]);
  const read = (c: CycleInterval) => daysText(c.length, lang) + (c.bleedDays === null ? '' : es ? `, ${c.bleedDays} de regla` : `, ${c.bleedDays} bleeding`);
  const toggle = (start: string) => {
    const now = shown.map((c) => c.start);
    const next = now.includes(start) ? now.filter((s) => s !== start) : [...now, start];
    if (next.length) setChosen(next);
  };
  return (
    <section className={`${card} flex min-w-0 flex-col ${className}`} aria-labelledby="cycle-compare-title">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="cycle-compare-title" className={title}>{es ? 'Compara tus ciclos' : 'Compare your cycles'}</h2>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{es ? `${shown.length} de ${cycles.length} ciclos` : `${shown.length} of ${cycles.length} cycles`}</span>
      </div>
      <p className={`${sub} mt-1`}>{es ? 'Todos empiezan en el día 1. El tramo intenso son tus días de regla.' : 'They all start on day 1. The solid stretch is your period.'}</p>
      <div className="my-auto grid items-center gap-4 pt-3 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:max-xl:grid-cols-1">
        <svg viewBox="0 -8 260 230" role="img" aria-label={shown.map((c) => `${name(c.start)}: ${read(c)}`).join('. ')} fill="none" className="mx-auto block w-full max-w-[300px]">
          <path d={dialSector(inner, 109, NORMAL_CYCLE_MIN - 1, NORMAL_CYCLE_MAX, max)} className="fill-verde-soft-alt" />
          {shown.map((c, i) => {
            const line = { stroke: color(c), strokeWidth: 10, strokeLinecap: 'round' as const };
            return (
              <g key={c.start}>
                <path d={dialArc(100 - i * 14, 0.8, Math.max(1, c.length - 0.8), max)} {...line} opacity=".32" />
                {c.bleedDays !== null && <path d={dialArc(100 - i * 14, 0.8, Math.max(1, c.bleedDays - 0.4), max)} {...line} />}
              </g>
            );
          })}
          {[NORMAL_CYCLE_MIN, NORMAL_CYCLE_MAX, ...(max > 42 ? [max] : [])].map((v) => { const [x, y] = dialPoint(119, v, max); return <text key={v} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="13" className="fill-muted-foreground">{v}</text>; })}
        </svg>
        <div>
          <div role="group" aria-label={es ? 'Ciclos que quieres comparar' : 'Cycles to compare'} className="grid grid-cols-2 gap-2">
            {cycles.map((c) => {
              const on = shown.includes(c);
              return (
                <button key={c.start} type="button" aria-pressed={on} onClick={() => toggle(c.start)}
                  className={`flex min-h-[60px] min-w-0 cursor-pointer items-center gap-2.5 rounded-[20px] px-3 py-2 text-left text-[15px] leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary'}`}>
                  <i aria-hidden="true" className="size-4 shrink-0 rounded-full border-[3px]" style={{ borderColor: color(c), background: on ? color(c) : undefined }} />
                  <span className="min-w-0"><b className="block font-semibold">{name(c.start)}</b><span className="text-[13px] text-muted-foreground">{read(c)}</span></span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[13px] text-muted-foreground"><span aria-hidden="true" className="h-2.5 w-4 rounded-full bg-verde/40" />{es ? `Rango habitual, ${NORMAL_CYCLE_MIN} a ${NORMAL_CYCLE_MAX} días` : `Usual range, ${NORMAL_CYCLE_MIN} to ${NORMAL_CYCLE_MAX} days`}</p>
        </div>
      </div>
    </section>
  );
};
