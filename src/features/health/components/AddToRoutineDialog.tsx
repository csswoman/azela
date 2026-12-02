'use client';
import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Exercise, Routine } from '@/types/exercises';
import { daysPatch, routineDays } from '@/lib/exercise/routineDays';
import { WEEKDAYS_ES, WEEKDAYS_EN, WEEKDAY_SHORT_ES, WEEKDAY_SHORT_EN } from './RoutineBuilder';
import { useLanguage } from '@/i18n/LanguageContext';
export interface AddToRoutineRequest {
  /** What is being assigned, shown in the title ("Sentadilla", "Push - Pecho, Hombros y Tríceps"). */
  label: string;
  exercises: Exercise[];
  /** Name suggested for the routine created for those days. */
  suggestedName: string;
}
interface Props {
  request: AddToRoutineRequest | null;
  routines: Routine[];
  phaseKey: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}
/**
 * Assigns exercises to weekdays: creates a routine with them on the chosen days. A day holds one
 * routine, so those days are taken off any routine that had them.
 */
const AddToRoutineDialog: React.FC<Props> = ({ request, routines, phaseKey, onClose, onSaved }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [name, setName] = useState('');
  const [days, setDays] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!request) return;
    setName(request.suggestedName);
    setDays([]);
    setError(null);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [request, onClose]);
  if (!request) return null;
  const count = request.exercises.length;
  const full = isEn ? WEEKDAYS_EN : WEEKDAYS_ES;
  const short = isEn ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT_ES;
  const occupant = (d: number) => routines.find((r) => routineDays(r).includes(d));
  const toggle = (d: number) => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]));

  const assign = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError(isEn ? 'Name the routine.' : 'Ponle un nombre a la rutina.');
    if (days.length === 0) return setError(isEn ? 'Pick at least one day.' : 'Elige al menos un día.');
    setBusy(true);
    setError(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setBusy(false);
      return setError(isEn ? 'Sign in to save your routine.' : 'Inicia sesión para guardar tu rutina.');
    }
    const { error: err } = await supabase.from('routines').insert([{
      user_id: user.id,
      name: trimmed.slice(0, 80),
      description: `${count} ${count === 1 ? (isEn ? 'exercise' : 'ejercicio') : (isEn ? 'exercises' : 'ejercicios')}.`,
      exercises: request.exercises,
      phase: phaseKey || null,
      ...daysPatch(days),
      muscle_groups: Array.from(new Set(request.exercises.map((x) => x.bodyPart).filter(Boolean))),
    }]);
    if (err) {
      setBusy(false);
      return setError((isEn ? 'Could not save: ' : 'No se pudo guardar: ') + err.message);
    }
    // Free the days on the routines that had them (after the insert, so a failure loses nothing).
    for (const r of routines.filter((x) => routineDays(x).some((d) => days.includes(d)))) {
      await supabase.from('routines').update(daysPatch(routineDays(r).filter((d) => !days.includes(d)))).eq('id', r.id);
    }
    setBusy(false);
    const list = [...days].sort((a, b) => a - b).map((d) => short[d].toLowerCase()).join(', ');
    onSaved(isEn ? `"${trimmed}" assigned to ${list}.` : `"${trimmed}" asignada a ${list}.`);
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-routine-title"
        onSubmit={assign}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-card rounded-t-card sm:rounded-card flex flex-col"
      >
        <header className="flex items-start justify-between gap-3 p-5 pb-3">
          <div className="min-w-0">
            <h2 id="add-routine-title" className="text-lg font-semibold text-foreground">{isEn ? 'Assign to a day' : 'Asignar a un día'}</h2>
            <p className="text-sm text-muted-foreground truncate capitalize">
              {request.label}{count > 1 ? ` · ${count} ${isEn ? 'exercises' : 'ejercicios'}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label={isEn ? 'Close' : 'Cerrar'} className="size-10 rounded-full bg-secondary text-foreground flex items-center justify-center shrink-0 cursor-pointer">
            <span aria-hidden className="material-symbols-outlined text-xl">close</span>
          </button>
        </header>
        <div className="p-5 pt-2 flex flex-col gap-4">
          <div role="group" aria-label={isEn ? 'Days of the week' : 'Días de la semana'} className="grid grid-cols-7 gap-1.5">
            {short.map((label, d) => {
              const active = days.includes(d);
              const taken = occupant(d);
              return (
                <button key={d} type="button" aria-pressed={active} aria-label={full[d]} onClick={() => toggle(d)} className={`rounded-2xl py-2.5 flex flex-col items-center gap-0.5 text-xs font-semibold cursor-pointer transition-colors ${active ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`}>
                  {label}
                  <span aria-hidden className={`material-symbols-outlined text-base ${active ? '' : taken ? 'text-rosa' : 'text-muted-foreground'}`}>{taken ? 'fitness_center' : 'bedtime'}</span>
                </button>
              );
            })}
          </div>
          {days.some((d) => occupant(d)) && (
            <p className="text-xs text-muted-foreground">
              {isEn ? 'It replaces: ' : 'Reemplaza a: '}
              {days.filter((d) => occupant(d)).map((d) => `${short[d].toLowerCase()} · ${occupant(d)!.name}`).join(', ')}
            </p>
          )}
          <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
            {isEn ? 'Routine name' : 'Nombre de la rutina'}
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="min-h-11 rounded-full bg-secondary px-4 text-sm font-normal focus-visible:outline-2 focus-visible:outline-primary" />
          </label>
          {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 cursor-pointer">
            {busy ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Assign' : 'Asignar')}
          </button>
        </div>
      </form>
    </div>
  );
};
export default AddToRoutineDialog;
