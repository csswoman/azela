'use client';
import React, { useEffect, useMemo, useState } from 'react';
import type { WorkoutLog, WorkoutLogInput } from '@/hooks/useWorkoutLogs';
import { addDays } from '@/lib/exercise/trainingStats';
import { WEEKLY_MINUTES_GOAL, STRENGTH_DAYS_GOAL, isStrengthLog, type WeeklyActivity } from '@/lib/exercise/weeklyActivity';
import { formatNotesWithDistance, isDistanceCompatibleActivity, parseDistanceFromNotes } from '@/lib/exercise/adaptiveMovement';
import { FEELINGS } from './journal/shared';
import { useLanguage } from '@/i18n/LanguageContext';

const ACTIVITIES = [
  { id: 'strength', es: 'Fuerza', en: 'Strength', icon: 'fitness_center', tint: 'bg-primary text-primary-foreground' },
  { id: 'walk', es: 'Caminata', en: 'Walk', icon: 'directions_walk', tint: 'bg-[#e9f1de] text-[#4f7a2c]' },
  { id: 'cardio', es: 'Cardio', en: 'Cardio', icon: 'directions_run', tint: 'bg-[#fdeadd] text-[#e0661f]' },
  { id: 'yoga', es: 'Yoga o pilates', en: 'Yoga or pilates', icon: 'self_improvement', tint: 'bg-[#ede8f7] text-[#6b4fa8]' },
  { id: 'dance', es: 'Baile', en: 'Dance', icon: 'music_note', tint: 'bg-[#fbdfe6] text-[#d6336c]' },
  { id: 'bike', es: 'Bici', en: 'Bike', icon: 'directions_bike', tint: 'bg-[#e1ecf8] text-[#2e6bb0]' },
  { id: 'swim', es: 'Natación', en: 'Swim', icon: 'pool', tint: 'bg-[#e1ecf8] text-[#2e6bb0]' },
  { id: 'other', es: 'Otro', en: 'Other', icon: 'more_horiz', tint: 'bg-secondary text-foreground' },
] as const;
type ActivityId = (typeof ACTIVITIES)[number]['id'];

const GUESS: [RegExp, ActivityId][] = [
  [/fuerza|strength|pesas/i, 'strength'], [/camin|walk/i, 'walk'], [/cardio|corr|run/i, 'cardio'],
  [/yoga|pilates/i, 'yoga'], [/bail|danza|dance/i, 'dance'], [/bici|bike|cicl/i, 'bike'], [/nata|swim/i, 'swim'],
];

const SUGGESTED = {
  es: ['Sentadilla', 'Hip thrust', 'Peso muerto rumano', 'Remo con mancuerna', 'Press de hombros', 'Zancadas'],
  en: ['Squat', 'Hip thrust', 'Romanian deadlift', 'Dumbbell row', 'Shoulder press', 'Lunges'],
};
const INTENSITIES = [
  { id: 'light', es: 'Suave', en: 'Light', hintEs: 'paseo, estiramientos', hintEn: 'easy walk, stretching', bars: 1 },
  { id: 'moderate', es: 'Moderada', en: 'Moderate', hintEs: 'puedes hablar', hintEn: 'you can talk', bars: 2 },
  { id: 'hard', es: 'Intensa', en: 'Hard', hintEs: 'te cuesta hablar', hintEn: 'hard to talk', bars: 3 },
] as const;

interface Props {
  open: boolean;
  logs: WorkoutLog[];
  week: WeeklyActivity;
  today: string;
  phaseKey: string;
  saving: boolean;
  /** Day preselected when adding from the calendar. */
  initialDate?: string | null;
  /** Optional activity preselected when opened from a quick shortcut. */
  initialActivity?: ActivityId | null;
  /** A quick log being edited: the form starts with its values. */
  editing?: { date: string; title: string; minutes: number; feeling: number | null; notes: string | null } | null;
  onSave: (input: WorkoutLogInput) => Promise<boolean>;
  onClose: () => void;
}

/** Quick workout log: activity, optional exercises, minutes, intensity and mood, with the weekly impact. */
const LogWorkoutModal: React.FC<Props> = ({ open, logs, week, today, phaseKey, saving, initialDate, initialActivity, editing, onSave, onClose }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const l = (o: { es: string; en: string }) => (isEn ? o.en : o.es);
  const yesterday = addDays(today, -1);
  const [when, setWhen] = useState<'today' | 'yesterday' | 'other'>('today');
  const [otherDate, setOtherDate] = useState(yesterday);
  const [activity, setActivity] = useState<ActivityId>('strength');
  const [exercises, setExercises] = useState<string[]>([]);
  const [search, setSearch] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(45);
  const [distanceKm, setDistanceKm] = useState<string>('');
  const [intensity, setIntensity] = useState<(typeof INTENSITIES)[number]['id']>('moderate');
  const [feeling, setFeeling] = useState(4);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setWhen('today'); setActivity(initialActivity ?? 'strength'); setExercises([]); setSearch(null); setMinutes(45);
    setDistanceKm(''); setIntensity('moderate'); setFeeling(4); setNote(null); setError(null);
    const day = editing?.date ?? initialDate ?? today;
    if (day === today) setWhen('today'); else if (day === yesterday) setWhen('yesterday'); else { setWhen('other'); setOtherDate(day); }
    if (editing) {
      const { distanceKm: parsedDist, cleanNotes } = parseDistanceFromNotes(editing.notes);
      const parts = (cleanNotes ?? '').split(' · ');
      const inten = INTENSITIES.find((i) => parts.includes(i.es) || parts.includes(i.en));
      const act = GUESS.find(([re]) => re.test(editing.title))?.[1] ?? 'other';
      setActivity(act); setMinutes(Math.min(300, editing.minutes || 30));
      if (parsedDist != null) setDistanceKm(String(parsedDist));
      if (editing.feeling) setFeeling(editing.feeling);
      if (inten) setIntensity(inten.id);
      if (act === 'strength' && parts[0] && parts[0] !== inten?.es && parts[0] !== inten?.en) setExercises(parts[0].split(', '));
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const date = when === 'today' ? today : when === 'yesterday' ? yesterday : otherDate;
  const recents = useMemo(() => {
    const seen = new Set<string>();
    return logs
      .filter((x) => x.source !== 'session' && x.durationMinutes)
      .filter((x) => !seen.has(x.refName ?? x.exercise) && !!seen.add(x.refName ?? x.exercise))
      .slice(0, 3);
  }, [logs]);

  if (!open) return null;

  const strength = activity === 'strength';
  const inWeek = date >= week.weekStart && date <= today;
  const addsStrengthDay = strength && inWeek && !logs.some((x) => x.date === date && isStrengthLog(x));
  const minutesAfter = week.minutes + (inWeek ? minutes : 0);
  const strengthAfter = week.strengthDays + (addsStrengthDay ? 1 : 0);
  const pct = (v: number, goal: number) => `${Math.min(100, (v / goal) * 100)}%`;
  const suggested = SUGGESTED[isEn ? 'en' : 'es'];
  const exerciseOptions = [...exercises, ...suggested.filter((s) => !exercises.includes(s))];
  const toggleExercise = (name: string) => setExercises((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  const addSearch = () => {
    const name = (search ?? '').trim().slice(0, 60);
    if (name && !exercises.includes(name)) setExercises((p) => [...p, name]);
    setSearch(null);
  };
  const repeat = (log: WorkoutLog) => {
    const label = log.refName ?? log.exercise;
    setActivity(GUESS.find(([re]) => re.test(label))?.[1] ?? 'other');
    setMinutes(Math.min(300, log.durationMinutes ?? 30));
    if (log.feeling) setFeeling(log.feeling);
  };
  const submit = async () => {
    if (date > today) return setError(isEn ? 'You cannot log a future day.' : 'No puedes registrar un día futuro.');
    const act = ACTIVITIES.find((a) => a.id === activity)!;
    const inten = INTENSITIES.find((i) => i.id === intensity)!;
    const parsedDistance = isDistanceCompatibleActivity(activity) && distanceKm.trim() !== ''
      ? Number(distanceKm.replace(',', '.'))
      : null;
    if (parsedDistance != null && (!Number.isFinite(parsedDistance) || parsedDistance < 0 || parsedDistance > 500)) {
      return setError(isEn ? 'Enter a valid distance in km.' : 'Introduce una distancia válida en km.');
    }
    const baseNotes = [strength && exercises.length ? exercises.join(', ') : null, l(inten), note?.trim()].filter(Boolean).join(' · ');
    const notes = (formatNotesWithDistance(baseNotes, parsedDistance && parsedDistance > 0 ? parsedDistance : null) ?? '').slice(0, 300);
    setError(null);
    const ok = await onSave({
      exercise: l(act), sets: null, weightKg: null, durationMinutes: minutes, feeling, notes,
      phase: phaseKey || null, date, source: 'quick', refId: act.id,
    });
    if (ok) onClose();
    else setError(isEn ? 'Could not save. Sign in and try again.' : 'No se pudo guardar. Inicia sesión e inténtalo de nuevo.');
  };

  const pill = (on: boolean) => `min-h-9 px-3 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border hover:border-primary/50'}`;

  return (
    <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-workout-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-3xl max-h-[92vh] bg-card rounded-t-3xl sm:rounded-[2rem] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="overflow-y-auto flex flex-col gap-5 p-5 sm:p-7">
          <header className="flex items-center justify-between gap-3">
            <h2 id="log-workout-title" className="text-xl sm:text-2xl font-bold text-foreground">{editing ? (isEn ? 'Edit workout' : 'Editar entrenamiento') : (isEn ? 'Log workout' : 'Registrar entrenamiento')}</h2>
            <div className="flex items-center gap-2 shrink-0">
              <div role="radiogroup" aria-label={isEn ? 'Day' : 'Día'} className="flex rounded-full bg-secondary p-1">
                {([['today', 'Hoy', 'Today'], ['yesterday', 'Ayer', 'Yesterday'], ['other', 'Otro día', 'Other day']] as const).map(([id, es, en]) => (
                  <button key={id} type="button" role="radio" aria-checked={when === id} onClick={() => setWhen(id)}
                    className={`min-h-8 px-3 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${when === id ? 'bg-foreground text-background' : 'text-muted-foreground'}`}>
                    {isEn ? en : es}
                  </button>
                ))}
              </div>
              <button type="button" onClick={onClose} aria-label={isEn ? 'Close' : 'Cerrar'} className="size-10 rounded-full bg-secondary flex items-center justify-center cursor-pointer">
                <span aria-hidden className="material-symbols-outlined">close</span>
              </button>
            </div>
          </header>
          {when === 'other' && (
            <input type="date" aria-label={isEn ? 'Date' : 'Fecha'} value={otherDate} max={today} onChange={(e) => setOtherDate(e.target.value || yesterday)}
              className="self-start min-h-11 rounded-xl border border-border bg-background px-3 text-sm" />
          )}

          <section className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-foreground">{isEn ? 'What did you do?' : '¿Qué hiciste?'}</h3>
            <div role="radiogroup" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ACTIVITIES.map((a) => {
                const on = activity === a.id;
                return (
                  <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => setActivity(a.id)}
                    className={`min-h-20 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer transition-shadow ${a.tint} ${on ? 'ring-2 ring-primary shadow-md' : ''}`}>
                    <span aria-hidden className="material-symbols-outlined text-2xl">{a.icon}</span>
                    {l(a)}
                  </button>
                );
              })}
            </div>
            {recents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{isEn ? 'Repeat' : 'O repite'}:</span>
                {recents.map((r) => (
                  <button key={r.id} type="button" onClick={() => repeat(r)} className="min-h-9 px-3 rounded-full border border-border bg-card text-sm font-semibold text-foreground inline-flex items-center gap-1.5 cursor-pointer hover:border-primary/50">
                    <span aria-hidden className="material-symbols-outlined text-base">replay</span>
                    {r.refName ?? r.exercise}
                  </button>
                ))}
              </div>
            )}
          </section>

          {strength && (
            <section className="rounded-2xl bg-secondary/60 p-4 flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">{isEn ? 'Exercises' : 'Ejercicios'} <span className="font-normal text-muted-foreground">· {isEn ? 'optional' : 'opcional'}</span></h3>
                {exercises.length > 0 && <span className="text-xs text-muted-foreground">{exercises.length} {isEn ? 'added' : 'añadidos'}</span>}
              </div>
              <div className="flex flex-wrap gap-2">
                {exerciseOptions.map((name) => {
                  const on = exercises.includes(name);
                  return (
                    <button key={name} type="button" aria-pressed={on} onClick={() => toggleExercise(name)} className={pill(on)}>
                      <span aria-hidden>{on ? '✓' : '+'}</span> {name}
                    </button>
                  );
                })}
                {search === null ? (
                  <button type="button" onClick={() => setSearch('')} className="min-h-9 px-3 rounded-full text-sm font-semibold border border-dashed border-border text-muted-foreground inline-flex items-center gap-1 cursor-pointer">
                    <span aria-hidden className="material-symbols-outlined text-base">search</span>{isEn ? 'Search' : 'Buscar'}
                  </button>
                ) : (
                  <input autoFocus value={search} maxLength={60} onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSearch(); } }} onBlur={addSearch}
                    placeholder={isEn ? 'Type and press Enter' : 'Escribe y pulsa Enter'} aria-label={isEn ? 'Add exercise' : 'Añadir ejercicio'}
                    className="min-h-9 rounded-full border border-border bg-card px-3 text-sm" />
                )}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <section className="flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-foreground">{isEn ? 'Duration' : 'Duración'}</h3>
              <div className="flex items-center justify-between rounded-full bg-secondary p-1.5">
                <button type="button" aria-label={isEn ? 'Fewer minutes' : 'Menos minutos'} onClick={() => setMinutes((m) => Math.max(5, m - 5))} className="size-11 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined">remove</span></button>
                <span className="text-3xl font-bold tabular-nums">{minutes}<span className="text-sm font-medium text-muted-foreground"> min</span></span>
                <button type="button" aria-label={isEn ? 'More minutes' : 'Más minutos'} onClick={() => setMinutes((m) => Math.min(300, m + 5))} className="size-11 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined">add</span></button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[15, 30, 45, 60].map((m) => (
                  <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)}
                    className={`min-h-10 rounded-full text-sm font-semibold cursor-pointer ${minutes === m ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground'}`}>{m}</button>
                ))}
              </div>
              {isDistanceCompatibleActivity(activity) && (
                <label className="mt-1 flex items-center justify-between gap-3 rounded-2xl bg-secondary/70 px-3.5 py-2 text-sm">
                  <span className="font-semibold text-foreground">{isEn ? 'Distance (optional)' : 'Distancia (opcional)'}</span>
                  <span className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={distanceKm}
                      onChange={(e) => setDistanceKm(e.target.value)}
                      placeholder="—"
                      aria-label={isEn ? 'Distance in kilometers' : 'Distancia en kilómetros'}
                      className="w-20 min-h-9 rounded-full border border-border bg-card px-3 text-right text-sm tabular-nums"
                    />
                    <span className="text-xs font-medium text-muted-foreground">km</span>
                  </span>
                </label>
              )}
            </section>
            <section className="flex flex-col gap-2.5">
              <h3 className="text-sm font-semibold text-foreground">{isEn ? 'Intensity' : 'Intensidad'}</h3>
              <div role="radiogroup" className="flex flex-col gap-2">
                {INTENSITIES.map((i) => {
                  const on = intensity === i.id;
                  return (
                    <button key={i.id} type="button" role="radio" aria-checked={on} onClick={() => setIntensity(i.id)}
                      className={`min-h-11 px-3 rounded-xl flex items-center gap-2.5 text-sm cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary/70 text-foreground'}`}>
                      <span aria-hidden className="flex items-end gap-0.5 h-4">
                        {[1, 2, 3].map((b) => <span key={b} className={`w-1 rounded-sm ${b <= i.bars ? 'bg-primary' : 'bg-current opacity-25'}`} style={{ height: `${b * 33}%` }} />)}
                      </span>
                      <span className="font-semibold">{l(i)}</span>
                      <span className={`ml-auto text-xs ${on ? 'opacity-70' : 'text-muted-foreground'}`}>{isEn ? i.hintEn : i.hintEs}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold text-foreground">{isEn ? 'How did you feel?' : '¿Cómo te sentiste?'}</h3>
            <div role="radiogroup" className="grid grid-cols-5 gap-2">
              {FEELINGS.map((f) => {
                const label = isEn ? ['Very bad', 'Bad', 'Neutral', 'Good', 'Great'][f.value - 1] : f.label;
                const on = feeling === f.value;
                return (
                  <button key={f.value} type="button" role="radio" aria-checked={on} onClick={() => setFeeling(f.value)}
                    className={`min-h-16 rounded-2xl border flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${on ? 'bg-primary/10 border-primary text-primary' : 'bg-secondary/60 border-transparent text-muted-foreground'}`}>
                    <span aria-hidden className="material-symbols-outlined text-2xl">{f.icon}</span>{label}
                  </button>
                );
              })}
            </div>
            {note === null ? (
              <button type="button" onClick={() => setNote('')} className="self-start min-h-9 text-sm font-semibold text-primary cursor-pointer">+ {isEn ? 'Add a note' : 'Añadir una nota'}</button>
            ) : (
              <textarea autoFocus rows={2} maxLength={150} value={note} onChange={(e) => setNote(e.target.value)} aria-label={isEn ? 'Note' : 'Nota'}
                placeholder={isEn ? 'Discomfort, sensations…' : 'Molestias, sensaciones…'} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            )}
          </section>
          {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
        </div>

        <footer className="bg-rosa-soft/60 border-t border-border p-4 sm:px-7 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-4 text-xs text-muted-foreground">
            <div className="flex flex-col gap-1">
              <span className="flex justify-between"><span>{isEn ? 'Active minutes' : 'Minutos activos'}</span><b className="text-foreground tabular-nums">{minutesAfter} / {WEEKLY_MINUTES_GOAL}</b></span>
              <span className="h-1.5 rounded-full bg-primary/15 overflow-hidden relative">
                <span className="absolute inset-y-0 left-0 bg-primary/40" style={{ width: pct(minutesAfter, WEEKLY_MINUTES_GOAL) }} />
                <span className="absolute inset-y-0 left-0 bg-primary" style={{ width: pct(week.minutes, WEEKLY_MINUTES_GOAL) }} />
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="flex justify-between"><span>{isEn ? 'Strength days' : 'Días de fuerza'}</span><b className="text-foreground tabular-nums">{strengthAfter} / {STRENGTH_DAYS_GOAL}</b></span>
              <span className="h-1.5 rounded-full bg-foreground/10 overflow-hidden relative">
                <span className="absolute inset-y-0 left-0 bg-foreground/40" style={{ width: pct(strengthAfter, STRENGTH_DAYS_GOAL) }} />
                <span className="absolute inset-y-0 left-0 bg-foreground" style={{ width: pct(week.strengthDays, STRENGTH_DAYS_GOAL) }} />
              </span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {inWeek
                ? (isEn ? `Adds ${minutes} min${addsStrengthDay ? ' and 1 strength day' : ''} to your week.` : `Suma ${minutes} min${addsStrengthDay ? ' y 1 día de fuerza' : ''} a tu semana.`)
                : (isEn ? 'This day is outside the current week.' : 'Este día queda fuera de la semana actual.')}
            </p>
            <button type="button" onClick={() => void submit()} disabled={saving} className="min-h-12 px-8 rounded-full bg-primary text-primary-foreground font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-primary-hover disabled:opacity-60 shrink-0">
              <span aria-hidden className="material-symbols-outlined text-lg">check</span>{saving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save' : 'Guardar')}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
export default LogWorkoutModal;
