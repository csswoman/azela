'use client';
import React, { useState } from 'react';
import type { WorkoutLog, WorkoutLogInput } from '@/hooks/useWorkoutLogs';
import type { SetEntry } from '@/lib/exercise/trainingStats';
import { FEELINGS } from './journal/shared';
import { Dialog } from '@/components/ui/Dialog';
import { useLanguage } from '@/i18n/LanguageContext';

interface Props {
  title: string;
  /** The saved rows of the session: the summary row (if any) and its exercises. */
  session: WorkoutLog | null;
  exercises: WorkoutLog[];
  saving: boolean;
  onSave: (inputs: WorkoutLogInput[]) => Promise<boolean>;
  onClose: () => void;
}

const num = (v: string): number | null => {
  const n = Number(v.replace(',', '.'));
  return v.trim() && Number.isFinite(n) && n >= 0 ? n : null;
};
const detailOf = (sets: SetEntry[]) => sets.map((s) => `${s.reps ?? '–'}${s.weight != null ? ` × ${s.weight} kg` : ''}`).join(' · ');
const toInput = (r: WorkoutLog, patch: Partial<WorkoutLogInput>): WorkoutLogInput => ({
  exercise: r.exercise, sets: r.sets, weightKg: r.weightKg, durationMinutes: r.durationMinutes, feeling: r.feeling, notes: r.notes,
  phase: r.phase, date: r.date, source: r.source, refId: r.refId, refName: r.refName, sessionId: r.sessionId, setDetails: r.setDetails, ...patch,
});

/** Edits a recorded session: duration, how it felt and the sets of each exercise. */
const EditSessionModal: React.FC<Props> = ({ title, session, exercises, saving, onSave, onClose }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  // Duration lives on the summary row; a lone log (video, free) keeps it on itself.
  const durationRow = session ?? (exercises.length === 1 ? exercises[0] : null);
  const [minutes, setMinutes] = useState(String(durationRow?.durationMinutes ?? ''));
  const [feeling, setFeeling] = useState((session ?? exercises[0])?.feeling || 3);
  const [sets, setSets] = useState<Record<string, { reps: string; weight: string }[]>>(() =>
    Object.fromEntries(exercises.filter((e) => e.setDetails?.length).map((e) => [e.id, e.setDetails!.map((s) => ({ reps: s.reps != null ? String(s.reps) : '', weight: s.weight != null ? String(s.weight) : '' }))])));
  const [error, setError] = useState<string | null>(null);

  const setField = (id: string, i: number, key: 'reps' | 'weight', v: string) =>
    setSets((p) => ({ ...p, [id]: p[id].map((r, k) => (k === i ? { ...r, [key]: v } : r)) }));

  const submit = async () => {
    const mins = Math.round(Number(minutes));
    if (durationRow && (!Number.isFinite(mins) || mins < 1 || mins > 300)) return setError(isEn ? 'Minutes must be between 1 and 300.' : 'Los minutos deben estar entre 1 y 300.');
    const rows = [...(session ? [session] : []), ...exercises];
    const inputs = rows.map((r) => {
      const patch: Partial<WorkoutLogInput> = { feeling: session ? (r === session ? feeling : r.feeling) : feeling };
      if (r === durationRow) patch.durationMinutes = mins;
      if (sets[r.id]) {
        const parsed = sets[r.id].map((s) => ({ reps: num(s.reps), weight: num(s.weight) })).filter((s) => s.reps != null || s.weight != null);
        const weights = parsed.map((s) => s.weight).filter((w): w is number => w != null);
        patch.setDetails = parsed;
        patch.sets = parsed.length;
        patch.weightKg = weights.length ? Math.max(...weights) : null;
        // Program and routine notes read "<sets> — <where>": only the sets part changes.
        const at = r.notes?.indexOf(' — ') ?? -1;
        patch.notes = at >= 0 ? `${detailOf(parsed)}${r.notes!.slice(at)}`.slice(0, 300) : r.notes;
      }
      return toInput(r, patch);
    });
    setError(null);
    if (!(await onSave(inputs))) setError(isEn ? 'Could not save. Try again.' : 'No se pudo guardar. Inténtalo de nuevo.');
  };

  const input = 'w-full min-h-10 rounded-full bg-card px-3 text-sm text-center tabular-nums focus-visible:outline-2 focus-visible:outline-primary';
  return (
    <Dialog
      title={isEn ? 'Edit workout' : 'Editar entrenamiento'}
      description={title}
      onClose={onClose}
      bodyClassName="flex flex-col gap-5"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="min-h-11 px-5 rounded-full bg-secondary text-sm font-semibold cursor-pointer">{isEn ? 'Cancel' : 'Cancelar'}</button>
          <button type="button" disabled={saving} onClick={() => void submit()} className="min-h-11 px-6 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 cursor-pointer">{saving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save changes' : 'Guardar cambios')}</button>
        </div>
      }
    >
      {durationRow && (
        <label className="flex items-center gap-3 text-sm font-semibold">
          {isEn ? 'Minutes' : 'Minutos'}
          <input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} className="w-24 min-h-11 rounded-full bg-secondary px-4 text-sm tabular-nums font-normal focus-visible:outline-2 focus-visible:outline-primary" />
        </label>
      )}

      <div role="radiogroup" aria-label={isEn ? 'How you felt' : 'Cómo te sentiste'} className="flex gap-2">
        {FEELINGS.map((f) => (
          <button key={f.value} type="button" role="radio" aria-checked={feeling === f.value} aria-label={f.label} title={f.label} onClick={() => setFeeling(f.value)} className={`flex-1 min-h-11 rounded-2xl flex items-center justify-center cursor-pointer ${feeling === f.value ? 'bg-rosa-soft text-vino' : 'bg-secondary text-muted-foreground'}`}>
            <span aria-hidden className="material-symbols-outlined text-2xl">{f.icon}</span>
          </button>
        ))}
      </div>

      {exercises.filter((e) => sets[e.id]).map((e) => (
        <section key={e.id} className="rounded-2xl bg-secondary p-3 flex flex-col gap-2">
          <h3 className="text-sm font-semibold">{e.exercise}</h3>
          <div className="grid grid-cols-[1.5rem_1fr_1fr_2.25rem] gap-2 px-1 text-[11px] text-muted-foreground"><span>#</span><span className="text-center">Reps</span><span className="text-center">{isEn ? 'Weight (kg)' : 'Peso (kg)'}</span><span /></div>
          {sets[e.id].map((s, i) => (
            <div key={i} className="grid grid-cols-[1.5rem_1fr_1fr_2.25rem] gap-2 items-center">
              <span className="text-sm font-semibold tabular-nums text-center">{i + 1}</span>
              <input inputMode="numeric" aria-label={`Reps ${i + 1}`} value={s.reps} onChange={(ev) => setField(e.id, i, 'reps', ev.target.value)} className={input} />
              <input inputMode="decimal" aria-label={`${isEn ? 'Weight' : 'Peso'} ${i + 1}`} value={s.weight} onChange={(ev) => setField(e.id, i, 'weight', ev.target.value)} className={input} />
              <button type="button" aria-label={isEn ? `Remove set ${i + 1}` : `Quitar serie ${i + 1}`} disabled={sets[e.id].length <= 1} onClick={() => setSets((p) => ({ ...p, [e.id]: p[e.id].filter((_, k) => k !== i) }))} className="size-9 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive disabled:opacity-30 cursor-pointer"><span aria-hidden className="material-symbols-outlined text-lg">close</span></button>
            </div>
          ))}
          <button type="button" disabled={sets[e.id].length >= 10} onClick={() => setSets((p) => ({ ...p, [e.id]: [...p[e.id], { ...p[e.id].at(-1)! , }] }))} className="self-start inline-flex items-center gap-1 min-h-9 text-sm font-semibold text-vino hover:underline disabled:opacity-40 cursor-pointer">
            <span aria-hidden className="material-symbols-outlined text-lg">add</span>{isEn ? 'Add set' : 'Añadir serie'}
          </button>
        </section>
      ))}

      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
    </Dialog>
  );
};
export default EditSessionModal;
