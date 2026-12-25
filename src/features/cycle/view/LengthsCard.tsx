'use client';

import React, { useMemo } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { card, linkBtn } from '@/components/ui/classes';
import { PointChart } from '@/features/health/pmos/visuals';
import { MAX_REGULAR_DIFFERENCE, NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN, NORMAL_PERIOD_MAX, NORMAL_PERIOD_MIN, type CycleAnalysis } from '@/lib/cycle/cycleAnalysis';
import { parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { eventsInRange, LIFE_EVENT_LABELS, type LifeEvent } from '@/lib/cycle/lifeEvents';
import { cycleSummary, type CycleInterval } from '@/lib/cycle/patternsView';
import { daysText, fmtDay, sub, Tile, type Lang } from './shared';

interface Props {
  lang: Lang;
  cycles: CycleInterval[];
  open: { start: string; day: number } | null;
  analysis: CycleAnalysis;
  usualLength: number;
  events: LifeEvent[];
  /** Start of the cycle read in the summary below. */
  picked: string | null;
  onPick: (start: string) => void;
  periodCount: number;
  onSeeAll: () => void;
  className?: string;
}

/** How long each cycle has been, with the one in progress at the end. */
export const LengthsCard: React.FC<Props> = ({ lang, cycles, open, analysis, usualLength, events, picked, onPick, periodCount, onSeeAll, className = '' }) => {
  const es = lang === 'es';
  const { shortest, longest, total } = cycleSummary(cycles);
  const items = [...cycles.map((c) => ({ start: c.start, end: c.next, length: c.length, counted: c.counted, ok: c.status === 'typical' })), ...(open ? [{ start: open.start, end: toISODate(new Date()), length: open.day, counted: true, ok: false }] : [])];
  const max = Math.max(45, ...items.map((i) => i.length)) * 1.08;
  const x = (i: number) => (items.length > 1 ? 0.05 + (i / (items.length - 1)) * 0.9 : 0.5);
  const month = useMemo(() => new Intl.DateTimeFormat(lang, { month: 'short' }), [lang]);
  const typical = es ? 'dentro de lo típico' : 'within the typical range', unusual = es ? 'fuera de lo típico' : 'outside the typical range';
  const uncounted = cycles.some((c) => !c.counted);
  const marked = items.map((c) => eventsInRange(events, c.start, c.end)[0]);

  return (
    <section className={`${card} flex min-w-0 flex-col ${className}`} aria-labelledby="cycle-lengths-title">
      <div className="flex items-start justify-between gap-2">
        <h2 id="cycle-lengths-title" className="text-2xl font-semibold leading-[1.15] tracking-[-0.025em] text-foreground text-balance">
          {!cycles.length ? (es ? 'Registra otra regla para ver cuánto dura tu ciclo' : 'Log another period to see how long your cycle is')
            : shortest === null || longest === null ? (es ? 'Tus ciclos' : 'Your cycles')
              : shortest === longest ? (es ? `Tu ciclo reciente duró ${shortest} días` : `Your recent cycle took ${shortest} days`)
                : es ? `Tus ciclos recientes duran entre ${shortest} y ${longest} días` : `Your recent cycles take between ${shortest} and ${longest} days`}
        </h2>
        <InfoTooltip label={es ? 'Sobre la duración del ciclo' : 'About cycle length'} className="!-my-1.5 -mr-2 !size-11">
          <p>{es ? 'Tu ciclo se cuenta desde el primer día de una regla hasta el primer día de la siguiente.' : 'Your cycle is counted from the first day of one period to the first day of the next.'}</p>
          <p>{es
            ? `Un ciclo de ${NORMAL_CYCLE_MIN} a ${NORMAL_CYCLE_MAX} días es típico. Una diferencia de hasta ${MAX_REGULAR_DIFFERENCE} días entre tu ciclo más corto y el más largo sigue siendo regular.`
            : `A cycle of ${NORMAL_CYCLE_MIN} to ${NORMAL_CYCLE_MAX} days is typical. A difference of up to ${MAX_REGULAR_DIFFERENCE} days between your shortest and longest cycle is still regular.`}</p>
          <p>{es ? `Una regla dura normalmente entre ${NORMAL_PERIOD_MIN} y ${NORMAL_PERIOD_MAX} días.` : `A period usually lasts between ${NORMAL_PERIOD_MIN} and ${NORMAL_PERIOD_MAX} days.`}</p>
        </InfoTooltip>
      </div>
      {cycles.length > 0 && <p className={`${sub} mt-1`}>{es ? 'Toca un punto para ver ese ciclo.' : 'Tap a point to see that cycle.'}</p>}

      <div className="my-auto pt-2">
        <PointChart
          label={es ? 'Duración de tus ciclos' : 'Length of your cycles'} min={0} max={max} height={210}
          band={{ from: NORMAL_CYCLE_MIN, to: NORMAL_CYCLE_MAX, text: es ? `Habitual, ${NORMAL_CYCLE_MIN} a ${NORMAL_CYCLE_MAX} días` : `Usual, ${NORMAL_CYCLE_MIN} to ${NORMAL_CYCLE_MAX} days` }}
          ticks={[60, 90, 120].filter((v) => v < max * 0.96)}
          selected={items.findIndex((c) => c.start === picked)} onSelect={(i) => onPick(items[i].start)}
          series={[{ id: 'cycles', tone: 'rosa', filled: true, openEnd: !!open, points: items.map((c, i) => {
            const current = !!open && i === items.length - 1;
            return {
              x: x(i), y: c.length, show: true, text: String(c.length), open: current || !c.counted, tone: current ? 'rosa' : c.ok ? 'verde' : 'durazno',
              label: [es ? `Ciclo del ${fmtDay(c.start, lang)}` : `Cycle from ${fmtDay(c.start, lang)}`, current ? (es ? `en curso, día ${c.length}` : `in progress, day ${c.length}`) : daysText(c.length, lang), ...(c.counted ? [] : [es ? 'no cuenta en tus estimaciones' : 'not counted in your estimates'])].join(', '),
            };
          }) }]}
          xLabels={items.map((c, i) => ({ x: x(i), text: month.format(parseLocalDate(c.start)).replace('.', '') }))}
          className={max > 63 ? '' : '!ml-2'}
        />
        {marked.some(Boolean) && (
          <div className={`relative mr-2 h-6 ${max > 63 ? 'ml-8' : 'ml-2'}`}>
            {marked.map((e, i) => e && <span key={items[i].start} role="img" aria-label={`${LIFE_EVENT_LABELS[e.category][lang]}, ${fmtDay(e.date, lang)}`} className="absolute -translate-x-1/2 text-agua-ink" style={{ left: `${x(i) * 100}%` }}><Icon name={LIFE_EVENT_LABELS[e.category].icon} size={18} /></span>)}
          </div>
        )}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        <Tile tone="durazno" icon="sync" value={total ? daysText(usualLength, lang) : '–'} note={cycles.length ? (analysis.cycleRating === 'normal' ? typical : unusual) : undefined}>{es ? 'Tu duración habitual' : 'Your usual length'}</Tile>
        <Tile tone="rosa" icon="water_drop" value={analysis.periodLengths.length ? daysText(analysis.periodMean, lang) : '–'} note={analysis.periodLengths.length ? (analysis.periodRating === 'normal' ? typical : unusual) : undefined}>
          {analysis.periodLengths.length ? (es ? 'Duración media de tu regla' : 'Average period length') : es ? 'Marca el último día de tu regla para ver cuánto dura' : 'Mark the last day of your period to see how long it lasts'}
        </Tile>
        <Tile tone="lila" icon="swap_horiz" value={cycles.length ? (Math.min(...cycles.map((c) => c.length)) === Math.max(...cycles.map((c) => c.length)) ? daysText(cycles[0].length, lang) : `${Math.min(...cycles.map((c) => c.length))} ${es ? 'a' : 'to'} ${daysText(Math.max(...cycles.map((c) => c.length)), lang)}`) : '–'}>{es ? 'Más corto y más largo' : 'Shortest and longest'}</Tile>
      </dl>
      {(uncounted || (cycles.length > 0 && analysis.cycleRating === 'abnormal')) && (
        <p className={`${sub} mt-3`}>
          {uncounted && (es ? 'Los puntos huecos son intervalos de menos de 15 o más de 120 días: no los usamos para estimar tus fechas. ' : 'Hollow points are intervals under 15 or over 120 days: they are left out of your estimates. ')}
          {analysis.cycleRating === 'abnormal' && (es ? 'Si tus ciclos siguen fuera de lo típico, coméntalo con tu profesional de salud.' : 'If your cycles stay outside the typical range, mention it to your healthcare professional.')}
        </p>
      )}
      <button type="button" onClick={onSeeAll} className={`${linkBtn} mt-1 self-start`}>
        {es ? (periodCount === 1 ? 'Ver tu periodo' : `Ver tus ${periodCount} periodos`) : periodCount === 1 ? 'See your period' : `See your ${periodCount} periods`}<Icon name="chevron_right" size={16} />
      </button>
    </section>
  );
};
