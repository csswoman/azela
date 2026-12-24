'use client';
import React, { useEffect, useMemo, useState } from 'react';
import type { WorkoutLog, WorkoutLogInput } from '@/hooks/useWorkoutLogs';
import { addDays } from '@/lib/exercise/trainingStats';
import { WEEKLY_MINUTES_GOAL, STRENGTH_DAYS_GOAL, isStrengthLog, type WeeklyActivity } from '@/lib/exercise/weeklyActivity';
import { formatNotesWithDistance, isDistanceCompatibleActivity, parseDistanceFromNotes } from '@/lib/exercise/adaptiveMovement';
import { FEELINGS, feelingLabel } from './journal/shared';
import { Glyph, ProgressRing, TINT, onSolid, roundBtn, type Tint } from './movement/ui';
import { Dialog } from '@/components/ui/Dialog';
import { useLanguage } from '@/i18n/LanguageContext';

const ACTIVITIES = [
  { id: 'strength', es: 'Fuerza', en: 'Strength', icon: 'fitness_center', tint: 'lila' },
  { id: 'walk', es: 'Caminata', en: 'Walk', icon: 'directions_walk', tint: 'verde' },
  { id: 'cardio', es: 'Cardio', en: 'Cardio', icon: 'directions_run', tint: 'durazno' },
  { id: 'yoga', es: 'Yoga o pilates', en: 'Yoga or pilates', icon: 'self_improvement', tint: 'rosa' },
  { id: 'dance', es: 'Baile', en: 'Dance', icon: 'music_note', tint: 'rosa' },
  { id: 'bike', es: 'Bici', en: 'Bike', icon: 'directions_bike', tint: 'agua' },
  { id: 'swim', es: 'Natación', en: 'Swim', icon: 'pool', tint: 'agua' },
  { id: 'other', es: 'Otro', en: 'Other', icon: 'more_horiz', tint: 'plain' },
] as const satisfies { id: string; es: string; en: string; icon: string; tint: Tint }[];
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
  { id: 'light', es: 'Suave', en: 'Light', hintEs: 'paseo, estiramientos', hintEn: 'easy walk, stretching', icon: 'eco', tint: 'verde' },
  { id: 'moderate', es: 'Moderada', en: 'Moderate', hintEs: 'puedes hablar', hintEn: 'you can talk', icon: 'bolt', tint: 'rosa' },
  { id: 'hard', es: 'Intensa', en: 'Hard', hintEs: 'te cuesta hablar', hintEn: 'hard to talk', icon: 'local_fire_department', tint: 'durazno' },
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
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <Dialog
      title={editing ? (isEn ? 'Edit workout' : 'Editar entrenamiento') : (isEn ? 'Log workout' : 'Registrar entrenamiento')}
      onClose={onClose}
      size="lg"
      bodyClassName="flex flex-col gap-5"
      toolbar={
        <div role="radiogroup" aria-label={isEn ? 'Day' : 'Día'} className="self-start flex rounded-full bg-secondary p-1">
          {([['today', 'Hoy', 'Today'], ['yesterday', 'Ayer', 'Yesterday'], ['other', 'Otro día', 'Other day']] as const).map(([id, es, en]) => (
            <button key={id} type="button" role="radio" aria-checked={when === id} onClick={() => setWhen(id)}
              className={`min-h-8 px-3 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${when === id ? 'bg-foreground text-background' : 'text-muted-foreground'}`}>
              {isEn ? en : es}
            </button>
          ))}
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-end gap-3">
            <ProgressRing value={week.minutes} goal={WEEKLY_MINUTES_GOAL} extra={inWeek ? minutes : 0} className="size-14" width={11}><span className="text-sm font-semibold tabular-nums">{minutesAfter}</span></ProgressRing>
            <p className="flex-1 basis-40 text-sm text-muted-foreground">
              {inWeek
                ? (isEn ? `You reach ${minutesAfter} of ${WEEKLY_MINUTES_GOAL} minutes and ${strengthAfter} of ${STRENGTH_DAYS_GOAL} strength days this week.` : `Llegas a ${minutesAfter} de ${WEEKLY_MINUTES_GOAL} minutos y ${strengthAfter} de ${STRENGTH_DAYS_GOAL} días de fuerza esta semana.`)
                : (isEn ? 'This day is outside the current week.' : 'Este día queda fuera de la semana actual.')}
            </p>
            <button type="button" onClick={() => void submit()} disabled={saving} className="min-h-12 px-8 rounded-full bg-primary text-primary-foreground font-bold inline-flex items-center gap-2 cursor-pointer hover:bg-primary-hover disabled:opacity-60 shrink-0">
              <span aria-hidden className="material-symbols-outlined text-lg">check</span>{saving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save' : 'Guardar')}
            </button>
        </div>
      }
    >
      {when === 'other' && (
        <input type="date" aria-label={isEn ? 'Date' : 'Fecha'} value={otherDate} max={today} onChange={(e) => setOtherDate(e.target.value || yesterday)}
          className="self-start min-h-11 rounded-xl border border-border bg-background px-3 text-sm" />
      )}

      <section className="flex flex-col gap-2.5">
        <h3 className="text-[15px] font-semibold text-foreground">{isEn ? 'What did you do?' : '¿Qué hiciste?'}</h3>
        <div role="radiogroup" className="grid grid-cols-4 gap-2">
          {ACTIVITIES.map((a) => {
            const on = activity === a.id;
            return (
              <button key={a.id} type="button" role="radio" aria-checked={on} onClick={() => setActivity(a.id)}
                className={`min-h-[5.25rem] rounded-3xl flex flex-col items-center justify-center gap-1.5 text-sm font-semibold cursor-pointer transition-colors ${on ? `${TINT[a.tint].solid} ${a.tint === 'plain' ? 'text-background' : onSolid}` : `${TINT[a.tint].soft} ${TINT[a.tint].ink}`}`}>
                <span aria-hidden className="material-symbols-outlined !text-[28px]">{a.icon}</span>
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
            <h3 className="text-[15px] font-semibold text-foreground">{isEn ? 'Exercises' : 'Ejercicios'} <span className="font-normal text-muted-foreground">· {isEn ? 'optional' : 'opcional'}</span></h3>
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
          <h3 className="text-[15px] font-semibold text-foreground">{isEn ? 'Duration' : 'Duración'}</h3>
          <div className="flex items-center justify-center gap-4">
            <button type="button" aria-label={isEn ? 'Fewer minutes' : 'Menos minutos'} onClick={() => setMinutes((m) => Math.max(5, m - 5))} className={roundBtn}><Glyph name="remove" /></button>
            <ProgressRing value={minutes} goal={60} className="size-32"><span aria-live="polite" className="text-[2.625rem] font-semibold tracking-tighter tabular-nums">{minutes}</span><span className="text-xs text-muted-foreground mt-1">{isEn ? 'minutes' : 'minutos'}</span></ProgressRing>
            <button type="button" aria-label={isEn ? 'More minutes' : 'Más minutos'} onClick={() => setMinutes((m) => Math.min(300, m + 5))} className={roundBtn}><Glyph name="add" /></button>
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
          <h3 className="text-[15px] font-semibold text-foreground">{isEn ? 'Intensity' : 'Intensidad'}</h3>
          <div role="radiogroup" className="flex flex-col gap-2">
            {INTENSITIES.map((i) => {
              const on = intensity === i.id;
              return (
                <button key={i.id} type="button" role="radio" aria-checked={on} onClick={() => setIntensity(i.id)}
                  className={`min-h-16 p-2.5 pr-4 rounded-3xl flex items-center gap-3 text-left cursor-pointer ${on ? `${TINT[i.tint].soft} ring-2 ring-inset ${TINT[i.tint].ring}` : 'bg-secondary'}`}>
                  <span aria-hidden className={`size-11 shrink-0 rounded-full grid place-items-center ${TINT[i.tint].soft} ${TINT[i.tint].ink}`}><Glyph name={i.icon} className="!text-2xl" /></span>
                  <span className="text-[15px] font-semibold text-foreground leading-tight">{l(i)}<span className="block text-sm font-normal text-muted-foreground">{isEn ? i.hintEn : i.hintEs}</span></span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <section className="flex flex-col gap-2.5">
        <h3 className="text-[15px] font-semibold text-foreground">{isEn ? 'How did you feel?' : '¿Cómo te sentiste?'}</h3>
        <div role="radiogroup" aria-label={isEn ? 'How did you feel?' : '¿Cómo te sentiste?'} className="grid grid-cols-5 gap-2">
          {FEELINGS.map((f) => {
            const label = feelingLabel(f.value, !isEn);
            const on = feeling === f.value;
            return (
              <button key={f.value} type="button" role="radio" aria-checked={on} onClick={() => setFeeling(f.value)}
                className={`min-h-20 rounded-3xl flex flex-col items-center justify-center gap-1 text-xs font-semibold cursor-pointer ${on ? 'bg-rosa-soft text-vino ring-2 ring-inset ring-rosa' : 'bg-secondary text-muted-foreground'}`}>
                <span aria-hidden className="material-symbols-outlined !text-3xl">{f.icon}</span>{label}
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
    </Dialog>
  );
};
export default LogWorkoutModal;
