'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { MEASURES, bodyEntryOn, type BodyValues, type MeasureKey, type ProgressPoint } from '@/lib/body/progress';
import type { SaveResult } from '@/hooks/useBodyData';
import { todayLocal } from '@/features/health/pmos/shared';
import { Stepper } from './Stepper';
import { fmtDate, measureHow, measureLabel } from './measureText';

interface LogMeasuresCardProps {
  id: string;
  isEn: boolean;
  series: Record<MeasureKey, ProgressPoint[]>;
  /** All readings, to tell when the chosen day already has one. */
  entries: PMOSMetricEntry[];
  saving: boolean;
  error: string | null;
  /** Saves a new reading, merged into the day's reading when there is one. */
  onSave: (date: string, values: BodyValues) => Promise<SaveResult>;
  /** Reading being edited; null logs a new one. Remount (key) when it changes. */
  editing?: PMOSMetricEntry | null;
  onEdit?: (original: PMOSMetricEntry, date: string, values: BodyValues) => Promise<SaveResult>;
  onCancelEdit?: () => void;
}

/** Typical starting points when a measure has never been logged. */
const START: Record<MeasureKey, number> = {
  weight_kg: 65, waist_cm: 80, abdomen_cm: 90, hip_cm: 100, chest_cm: 92, arm_cm: 30, thigh_cm: 55,
};
const RANGE: Record<'kg' | 'cm', { min: number; max: number; step: number }> = {
  kg: { min: 30, max: 250, step: 0.1 },
  cm: { min: 15, max: 200, step: 0.5 },
};

const last = (points: ProgressPoint[]) => (points.length ? points[points.length - 1].value : null);
const ALL_KEYS = MEASURES.map((m) => m.key);

/** Form to log today's weight plus only the measurements taken today, or to edit a past reading. */
export const LogMeasuresCard: React.FC<LogMeasuresCardProps> = ({
  id, isEn, series, entries, saving, error, onSave, editing, onEdit, onCancelEdit,
}) => {
  const dateId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [active, setActive] = useState<MeasureKey[]>(() =>
    editing ? ALL_KEYS.filter((k) => editing[k] != null) : ['weight_kg']
  );
  const [values, setValues] = useState<BodyValues>(() =>
    editing
      ? Object.fromEntries(ALL_KEYS.map((k) => [k, editing[k] != null ? Number(editing[k]) : null]))
      : { weight_kg: last(series.weight_kg) }
  );
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Opening a reading to edit brings the form into view.
  useEffect(() => {
    if (!editing) return;
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    sectionRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  }, [editing]);

  const add = (key: MeasureKey) => {
    setActive((a) => ALL_KEYS.filter((k) => a.includes(k) || k === key));
    setValues((v) => ({ ...v, [key]: v[key] ?? last(series[key]) }));
    setMsg(null);
  };
  const remove = (key: MeasureKey) => {
    setActive((a) => a.filter((k) => k !== key));
    setMsg(null);
  };

  // A new save on a day that already has a reading is merged into it.
  const sameDay = !editing ? bodyEntryOn(entries, date) : null;

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const parsed = Object.fromEntries(
      ALL_KEYS.map((k) => [k, active.includes(k) ? values[k] ?? null : null])
    ) as Record<MeasureKey, number | null>;
    if (ALL_KEYS.every((k) => parsed[k] == null)) {
      setMsg({ ok: false, text: isEn ? 'Enter at least one measurement.' : 'Escribe al menos una medida.' });
      return;
    }
    setMsg(null);
    const res = editing && onEdit ? await onEdit(editing, date, parsed) : await onSave(date, parsed);
    if (!res.ok) {
      if ('message' in res && res.message === 'date-taken') {
        setMsg({
          ok: false,
          text: isEn
            ? `There is already a reading on ${fmtDate(date, isEn)}. Edit that one instead.`
            : `Ya hay un registro el ${fmtDate(date, isEn)}. Edita ese en su lugar.`,
        });
      }
      return;
    }
    if (editing) { onCancelEdit?.(); return; }
    setActive(['weight_kg']);
    setValues({ weight_kg: parsed.weight_kg ?? last(series.weight_kg) });
    setMsg({
      ok: true,
      text: res.updated
        ? (isEn ? `Updated your reading for ${fmtDate(date, isEn)}.` : `Actualizamos tu registro del ${fmtDate(date, isEn)}.`)
        : (isEn ? 'Saved. Your progress has been updated.' : 'Guardado. Tu progreso se actualizó.'),
    });
  };

  const available = MEASURES.filter((m) => !active.includes(m.key));
  const title = editing
    ? (isEn ? `Edit ${fmtDate(editing.date, isEn)}` : `Editar ${fmtDate(editing.date, isEn)}`)
    : (isEn ? 'Log measurements' : 'Registrar medidas');

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={`${id}-title`}
      className={`bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-4 min-w-0 scroll-mt-6 ${editing ? 'ring-2 ring-primary/40' : ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-foreground text-xl font-semibold tracking-tight">{title}</h2>
        {editing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            aria-label={isEn ? 'Cancel editing' : 'Cancelar edición'}
            title={isEn ? 'Cancel editing' : 'Cancelar edición'}
            className="size-10 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary inline-flex items-center justify-center"
          >
            <Icon name="close" size={18} />
          </button>
        ) : (
          <InfoTooltip label={isEn ? 'How to measure so numbers stay consistent' : 'Cómo medirte para que los números sean comparables'}>
            <ul className="flex flex-col gap-1.5">
              {MEASURES.map((m) => (
                <li key={m.key}><strong>{measureLabel(m.key, isEn)}:</strong> {measureHow(m.key, isEn)}</li>
              ))}
              <li>
                {isEn
                  ? 'Use a flexible tape without pinching the skin. Measure every 2 to 4 weeks, around the same point in your cycle: fluid retention is normal before your period.'
                  : 'Usa una cinta flexible sin apretar la piel. Mídete cada 2 a 4 semanas, el mismo día de tu ciclo si puedes: antes de la regla es normal retener líquido.'}
              </li>
            </ul>
          </InfoTooltip>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3 flex-1">
        <div className="flex items-center gap-3">
          <label htmlFor={dateId} className="text-base text-muted-foreground shrink-0">{isEn ? 'Date' : 'Fecha'}</label>
          <input
            id={dateId}
            data-autofocus
            type="date"
            value={date}
            max={todayLocal()}
            onChange={(e) => { setDate(e.target.value); setMsg(null); }}
            required
            className="flex-1 min-w-0 min-h-12 rounded-full bg-secondary px-4 text-base text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>
        {sameDay && (
          <p className="text-sm text-muted-foreground text-pretty">
            <Icon name="info" size={14} className="inline -mt-0.5 mr-1 text-primary" />
            {isEn
              ? 'You already logged this day: what you add here is combined with it.'
              : 'Ya registraste este día: lo que añadas aquí se combina con ese registro.'}
          </p>
        )}

        {active.map((key) => {
          const unit = key === 'weight_kg' ? 'kg' : 'cm';
          const label = measureLabel(key, isEn);
          return (
            <Stepper
              key={key}
              label={label}
              name={label}
              value={values[key] ?? null}
              onChange={(v) => { setValues((prev) => ({ ...prev, [key]: v })); setMsg(null); }}
              unit={unit}
              {...RANGE[unit]}
              startValue={START[key]}
              isEn={isEn}
              onRemove={active.length > 1 || key !== 'weight_kg' ? () => remove(key) : undefined}
              removeLabel={isEn ? `Remove ${label.toLowerCase()}` : `Quitar ${label.toLowerCase()}`}
            />
          );
        })}

        {available.length > 0 && (
          <div className="flex flex-col gap-2 pt-1">
            <p className="text-sm text-muted-foreground">
              {editing
                ? (isEn ? 'Add a measurement to this reading:' : 'Añade una medida a este registro:')
                : (isEn ? 'Add only what you measured today:' : 'Añade solo lo que mediste hoy:')}
            </p>
            <div className="flex flex-wrap gap-2">
              {available.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => add(m.key)}
                  className="min-h-11 px-4 rounded-full border border-dashed border-border-empty text-sm text-foreground inline-flex items-center gap-1.5 hover:bg-secondary transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <Icon name="add" size={14} weight="bold" />
                  {measureLabel(m.key, isEn)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto pt-3 flex flex-col gap-2">
          <div className="flex gap-2">
            {editing && (
              <button
                type="button"
                onClick={onCancelEdit}
                className="min-h-14 px-6 rounded-full bg-secondary text-foreground font-semibold hover:bg-accent transition-colors"
              >
                {isEn ? 'Cancel' : 'Cancelar'}
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-14 rounded-full bg-vino text-card font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {saving
                ? (isEn ? 'Saving…' : 'Guardando…')
                : editing ? (isEn ? 'Save changes' : 'Guardar cambios') : (isEn ? 'Save' : 'Guardar')}
            </button>
          </div>
          {(msg || error) && (
            <p role="status" className={`text-sm text-center ${msg?.ok ? 'text-leaf font-medium' : 'text-destructive'}`}>
              {msg?.text ?? error}
            </p>
          )}
        </div>
      </form>
    </section>
  );
};
