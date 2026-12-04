'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { MEASURES, progressSummary, type MeasureKey, type ProgressPoint } from '@/lib/body/progress';
import { LineChart } from '@/components/ui/LineChart';
import { Icon } from '@/components/ui/Icon';
import { fmtDate, fmtNum, measureInfo, measureLabel, signed } from './measureText';

interface BodyEvolutionCardProps {
  isEn: boolean;
  series: Record<MeasureKey, ProgressPoint[]>;
  /** Profile starting weight, used as the first weight point for the summary. */
  weightStart: ProgressPoint | null;
  goalWeightKg: number | null;
  /** Entries that hold at least one body measure, oldest first. */
  entries: PMOSMetricEntry[];
  onRemove: (id: string) => Promise<void> | void;
  /** Opens a reading in the log form to change it. */
  onEdit: (entry: PMOSMetricEntry) => void;
  /** Reading open in the log form, highlighted in the list. */
  editingId?: string | null;
  /** Mentions the PMOS kit, which reads the same entries. */
  showPmos: boolean;
}

/** Always offered, even before they have data; the rest appear once logged. */
const PRIMARY: MeasureKey[] = ['weight_kg', 'waist_cm', 'hip_cm', 'abdomen_cm'];

/** Width of an element, kept up to date. */
function useWidth<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Chart of one measure over time, with a picker and the list of entries. */
export const BodyEvolutionCard: React.FC<BodyEvolutionCardProps> = ({ isEn, series, weightStart, goalWeightKg, entries, onRemove, onEdit, editingId, showPmos }) => {
  const id = useId();
  const [selected, setSelected] = useState<MeasureKey>('weight_kg');
  const [showEntries, setShowEntries] = useState(false);
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>(600);

  const options = MEASURES.filter((m) => PRIMARY.includes(m.key) || series[m.key].length > 0);
  const info = measureInfo(selected);
  const label = measureLabel(selected, isEn);
  const points = series[selected];
  const summary = progressSummary(points, selected === 'weight_kg' ? weightStart : null);
  const count = points.length;

  return (
    <section aria-labelledby={`${id}-title`} className="bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`${id}-title`} className="text-foreground text-xl font-semibold tracking-tight">
          {isEn ? 'Evolution' : 'Evolución'}
        </h2>
        <div role="group" aria-label={isEn ? 'Measurement' : 'Medida'} className="flex gap-1 bg-segmented p-1 rounded-full overflow-x-auto scrollbar-hide max-w-full">
          {options.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={selected === m.key}
              onClick={() => setSelected(m.key)}
              className={`shrink-0 min-h-10 px-4 rounded-full text-sm transition-colors ${
                selected === m.key ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {measureLabel(m.key, isEn)}
            </button>
          ))}
        </div>
      </div>

      <div ref={chartRef} className="rounded-2xl bg-secondary px-3 py-4 sm:px-5 min-h-60 flex items-center justify-center">
        {count > 0 ? (
          <LineChart
            points={points}
            unit={info.unit}
            width={chartWidth}
            height={240}
            className="w-full h-auto"
            goal={selected === 'weight_kg' ? goalWeightKg : null}
            goalLabel={isEn ? 'Goal' : 'Meta'}
          />
        ) : (
          <p className="text-sm text-muted-foreground text-center text-pretty max-w-xs">
            {isEn
              ? `No ${label.toLowerCase()} entries yet. Log one to see how it changes.`
              : `Aún no hay registros de ${label.toLowerCase()}. Regístrala para ver cómo cambia.`}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-base text-foreground tabular-nums text-pretty">
            {!summary
              ? (isEn ? `${label}: no entries yet.` : `${label}: sin registros aún.`)
              : summary.days > 0
                ? (isEn
                    ? `${label}: from ${fmtNum(summary.start.value, isEn)} to ${fmtNum(summary.latest.value, isEn)} ${info.unit} (${signed(summary.change, isEn)} ${info.unit}) over ${summary.days} days.`
                    : `${label}: de ${fmtNum(summary.start.value, isEn)} a ${fmtNum(summary.latest.value, isEn)} ${info.unit} (${signed(summary.change, isEn)} ${info.unit}) en ${summary.days} días.`)
                : (isEn
                    ? `${label}: ${fmtNum(summary.latest.value, isEn)} ${info.unit}. Log a second entry to see changes.`
                    : `${label}: ${fmtNum(summary.latest.value, isEn)} ${info.unit}. Registra un segundo dato para ver cambios.`)}
          </p>
          {entries.length > 0 && (
            <button
              type="button"
              aria-expanded={showEntries}
              aria-controls={`${id}-entries`}
              onClick={() => setShowEntries((v) => !v)}
              className="min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold text-foreground hover:bg-accent inline-flex items-center gap-1.5 tabular-nums transition-colors"
            >
              <Icon name={showEntries ? 'expand_less' : 'edit'} size={16} />
              {showEntries
                ? (isEn ? 'Hide entries' : 'Ocultar registros')
                : isEn
                  ? `View and edit (${entries.length})`
                  : `Ver y editar (${entries.length})`}
            </button>
          )}
        </div>

        {showEntries && (
          <ul id={`${id}-entries`} className="flex flex-col divide-y divide-border border-y border-border max-h-64 overflow-y-auto">
            {[...entries].reverse().map((e) => {
              const linked = e.glucose_mg_dl != null || e.insulin_uiu_ml != null || e.systolic != null;
              const when = fmtDate(e.date, isEn);
              return (
                <li key={e.id} className={`py-2 flex items-center justify-between gap-3 text-sm text-muted-foreground ${editingId === e.id ? 'bg-secondary -mx-2 px-2 rounded-xl' : ''}`}>
                  <span className="text-pretty min-w-0">
                    <strong className="text-foreground">{when}</strong>
                    {MEASURES.filter((m) => e[m.key] != null)
                      .map((m) => ` · ${measureLabel(m.key, isEn).toLowerCase()} ${fmtNum(Number(e[m.key]), isEn)} ${m.unit}`)
                      .join('')}
                  </span>
                  <span className="shrink-0 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      className="min-h-10 px-3 rounded-full text-foreground hover:bg-secondary inline-flex items-center gap-1.5"
                      aria-label={isEn ? `Edit entry from ${when}` : `Editar registro del ${when}`}
                    >
                      <Icon name="edit" size={15} />
                      <span className="max-sm:sr-only">{isEn ? 'Edit' : 'Editar'}</span>
                    </button>
                    {linked ? (
                      // The same row holds glucose or blood pressure: it is deleted from the PMOS kit, not here.
                      <span className="px-2 text-xs" title={isEn ? 'Includes glucose or BP: delete it in the PMOS kit' : 'Incluye glucosa o presión: se elimina desde el Kit de SOMP'}>
                        {isEn ? 'With glucose/BP' : 'Con glucosa/presión'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRemove(e.id)}
                        className="min-h-10 px-3 rounded-full text-destructive hover:bg-secondary inline-flex items-center gap-1.5"
                        aria-label={isEn ? `Delete entry from ${when}` : `Eliminar registro del ${when}`}
                      >
                        <Icon name="delete" size={15} />
                        <span className="max-sm:sr-only">{isEn ? 'Delete' : 'Eliminar'}</span>
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <p className="text-sm text-muted-foreground text-pretty">
          {showPmos
            ? (isEn
                ? 'This data is shared with the measurements section of the PMOS Toolkit. Your energy, cycle and glucose count as much as the scale.'
                : 'Estos datos se comparten con la sección de medidas del Kit de SOMP. Tu energía, tu ciclo y tu glucosa cuentan tanto como la báscula.')
            : (isEn
                ? 'Your energy, your cycle and how you feel count as much as the scale.'
                : 'Tu energía, tu ciclo y cómo te sientes cuentan tanto como la báscula.')}
        </p>
      </div>
    </section>
  );
};
