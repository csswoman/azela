'use client';

import React, { useId } from 'react';
import { progressSummary, type MeasureKey, type ProgressPoint } from '@/lib/body/progress';
import { CurveChart } from '@/components/ui/CurveChart';
import { Icon } from '@/components/ui/Icon';
import { daysBetweenISO } from '@/lib/cycle/cycleEngine';
import { fmtNum, fmtShortDate, measureHow, measureInfo, measureLabel, signed } from './measureText';

interface BodyEvolutionCardProps {
  isEn: boolean;
  measure: MeasureKey;
  points: ProgressPoint[];
  /** Profile starting weight, used as the first weight point for the summary. */
  weightStart: ProgressPoint | null;
  /** Weights worth marking on the chart: the first milestone or the goal. */
  target: { value: number; label: string } | null;
  /** How fast the weight is changing. */
  pace: { text: string; warn: boolean } | null;
  entryCount: number;
  onLog: () => void;
  onShowEntries: () => void;
  /** Mentions the PMOS kit, which reads the same entries. */
  showPmos: boolean;
  className?: string;
}

/** How one measure changed over time. */
export const BodyEvolutionCard: React.FC<BodyEvolutionCardProps> = ({ isEn, measure, points, weightStart, target, pace, entryCount, onLog, onShowEntries, showPmos, className = '' }) => {
  const id = useId();
  const { unit } = measureInfo(measure);
  const label = measureLabel(measure, isEn);
  const name = label.toLowerCase();
  const summary = progressSummary(points, measure === 'weight_kg' ? weightStart : null);
  const amount = (n: number) => `${fmtNum(n, isEn)} ${unit}`;

  const title = !summary
    ? isEn ? `No ${name} entries yet` : `Aún no hay registros de ${name}`
    : summary.days === 0
      ? isEn ? `${label}: ${amount(summary.latest.value)} on ${fmtShortDate(summary.latest.date, isEn)}` : `${label}: ${amount(summary.latest.value)} el ${fmtShortDate(summary.latest.date, isEn)}`
      : summary.change === 0
        ? isEn ? `Your ${name} is the same after ${summary.days} days` : `Tu ${name} sigue igual en ${summary.days} días`
        : isEn
          ? `Your ${name} is ${summary.change < 0 ? 'down' : 'up'} ${amount(Math.abs(summary.change))} in ${summary.days} days`
          : `${summary.change < 0 ? 'Bajaste' : 'Subiste'} ${amount(Math.abs(summary.change))} de ${name} en ${summary.days} días`;
  const detail = summary && (summary.days > 0
    ? isEn
      ? `From ${amount(summary.start.value)} on ${fmtShortDate(summary.start.date, isEn)}, ${signed(summary.changePercent, isEn)}%`
      : `Desde ${amount(summary.start.value)} el ${fmtShortDate(summary.start.date, isEn)}, ${signed(summary.changePercent, isEn)} %`
    : isEn ? 'Your line starts with a second entry.' : 'Con un segundo registro empieza tu línea.');

  const chart = (() => {
    if (!points.length) return null;
    const values = points.map((p) => p.value);
    // A target far from the readings would flatten the line: it is only drawn when it fits.
    const span = Math.max(...values) - Math.min(...values);
    const showTarget = target && Math.min(...values.map((v) => Math.abs(v - target.value))) <= Math.max(4, span * 1.5) ? target : null;
    if (showTarget) values.push(showTarget.value);
    const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.18);
    const min = Math.floor(Math.min(...values) - pad);
    const max = Math.ceil(Math.max(...values) + pad);
    const last = points.length - 1;
    const total = daysBetweenISO(points[0].date, points[last].date) || 1;
    const x = points.map((p) => (last > 0 ? 0.04 + (0.92 * daysBetweenISO(points[0].date, p.date)) / total : 0.5));
    // Dates are written from both ends inwards, only where they fit.
    const marks: { at: number; text: string }[] = [];
    for (const i of [0, last, ...points.keys()]) {
      if (marks.every((m) => Math.abs(m.at - x[i]) > 0.2)) marks.push({ at: x[i], text: fmtShortDate(points[i].date, isEn) });
    }
    return (
      <CurveChart
        className="h-64 lg:h-auto lg:min-h-72 lg:flex-1"
        label={isEn ? `${label} over time` : `Evolución de ${name}`}
        min={min}
        max={max}
        ticks={[...new Set([min, Math.round((min + max) / 2), max])].map((v) => ({ value: v, text: fmtNum(v, isEn) }))}
        marks={marks}
        lines={showTarget ? [{ value: showTarget.value, text: `${showTarget.label}, ${amount(showTarget.value)}` }] : []}
        curves={[{
          x,
          y: points.map((p) => p.value),
          color: 'var(--rosa)',
          dots: points.length <= 24,
          labels: [...new Set([0, last])].map((index) => ({ index, text: fmtNum(points[index].value, isEn) })),
        }]}
        read={(i) => [fmtShortDate(points[i].date, isEn), amount(points[i].value), ...(i > 0 ? [`${signed(Math.round((points[i].value - points[i - 1].value) * 10) / 10, isEn)} ${unit}`] : [])]}
      />
    );
  })();

  return (
    <section aria-labelledby={id} className={`rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div aria-live="polite" className="min-w-0 flex-1 basis-56">
          <h2 id={id} className="text-xl sm:text-[1.375rem] font-semibold leading-tight tracking-tight text-foreground text-balance tabular-nums">{title}</h2>
          {detail && <p className="mt-1 text-sm text-muted-foreground tabular-nums">{detail}</p>}
        </div>
        {entryCount > 0 && (
          <button type="button" onClick={onShowEntries} className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold text-foreground hover:bg-segmented transition-colors cursor-pointer">
            <Icon name="edit" size={18} />
            {isEn ? `View and edit (${entryCount})` : `Ver y editar (${entryCount})`}
          </button>
        )}
      </div>
      {chart ?? (
        <div className="m-auto flex flex-col items-center gap-4 py-6 text-center">
          <span aria-hidden="true" className="grid size-16 place-items-center rounded-full bg-rosa-soft text-vino"><Icon name="straighten" size={30} /></span>
          <p className="max-w-[34ch] text-sm text-muted-foreground text-pretty">{measureHow(measure, isEn)}</p>
          <button type="button" onClick={onLog} className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover transition-colors cursor-pointer">
            {isEn ? `Log ${name}` : `Registrar ${name}`}
          </button>
        </div>
      )}
      {pace && (
        <p className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm text-foreground text-pretty ${pace.warn ? 'bg-durazno-soft' : 'bg-verde-soft'}`}>
          <Icon name={pace.warn ? 'warning' : 'directions_walk'} size={22} className={pace.warn ? 'text-durazno-ink' : 'text-verde-ink'} />
          {pace.text}
        </p>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {showPmos
          ? (isEn
              ? 'This data is shared with the measurements in the PMOS section. Your energy, cycle and glucose count as much as the scale.'
              : 'Estos datos se comparten con las medidas de la sección SOMP. Tu energía, tu ciclo y tu glucosa cuentan tanto como la báscula.')
          : (isEn
              ? 'Your energy, your cycle and how you feel count as much as the scale.'
              : 'Tu energía, tu ciclo y cómo te sientes cuentan tanto como la báscula.')}
      </p>
    </section>
  );
};
