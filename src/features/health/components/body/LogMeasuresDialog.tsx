'use client';

import React, { useId, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { MEASURES, bodyEntryOn, type BodyValues, type MeasureKey, type ProgressPoint } from '@/lib/body/progress';
import type { SaveResult } from '@/hooks/useBodyData';
import { todayLocal } from '@/features/health/pmos/shared';
import { Stepper } from './Stepper';
import { fmtDate, measureHow, measureLabel } from './measureText';

interface LogMeasuresDialogProps {
  isEn: boolean;
  series: Record<MeasureKey, ProgressPoint[]>;
  /** All readings, to tell when the chosen day already has one. */
  entries: PMOSMetricEntry[];
  saving: boolean;
  error: string | null;
  /** Saves a new reading, merged into the day's reading when there is one. */
  onSave: (date: string, values: BodyValues) => Promise<SaveResult>;
  onEdit: (original: PMOSMetricEntry, date: string, values: BodyValues) => Promise<SaveResult>;
  /** Reading being edited; null logs a new one. */
  editing: PMOSMetricEntry | null;
  /** First measure offered in a new reading. */
  measure: MeasureKey;
  onClose: () => void;
  /** Called with a confirmation once the reading is saved. */
  onSaved: (text: string) => void;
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
export const LogMeasuresDialog: React.FC<LogMeasuresDialogProps> = ({
  isEn, series, entries, saving, error, onSave, onEdit, editing, measure, onClose, onSaved,
}) => {
  const formId = useId();
  const dateId = useId();
  const [date, setDate] = useState(editing?.date ?? todayLocal());
  const [active, setActive] = useState<MeasureKey[]>(() =>
    editing ? ALL_KEYS.filter((k) => editing[k] != null) : [measure]
  );
  const [values, setValues] = useState<BodyValues>(() =>
    editing
      ? Object.fromEntries(ALL_KEYS.map((k) => [k, editing[k] != null ? Number(editing[k]) : null]))
      : { [measure]: last(series[measure]) }
  );
  const [msg, setMsg] = useState<string | null>(null);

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
      setMsg(isEn ? 'Enter at least one measurement.' : 'Escribe al menos una medida.');
      return;
    }
    setMsg(null);
    const res = editing ? await onEdit(editing, date, parsed) : await onSave(date, parsed);
    if (!res.ok) {
      if ('message' in res && res.message === 'date-taken') {
        setMsg(isEn
          ? `There is already a reading on ${fmtDate(date, isEn)}. Edit that one instead.`
          : `Ya hay un registro el ${fmtDate(date, isEn)}. Edita ese en su lugar.`);
      }
      return;
    }
    onSaved(res.updated
      ? (isEn ? `Updated your reading for ${fmtDate(date, isEn)}.` : `Actualizamos tu registro del ${fmtDate(date, isEn)}.`)
      : (isEn ? 'Saved. Your progress has been updated.' : 'Guardado. Tu progreso se actualizó.'));
    onClose();
  };

  const available = MEASURES.filter((m) => !active.includes(m.key));
  const title = editing
    ? (isEn ? `Edit ${fmtDate(editing.date, isEn)}` : `Editar ${fmtDate(editing.date, isEn)}`)
    : (isEn ? 'Log measurements' : 'Registrar medidas');

  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {(msg || error) && <p role="alert" className="text-sm text-center text-destructive">{msg ?? error}</p>}
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="w-full min-h-12 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving
              ? (isEn ? 'Saving…' : 'Guardando…')
              : editing ? (isEn ? 'Save changes' : 'Guardar cambios') : (isEn ? 'Save' : 'Guardar')}
          </button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <label htmlFor={dateId} className="text-base text-muted-foreground shrink-0">{isEn ? 'Date' : 'Fecha'}</label>
          <input
            id={dateId}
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
              onRemove={active.length > 1 ? () => remove(key) : undefined}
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

        <details className="text-sm text-muted-foreground">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-foreground">
            <Icon name="help" size={18} />
            {isEn ? 'How to measure so numbers stay consistent' : 'Cómo medirte para que los números sean comparables'}
          </summary>
          <ul className="flex flex-col gap-2 pb-1">
            {MEASURES.map((m) => (
              <li key={m.key}><strong className="text-foreground">{measureLabel(m.key, isEn)}:</strong> {measureHow(m.key, isEn)}</li>
            ))}
            <li>
              {isEn
                ? 'Use a flexible tape without pinching the skin. Measure every 2 to 4 weeks, around the same point in your cycle: fluid retention is normal before your period.'
                : 'Usa una cinta flexible sin apretar la piel. Mídete cada 2 a 4 semanas, el mismo día de tu ciclo si puedes: antes de la regla es normal retener líquido.'}
            </li>
          </ul>
        </details>
      </form>
    </Dialog>
  );
};
