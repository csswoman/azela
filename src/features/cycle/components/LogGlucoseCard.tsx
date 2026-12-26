'use client';

import React, { useEffect, useId, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { field, linkBtn, primaryBtn, softPill } from '@/components/ui/classes';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { MEAL_SLOTS } from '@/lib/planner/week';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';
import { EMPTY_GLUCOSE_DRAFT, GLUCOSE_RANGE, parseGlucose, pendingGlucoseDate, postMealEntry, type GlucoseDraft } from '@/lib/pmos/mealGlucoseEntry';
import { slotName } from '@/features/planner/board/look';
import { cardTitle, type Lang } from './logVisuals';

type Status = 'idle' | 'invalid' | 'failed' | 'saved';

/** One post-meal reading for `date`, saved with its own button. What she types stays with its day until it is saved. */
export function LogGlucoseCard({ date, lang, onOpenDate }: { date: string; lang: Lang; onOpenDate: (date: string) => void }) {
  const es = lang === 'es';
  const id = useId();
  const { add, saving, mealColumns } = usePMOSMetrics();
  const [drafts, setDrafts] = useState<Record<string, GlucoseDraft>>({});
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const { value, slot, label, interval } = drafts[date] ?? EMPTY_GLUCOSE_DRAFT;
  const status = statuses[date] ?? 'idle';
  const pending = pendingGlucoseDate(drafts, date);
  const unsaved = !!value.trim() || !!pending;
  const edit = (patch: Partial<GlucoseDraft>) => setDrafts((d) => ({ ...d, [date]: { ...(d[date] ?? EMPTY_GLUCOSE_DRAFT), ...patch } }));
  /** Both use the day on screen when saving started, even if she has moved to another one since. */
  const setStatus = (next: Status) => setStatuses((s) => ({ ...s, [date]: next }));
  const clear = () => setDrafts((d) => ({ ...d, [date]: EMPTY_GLUCOSE_DRAFT }));

  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  const save = async () => {
    if (saving) return;
    const glucose = parseGlucose(value);
    if (glucose == null) { setStatus('invalid'); return; }
    setStatus('idle');
    const ok = await add(postMealEntry({ date, glucose, slot, label, interval, mealColumns })).catch(() => false);
    setStatus(ok ? 'saved' : 'failed');
    if (ok) clear();
  };
  const message = {
    idle: null,
    invalid: es ? `Escribe un valor entre ${GLUCOSE_RANGE.min} y ${GLUCOSE_RANGE.max} mg/dL.` : `Enter a value between ${GLUCOSE_RANGE.min} and ${GLUCOSE_RANGE.max} mg/dL.`,
    failed: es ? 'No se guardó. Necesitas conexión para guardar glucosa.' : 'Not saved. You need a connection to save glucose.',
    saved: es ? 'Lectura guardada' : 'Reading saved',
  }[status];
  const bad = status === 'invalid' || status === 'failed';

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2 className={`${cardTitle} flex items-center gap-2`}><Icon name="glucose" size={22} />{es ? 'Glucosa después de comer' : 'Post-meal glucose'}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          {es ? 'Glucosa (mg/dL)' : 'Glucose (mg/dL)'}
          <input inputMode="decimal" autoComplete="off" value={value} disabled={saving} aria-invalid={status === 'invalid'} aria-describedby={`${id}-status`}
            onChange={(e) => { edit({ value: e.target.value }); setStatus('idle'); }} className={`${field} font-normal`} />
        </label>
        {mealColumns && (
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-semibold">{es ? 'Tiempo después de comer' : 'Time after eating'}</legend>
            <div className="flex gap-2">
              {([1, 2] as const).map((h) => <button key={h} type="button" aria-pressed={interval === h} disabled={saving} onClick={() => edit({ interval: h })} className={softPill(interval === h)}>{h} h</button>)}
            </div>
          </fieldset>
        )}
      </div>
      {mealColumns && (
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold">{es ? 'Comida (opcional)' : 'Meal (optional)'}</legend>
          <div className="flex flex-wrap gap-2">
            {MEAL_SLOTS.map((s) => <button key={s} type="button" aria-pressed={slot === s} disabled={saving} onClick={() => edit({ slot: slot === s ? null : s })} className={softPill(slot === s)}>{slotName(s, es)}</button>)}
          </div>
        </fieldset>
      )}
      {mealColumns && slot && (
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-semibold">
          {es ? '¿Qué comiste? (opcional)' : 'What did you eat? (optional)'}
          <input value={label} maxLength={120} disabled={saving} onChange={(e) => edit({ label: e.target.value })} className={`${field} font-normal`} />
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={saving || !value.trim()} className={primaryBtn}>{saving ? (es ? 'Guardando…' : 'Saving…') : es ? 'Guardar lectura' : 'Save reading'}</button>
        <p id={`${id}-status`} role={bad ? 'alert' : 'status'} className={`text-sm font-medium ${bad ? 'text-destructive' : 'text-muted-foreground'}`}>{message}</p>
      </div>
      {pending && (
        <p role="status" className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {es ? 'Tienes una lectura sin guardar del' : 'You have an unsaved reading from'} {parseLocalDate(pending).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'long' })}.
          <button type="button" onClick={() => onOpenDate(pending)} className={linkBtn}>{es ? 'Ir a ese día' : 'Go to that day'}</button>
        </p>
      )}
    </form>
  );
}
