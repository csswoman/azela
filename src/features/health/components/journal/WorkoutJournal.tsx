'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { useWorkoutLogs, WorkoutLogInput } from '@/hooks/useWorkoutLogs';
import type { Routine } from '@/types/exercises';
import type { Effort, WeeklyActivity } from '@/lib/exercise/weeklyActivity';
import { addDays, computeStreak, dayTotals, isoDay, lastDoneByRoutine, lastProgramRoutine, setsOf, type HistoryItem } from '@/lib/exercise/trainingStats';
import { suggestWorkouts, type Suggestion } from '@/lib/exercise/suggestWorkout';
import { PROGRAMS, findProgramRoutine, programRoutineExercises } from '@/lib/planner/programs';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import { useLanguage } from '@/i18n/LanguageContext';
import WeeklyGoalCard from '../WeeklyGoalCard';
import SessionLogger, { type SessionPlan } from './SessionLogger';
import TrainingCalendar, { type PlannedDay } from './TrainingCalendar';
import WorkoutHistory from './WorkoutHistory';
import { isTimedExercise } from './ExercisePicker';

const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const WEEKDAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  phaseKey: string;
  effort: Effort;
  state: ReturnType<typeof useWorkoutLogs>;
  routines: Routine[];
  week: WeeklyActivity;
  pmos: boolean;
  /** Opens the "Crear rutina" tab. */
  onCreateRoutine: () => void;
}

function routinePlan(r: Routine, lang: 'es' | 'en' = 'es'): SessionPlan {
  return {
    title: r.name,
    source: 'routine',
    refId: r.id,
    refName: r.name,
    minutes: null,
    exercises: r.exercises.map((ex) => {
      const name = exerciseDisplayName(ex, lang);
      return { name, sets: ex.sets ?? 3, reps: ex.reps ?? '10', weight: ex.weight ?? null, timed: isTimedExercise(name, ex.bodyPart) };
    }),
  };
}

function programPlan(routineId: string): SessionPlan | null {
  const found = findProgramRoutine(routineId);
  if (!found) return null;
  const refName = `${found.program.name} · ${found.routine.label}`;
  return {
    title: refName,
    source: 'program',
    refId: routineId,
    refName,
    minutes: found.routine.minutes,
    exercises: programRoutineExercises(routineId).map((ex) => ({
      name: ex.name,
      sets: ex.sets,
      reps: ex.reps,
      timed: ex.category === 'cardio' && !ex.sets,
    })),
  };
}

const freePlan = (date?: string, exercise?: string, minutes?: number, isEn = false): SessionPlan => ({
  title: exercise ?? (isEn ? 'Free workout' : 'Entrenamiento libre'),
  source: 'free',
  refId: null,
  refName: null,
  minutes: minutes ?? null,
  exercises: exercise ? [{ name: exercise, timed: true, minutes: minutes ?? null }] : [],
  date,
});

function historyItemToPlan(item: HistoryItem): SessionPlan {
  const date = item.exercises[0]?.date ?? item.session?.date;
  const feeling = item.feeling ?? item.session?.feeling ?? item.exercises[0]?.feeling ?? 0;
  const note = item.session?.notes?.replace(/^Completed session: \d+ exercises saved( · )?|^Sesión completada: \d+ ejercicios guardados( · )?/, '') ?? item.exercises[0]?.notes ?? '';
  const source = (item.source === 'routine' || item.source === 'program') ? item.source : 'free';

  const exercises = item.exercises.map((ex) => {
    const sDetails = setsOf(ex);
    const hasSets = sDetails && sDetails.length > 0;
    const initialSets = hasSets ? sDetails.map((s) => ({
      reps: s.reps != null ? String(s.reps) : '',
      weight: s.weight != null ? String(s.weight) : '',
    })) : undefined;

    return {
      name: ex.exercise,
      sets: ex.sets ?? (initialSets ? initialSets.length : 3),
      reps: null,
      weight: ex.weightKg ?? null,
      timed: !hasSets && (ex.durationMinutes != null && ex.durationMinutes > 0),
      minutes: ex.durationMinutes ?? null,
      initialSets,
    };
  });

  return {
    title: item.title,
    source,
    refId: item.session?.refId ?? item.exercises[0]?.refId ?? null,
    refName: item.session?.refName ?? item.exercises[0]?.refName ?? item.title,
    exercises,
    minutes: item.minutes || (item.session?.durationMinutes ?? null),
    date,
    isEdit: true,
    editIds: item.ids,
    initialFeeling: feeling,
    initialNote: note,
  };
}

const Stat: React.FC<{ label: string; value: number; unit: string; icon: string }> = ({ label, value, unit, icon }) => (
  <div className="bg-card px-3.5 py-3 sm:px-4 flex items-center gap-3 min-w-0">
    <span aria-hidden className="material-symbols-outlined text-2xl text-primary shrink-0">{icon}</span>
    <div className="min-w-0">
      <p className="text-xs font-semibold text-muted-foreground truncate">{label}</p>
      <p className="text-xl font-bold text-foreground tabular-nums">{value} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p>
    </div>
  </div>
);

/** The "Diario" tab: start a session from what she already has, log it, and look back at the calendar and history. */
const WorkoutJournal: React.FC<Props> = ({ phaseKey, effort, state, routines, week, pmos, onCreateRoutine }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const { logs, loading, saving, addLogs, removeLogs } = state;
  const today = isoDay(new Date());
  const yesterday = addDays(today, -1);
  const [plan, setPlan] = useState<SessionPlan | null>(null);
  const [planKey, setPlanKey] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const loggerRef = useRef<HTMLDivElement>(null);

  const totals = useMemo(() => dayTotals(logs), [logs]);
  const streak = useMemo(() => computeStreak(totals.keys(), today), [totals, today]);
  const lastProgram = useMemo(() => lastProgramRoutine(logs), [logs]);
  const lastRoutines = useMemo(() => lastDoneByRoutine(logs), [logs]);
  const monthDays = useMemo(() => Array.from(totals.keys()).filter((d) => d.startsWith(today.slice(0, 7))).length, [totals, today]);
  const weekday = (new Date().getDay() + 6) % 7;

  const suggestions = useMemo(() => suggestWorkouts({
    effort,
    weekday,
    routines: routines.map((r) => ({ id: r.id, name: r.name, weekday: r.weekday ?? null, exerciseCount: r.exercises.length })),
    programs: PROGRAMS,
    lastProgramRoutineId: lastProgram?.refId ?? null,
    lastDoneByRoutine: lastRoutines,
    week,
    strengthYesterday: !!totals.get(yesterday)?.strength,
    trainedToday: totals.has(today),
  }), [effort, weekday, routines, lastProgram, lastRoutines, week, totals, yesterday, today]);

  // Program picker: defaults to the next day of the program she follows.
  const nextProgramDay = useMemo(() => {
    const found = lastProgram ? findProgramRoutine(lastProgram.refId) : null;
    if (!found) return { programId: PROGRAMS[0]?.id ?? '', routineId: PROGRAMS[0]?.routines[0]?.id ?? '' };
    const i = found.program.routines.findIndex((r) => r.id === found.routine.id);
    return { programId: found.program.id, routineId: found.program.routines[(i + 1) % found.program.routines.length].id };
  }, [lastProgram]);
  const [programId, setProgramId] = useState('');
  const [programDayId, setProgramDayId] = useState('');
  const [programTouched, setProgramTouched] = useState(false);
  // Follow the history as it loads, until she picks something herself.
  useEffect(() => {
    if (programTouched) return;
    setProgramId(nextProgramDay.programId);
    setProgramDayId(nextProgramDay.routineId);
  }, [nextProgramDay, programTouched]);
  const program = PROGRAMS.find((p) => p.id === programId);

  // Workouts planned in the weekly planner, for the calendar.
  const [planned, setPlanned] = useState<Map<string, PlannedDay>>(new Map());
  const loadPlanned = useCallback(async (y: number, m: number) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      const from = isoDay(new Date(y, m, 1));
      const to = isoDay(new Date(y, m + 1, 0));
      const { data, error } = await supabase
        .from('workout_plan_entries')
        .select('plan_date, title, kind, done')
        .eq('user_id', session.user.id)
        .gte('plan_date', from)
        .lte('plan_date', to);
      if (error) return;
      setPlanned(new Map((data ?? []).filter((r: any) => r.kind !== 'rest').map((r: any) => [r.plan_date, { title: r.title, kind: r.kind, done: !!r.done }])));
    } catch {
      // Offline: the calendar still shows what was trained.
    }
  }, []);
  useEffect(() => { void loadPlanned(+today.slice(0, 4), +today.slice(5, 7) - 1); }, [loadPlanned, today]);

  const start = (p: SessionPlan | null) => {
    if (!p) return;
    setPlan(p);
    setPlanKey((k) => k + 1);
    requestAnimationFrame(() => loggerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const startSuggestion = (s: Suggestion) => {
    if (s.kind === 'routine') { const r = routines.find((x) => x.id === s.routineId); if (r) start(routinePlan(r, language)); }
    else if (s.kind === 'program') start(programPlan(s.routineId));
    else start(freePlan(undefined, s.exercise, s.minutes, isEn));
  };
  const save = async (inputs: WorkoutLogInput[]) => {
    if (plan?.editIds && plan.editIds.length > 0) {
      await removeLogs(plan.editIds);
    }
    const ids = await addLogs(inputs);
    if (!ids) return false;
    const date = inputs[0]?.date ?? today;
    const wasEdit = !!plan?.isEdit;
    setPlan(null);
    setFlash(
      wasEdit
        ? (isEn ? 'Workout updated in your journal.' : 'Entrenamiento actualizado en tu diario.')
        : date === today
          ? (isEn ? 'Workout saved to your journal.' : 'Entrenamiento guardado en tu diario.')
          : (isEn ? `Workout saved on ${date}.` : `Entrenamiento guardado el ${date.split('-').reverse().join('/')}.`),
    );
    setTimeout(() => setFlash(null), 4000);
    return true;
  };

  const sortedRoutines = [...routines].sort((a, b) => Number(b.weekday === weekday) - Number(a.weekday === weekday) || (a.weekday ?? 7) - (b.weekday ?? 7));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-border bg-border shadow-sm">
        <Stat label={isEn ? "Active rhythm" : "Ritmo activo"} value={streak.current} unit={streak.current === 1 ? (isEn ? 'day' : 'día') : (isEn ? 'days' : 'días')} icon="spa" />
        <Stat label={isEn ? "Consistency record" : "Mayor constancia"} value={streak.longest} unit={streak.longest === 1 ? (isEn ? 'day' : 'día') : (isEn ? 'days' : 'días')} icon="favorite" />
        <Stat label={isEn ? "This month" : "Este mes"} value={monthDays} unit={monthDays === 1 ? (isEn ? 'day' : 'día') : (isEn ? 'days' : 'días')} icon="calendar_month" />
        <Stat label={isEn ? "This week" : "Esta semana"} value={week.minutes} unit="min" icon="timer" />
      </div>

      {flash && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-leaf/30 bg-leaf/10 px-4 py-3 text-sm font-semibold text-foreground">
          <span aria-hidden className="material-symbols-outlined text-lg text-leaf">check_circle</span>{flash}
        </p>
      )}

      <div ref={loggerRef} className="scroll-mt-24 bg-card rounded-2xl border border-border p-4 sm:p-6 shadow-sm">
        {plan ? (
          <SessionLogger key={planKey} plan={plan} phaseKey={phaseKey} logs={logs} today={today} saving={saving} onSave={save} onCancel={() => setPlan(null)} />
        ) : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              <h3 className="text-lg font-bold text-foreground">
                {totals.has(today) ? (isEn ? 'Anything else today?' : '¿Algo más hoy?') : (isEn ? 'What are you training today?' : '¿Qué entrenas hoy?')}
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {isEn ? 'Start from your routines or programs, or log what you did on your own.' : 'Empieza desde tus rutinas o programas, o anota lo que hiciste por tu cuenta.'}
              </p>
            </div>

            {suggestions.length > 0 && (
              <section aria-labelledby="journal-suggest-title" className="flex flex-col gap-2.5">
                <h4 id="journal-suggest-title" className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <span aria-hidden className="material-symbols-outlined text-base text-primary">auto_awesome</span>
                  {isEn ? 'Suggested for today' : 'Sugerido para hoy'}
                </h4>
                <div className={`grid gap-3 ${suggestions.length === 1 ? 'grid-cols-1' : suggestions.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
                  {suggestions.map((s, i) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => startSuggestion(s)}
                      className={`text-left rounded-xl border p-4 flex flex-col justify-between gap-2.5 transition-all cursor-pointer hover:border-primary/60 hover:shadow-sm ${i === 0 ? 'border-primary/40 bg-primary/5' : 'border-border bg-background'}`}
                    >
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-base">{s.icon}</span>
                          </span>
                          <span className="text-sm font-bold text-foreground text-balance">{s.title}</span>
                        </span>
                        <span className="text-xs text-muted-foreground text-pretty pl-9">{s.reason}</span>
                      </div>
                      <span className="pt-1 text-xs font-bold text-primary inline-flex items-center gap-1 self-end">
                        {isEn ? 'Log' : 'Registrar'}
                        <span aria-hidden className="material-symbols-outlined text-sm">arrow_forward</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 pt-1">
              {/* Card 1: Mis rutinas */}
              <section aria-labelledby="journal-routines-title" className="rounded-xl border border-border/80 bg-background/50 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span aria-hidden className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-lg">bookmark</span>
                    </span>
                    <div>
                      <h4 id="journal-routines-title" className="text-sm font-bold text-foreground">
                        {isEn ? 'My routines' : 'Mis rutinas'}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {isEn ? 'Personal templates' : 'Tus plantillas'}
                      </p>
                    </div>
                  </div>

                  {routines.length === 0 ? (
                    <div className="py-2 text-xs text-muted-foreground leading-relaxed">
                      {isEn ? 'Save routines tailored to your cycle phases or favorite exercises.' : 'Guarda rutinas adaptadas a las fases de tu ciclo o tus ejercicios favoritos.'}
                    </div>
                  ) : (
                    <ul className="flex flex-col gap-1.5 max-h-44 overflow-y-auto pr-1">
                      {sortedRoutines.map((r) => {
                        const weekdays = isEn ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT;
                        return (
                          <li key={r.id}>
                            <button
                              type="button"
                              onClick={() => start(routinePlan(r, language))}
                              className="w-full min-h-10 px-2.5 py-1.5 rounded-lg bg-secondary/40 hover:bg-secondary text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            >
                              <span className="min-w-0">
                                <span className="block text-xs font-semibold text-foreground truncate">{r.name}</span>
                                <span className="block text-[11px] text-muted-foreground">
                                  {r.exercises.length} {isEn ? 'exercises' : 'ejercicios'}
                                </span>
                              </span>
                              {r.weekday != null && (
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${r.weekday === weekday ? 'bg-primary text-primary-foreground' : 'bg-card text-muted-foreground'}`}>
                                  {r.weekday === weekday ? (isEn ? 'Today' : 'Hoy') : weekdays[r.weekday]}
                                </span>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="mt-auto pt-3">
                  {routines.length === 0 ? (
                    <button
                      type="button"
                      onClick={onCreateRoutine}
                      className="w-full min-h-10 px-4 rounded-full border border-primary/30 text-primary text-xs font-bold hover:bg-primary/5 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span aria-hidden className="material-symbols-outlined text-sm">add</span>
                      {isEn ? 'Create routine' : 'Crear una rutina'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onCreateRoutine}
                      className="w-full min-h-9 text-xs font-semibold text-primary hover:underline cursor-pointer text-center"
                    >
                      {isEn ? '+ Create another routine' : '+ Crear otra rutina'}
                    </button>
                  )}
                </div>
              </section>

              {/* Card 2: Día de un programa */}
              <section aria-labelledby="journal-program-title" className="rounded-xl border border-border/80 bg-background/50 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span aria-hidden className="size-8 rounded-lg bg-leaf/10 text-leaf flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-lg">fitness_center</span>
                    </span>
                    <div>
                      <h4 id="journal-program-title" className="text-sm font-bold text-foreground">
                        {isEn ? 'Program day' : 'Día de un programa'}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {isEn ? 'Structured progression' : 'Progresión pautada'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 py-1">
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {isEn ? 'Program' : 'Programa'}
                      </span>
                      <div className="relative">
                        <select
                          value={programId}
                          onChange={(e) => {
                            setProgramTouched(true);
                            setProgramId(e.target.value);
                            setProgramDayId(PROGRAMS.find((p) => p.id === e.target.value)?.routines[0]?.id ?? '');
                          }}
                          style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none', backgroundImage: 'none' }}
                          className="w-full min-h-10 rounded-xl border border-border bg-card px-3 pr-8 text-xs font-semibold text-foreground truncate cursor-pointer hover:border-leaf/50 focus-visible:outline-2 focus-visible:outline-leaf transition-colors"
                        >
                          <optgroup label={isEn ? 'At home' : 'En casa'}>
                            {PROGRAMS.filter((p) => p.category === 'home').map((p) => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </optgroup>
                          <optgroup label={isEn ? 'Gym' : 'Gimnasio'}>
                            {PROGRAMS.filter((p) => p.category === 'gym').map((p) => (
                              <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                          </optgroup>
                        </select>
                        <span aria-hidden className="material-symbols-outlined text-base text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
                          unfold_more
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {isEn ? 'Day' : 'Día'}
                      </span>
                      <div className="relative">
                        <select
                          value={programDayId}
                          onChange={(e) => {
                            setProgramTouched(true);
                            setProgramDayId(e.target.value);
                          }}
                          style={{ WebkitAppearance: 'none', MozAppearance: 'none', appearance: 'none', backgroundImage: 'none' }}
                          className="w-full min-h-10 rounded-xl border border-border bg-card px-3 pr-8 text-xs font-semibold text-foreground truncate cursor-pointer hover:border-leaf/50 focus-visible:outline-2 focus-visible:outline-leaf transition-colors"
                        >
                          {program?.routines.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}{r.minutes ? ` · ${r.minutes} min` : ''}{r.id === nextProgramDay.routineId && lastProgram ? (isEn ? ' (scheduled)' : ' (toca hoy)') : ''}
                            </option>
                          ))}
                        </select>
                        <span aria-hidden className="material-symbols-outlined text-base text-muted-foreground pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
                          unfold_more
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-auto pt-3">
                  <button
                    type="button"
                    disabled={!programDayId}
                    onClick={() => start(programPlan(programDayId))}
                    className="w-full min-h-10 px-4 rounded-full border border-leaf/40 bg-leaf/10 hover:bg-leaf/20 text-leaf text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
                  >
                    <span>{isEn ? 'Log this day' : 'Registrar este día'}</span>
                    <span aria-hidden className="material-symbols-outlined text-sm">arrow_forward</span>
                  </button>
                </div>
              </section>

              {/* Card 3: Ejercicio libre */}
              <section aria-labelledby="journal-free-title" className="rounded-xl border border-border/80 bg-background/50 p-4 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2.5 mb-2.5">
                    <span aria-hidden className="size-8 rounded-lg bg-sun/15 text-sun-ink flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-lg">edit_note</span>
                    </span>
                    <div>
                      <h4 id="journal-free-title" className="text-sm font-bold text-foreground">
                        {isEn ? 'Free workout' : 'Ejercicio libre'}
                      </h4>
                      <p className="text-[11px] text-muted-foreground">
                        {isEn ? 'Walk, mobility, yoga' : 'Caminata, clases o series'}
                      </p>
                    </div>
                  </div>

                  <div className="py-2 text-xs text-muted-foreground leading-relaxed">
                    {isEn
                      ? 'Log any activity: a fitness class, a brisk walk, or select from 1,300+ library exercises.'
                      : 'Anota cualquier actividad: una caminata, una clase, yoga o series con más de 1.300 ejercicios.'}
                  </div>
                </div>

                <div className="mt-auto pt-3">
                  <button
                    type="button"
                    onClick={() => start(freePlan(undefined, undefined, undefined, isEn))}
                    className="w-full min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-colors cursor-pointer shadow-xs"
                  >
                    {isEn ? 'Log workout' : 'Anotar entrenamiento'}
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </div>

      <WeeklyGoalCard pmos={pmos} week={week} loading={loading} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 items-start">
        <div className="lg:col-span-2 lg:sticky lg:top-20">
          <TrainingCalendar
            totals={totals}
            planned={planned}
            today={today}
            selected={selectedDate}
            onSelect={setSelectedDate}
            onMonthChange={(y, m) => void loadPlanned(y, m)}
          />
        </div>
        <div className="lg:col-span-3">
          <WorkoutHistory
            logs={logs}
            loading={loading}
            today={today}
            selectedDate={selectedDate}
            onClearDate={() => setSelectedDate(null)}
            onDelete={removeLogs}
            onEdit={(item) => start(historyItemToPlan(item))}
            onLogOnDate={(date) => start(freePlan(date, undefined, undefined, isEn))}
          />
        </div>
      </div>
    </div>
  );
};

export default WorkoutJournal;
