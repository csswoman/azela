'use client';

import React, { useEffect, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useHabits } from '@/hooks/useHabits';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { toISODate } from '@/lib/cycle/cycleEngine';
import type { Habit } from '@/types';
import {
  buildRoutineStepSnapshot,
  completeAllRoutineStepsSnapshot,
  dayOfUse,
  moveStep,
  productLabel,
  productStatus,
  resolveRoutineHabit,
  ROUTINE_HABITS,
  routineCandidates,
  routineSteps,
  SKIN_ZONES,
  summarizeRoutineLog,
  toggleRoutineStepSnapshot,
  weekDates,
  ZONE_KEYS,
  zoneCounts,
  type RoutineTime,
  type SkinProduct,
  type SkinZone,
} from '@/lib/skincare/skincare';
import { useSkincare } from './useSkincare';
import ProductsPanel from './ProductsPanel';
import SkinPhotos from './SkinPhotos';
import SkinNotesCard from './SkinNotesCard';
import TodayHabitsStrip from '@/components/habits/TodayHabitsStrip';
import { useHabitActivitySources } from '@/hooks/useHabitActivitySources';
import HabitDialog from '@/components/habits/HabitDialog';

type Lang = 'es' | 'en';
type Habits = ReturnType<typeof useHabits>;
const card = 'rounded-[28px] bg-card border border-border';

/* --------------------------------------------------------- Weekly routine */

const DAY_LETTERS = { es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] };

function WeeklyRoutine({ lang, habits, products, patchProduct, setPositions }: {
  lang: Lang; habits: Habits; products: SkinProduct[];
  patchProduct: ReturnType<typeof useSkincare>['patchProduct'];
  setPositions: ReturnType<typeof useSkincare>['setPositions'];
}) {
  const es = lang === 'es';
  const [time, setTime] = useState<RoutineTime>(() => (new Date().getHours() >= 15 ? 'evening' : 'morning'));
  const [adding, setAdding] = useState(false);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [trackError, setTrackError] = useState(false);
  const [stepFeedback, setStepFeedback] = useState<{ label: string; undo: () => Promise<void> } | null>(null);
  const today = toISODate(new Date());
  const week = weekDates(today);

  const resolution = resolveRoutineHabit(habits.habits, time);
  const habit = resolution.habit;
  const doneDates = new Set(habit ? habits.weekLogs.filter((l) => l.habit_id === habit.id && l.completed).map((l) => l.date) : []);
  const partialDates = new Set(
    habit ? habits.weekLogs.filter((l) => l.habit_id === habit.id && !l.completed && l.status === 'partial').map((l) => l.date) : [],
  );
  const todayLog = habit ? habits.weekLogs.find((l) => l.habit_id === habit.id && l.date === today) : undefined;
  const summary = summarizeRoutineLog(todayLog);
  const steps = routineSteps(products, time, today);
  const candidates = routineCandidates(products, time, today);
  const timeLabel = time === 'morning' ? (es ? 'mañana' : 'morning') : (es ? 'noche' : 'evening');

  // Auto-persist unambiguous legacy name matches once so renaming or switching language never breaks the link.
  useEffect(() => {
    if (!resolution.needsLinkMigration || !resolution.habit) return;
    const h = resolution.habit;
    void habits.updateHabit(h.id, {
      linked_activity_type: 'skincare',
      linked_activity_id: time,
      linked_activity_rule: 'routine_done',
      tracking_mode: 'routine',
      time_of_day: time,
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolution.needsLinkMigration, resolution.habit?.id, time]);

  const linkCandidate = async (candidate: Habit) => {
    setLinkingId(candidate.id);
    setTrackError(false);
    try {
      await habits.updateHabit(candidate.id, {
        linked_activity_type: 'skincare',
        linked_activity_id: time,
        linked_activity_rule: 'routine_done',
        tracking_mode: 'routine',
        time_of_day: time,
      });
    } catch {
      setTrackError(true);
    } finally {
      setLinkingId(null);
    }
  };

  const todaySnapshot = buildRoutineStepSnapshot(steps, todayLog?.step_details);
  const savedStepMap = new Map(
    summary.mode === 'detailed' && todayLog?.step_details
      ? todayLog.step_details.map((s) => [s.id, s.done])
      : [],
  );

  const toggleStep = async (stepId: string) => {
    if (!habit) return;
    const prevValue = todayLog?.value ?? 0;
    const prevCompleted = Boolean(todayLog?.completed);
    const prevStatus = todayLog?.status ?? (prevCompleted ? 'done' : 'pending');
    const prevDetails = todayLog?.step_details ?? null;

    const outcome = toggleRoutineStepSnapshot(todaySnapshot, stepId);
    await habits.logHabit(habit.id, outcome.completed ? 1 : 0, outcome.completed, {
      date: today,
      status: outcome.status,
      stepDetails: outcome.steps,
      source: 'manual',
    });
    setStepFeedback({
      label: outcome.completed
        ? (es ? 'Rutina completada' : 'Routine completed')
        : (es ? `${outcome.doneCount}/${outcome.totalCount} pasos marcados` : `${outcome.doneCount}/${outcome.totalCount} steps checked`),
      undo: async () => {
        await habits.logHabit(habit.id, prevValue, prevCompleted, {
          date: today,
          status: prevStatus,
          stepDetails: prevDetails,
          source: 'manual',
        });
      },
    });
  };

  const completeAllToday = async () => {
    if (!habit) return;
    const prevValue = todayLog?.value ?? 0;
    const prevCompleted = Boolean(todayLog?.completed);
    const prevStatus = todayLog?.status ?? (prevCompleted ? 'done' : 'pending');
    const prevDetails = todayLog?.step_details ?? null;

    const hasSteps = todaySnapshot.length > 0;
    const outcome = hasSteps ? completeAllRoutineStepsSnapshot(todaySnapshot) : null;
    await habits.logHabit(habit.id, 1, true, {
      date: today,
      status: 'done',
      stepDetails: outcome ? outcome.steps : null,
      source: 'manual',
    });
    setStepFeedback({
      label: es ? 'Rutina completada' : 'Routine completed',
      undo: async () => {
        await habits.logHabit(habit.id, prevValue, prevCompleted, {
          date: today,
          status: prevStatus,
          stepDetails: prevDetails,
          source: 'manual',
        });
      },
    });
  };

  const zonesText = (p: SkinProduct) => p.zones.map((z) => SKIN_ZONES[z][lang]).join(', ');
  const move = (i: number, delta: -1 | 1) => void setPositions(time, moveStep(steps, i, delta, time));
  const removeStep = (p: SkinProduct) => void patchProduct(p.id, {
    routine_times: p.routine_times.filter((t) => t !== time),
    [time === 'morning' ? 'morning_position' : 'evening_position']: null,
  });
  const addStep = (p: SkinProduct) => void patchProduct(p.id, {
    routine_times: [...p.routine_times, time],
    [time === 'morning' ? 'morning_position' : 'evening_position']: steps.length,
  });
  const track = async () => {
    setAdding(true);
    setTrackError(false);
    try {
      await habits.addHabit({
        name: ROUTINE_HABITS[time][lang],
        goal: 1,
        unit: es ? 'veces' : 'times',
        tracking_mode: 'routine',
        time_of_day: time,
        linked_activity_type: 'skincare',
        linked_activity_id: time,
        linked_activity_rule: 'routine_done',
      });
    } catch {
      setTrackError(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className={`${card} p-5 sm:p-7 flex flex-col gap-5`} aria-labelledby="skin-week-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="skin-week-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Tu rutina semanal' : 'Your weekly routine'}</h3>
        <div role="group" aria-label={es ? 'Momento del día' : 'Time of day'} className="inline-flex items-center gap-1 rounded-full bg-segmented p-1">
          {(['morning', 'evening'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={time === t} onClick={() => setTime(t)}
              className={`inline-flex items-center gap-2 min-h-11 px-4 sm:px-5 rounded-full text-sm font-semibold transition-colors ${time === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
              <Icon name={t === 'morning' ? 'wb_sunny' : 'nightlight'} size={18} />
              {t === 'morning' ? (es ? 'Mañana' : 'Morning') : (es ? 'Noche' : 'Evening')}
            </button>
          ))}
        </div>
      </div>

      <ol className="grid grid-cols-7 gap-1 sm:gap-2.5" aria-label={es ? `Rutina de ${timeLabel} esta semana` : `This week's ${timeLabel} routine`}>
        {week.map((date, i) => {
          const done = doneDates.has(date);
          const partial = !done && partialDates.has(date);
          const isToday = date === today;
          const future = date > today;
          const content = (
            <>
              <span className="text-xs sm:text-sm font-semibold">{DAY_LETTERS[lang][i]}</span>
              <Icon
                name={done ? 'check_circle' : partial ? 'timelapse' : 'radio_button_unchecked'}
                size={22}
                weight={done ? 'regular' : 'light'}
              />
              <span className="text-xs sm:text-sm tabular-nums">{Number(date.slice(8))}</span>
            </>
          );
          const tone = done
            ? 'bg-rosa-soft text-vino'
            : partial
              ? 'bg-durazno-soft text-durazno-ink'
              : 'bg-muted text-muted-foreground';
          const base = `flex w-full flex-col items-center gap-1 sm:gap-1.5 rounded-2xl px-0.5 py-2.5 sm:py-3 ${tone} ${future ? 'opacity-50' : ''} ${isToday ? 'ring-2 ring-rosa/60 ring-offset-2 ring-offset-card' : ''}`;
          const stateText = done
            ? (es ? 'hecha' : 'done')
            : partial
              ? (es ? 'parcial' : 'partial')
              : (es ? 'sin marcar' : 'not marked');
          const label = `${new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric' })}: ${stateText}`;
          return (
            <li key={date}>
              {isToday && habit ? (
                <button
                  type="button"
                  aria-pressed={done}
                  aria-label={label}
                  onClick={() => void (done ? habits.logHabit(habit.id, 0, false, { date: today, status: 'pending', stepDetails: null, source: 'manual' }) : completeAllToday())}
                  className={`${base} cursor-pointer hover:opacity-90 transition-opacity focus-visible:outline-2 focus-visible:outline-primary`}
                >
                  {content}
                </button>
              ) : (
                <div className={base} aria-label={label} role="img">{content}</div>
              )}
            </li>
          );
        })}
      </ol>

      {habit && (
        <div className="flex flex-wrap items-center justify-between gap-3 -mt-1">
          <p className="text-sm text-muted-foreground">
            {summary.mode === 'detailed'
              ? (es ? `Hoy: ${summary.doneCount}/${summary.totalCount} pasos marcados.` : `Today: ${summary.doneCount}/${summary.totalCount} steps checked.`)
              : summary.mode === 'legacy'
                ? (es ? 'Rutina de hoy marcada como hecha (sin detalle por paso).' : 'Today’s routine marked done (no per-step detail).')
                : (es ? 'Toca hoy o marca cada paso aquí abajo.' : 'Tap today or check off each step below.')}
          </p>
          {!summary.completed && (
            <button
              type="button"
              onClick={() => void completeAllToday()}
              className="inline-flex items-center gap-1.5 min-h-10 rounded-full bg-rosa-soft px-4 text-sm font-semibold text-vino hover:opacity-90 cursor-pointer"
            >
              <Icon name="check" size={16} weight="bold" />
              {es ? 'Completar rutina' : 'Complete routine'}
            </button>
          )}
        </div>
      )}

      {stepFeedback && (
        <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-2.5 text-sm text-foreground">
          <span>{stepFeedback.label}</span>
          <button
            type="button"
            onClick={async () => {
              const undoFn = stepFeedback.undo;
              setStepFeedback(null);
              await undoFn();
            }}
            className="min-h-9 rounded-full bg-card px-3.5 text-xs font-semibold text-vino hover:bg-segmented cursor-pointer"
          >
            {es ? 'Deshacer' : 'Undo'}
          </button>
        </div>
      )}

      {!habit && resolution.ambiguousCandidates.length > 1 && (
        <div className="flex flex-col gap-2 rounded-2xl bg-durazno-soft px-4 py-3 text-sm text-durazno-ink">
          <p className="font-semibold">
            {es ? `Hay ${resolution.ambiguousCandidates.length} hábitos que coinciden con la rutina de ${timeLabel}.` : `There are ${resolution.ambiguousCandidates.length} habits matching your ${timeLabel} routine.`}
          </p>
          <p className="text-xs">
            {es ? 'Elige cuál vincular. Ambos historiales se conservan.' : 'Pick which one to link. Both histories are preserved.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {resolution.ambiguousCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                disabled={linkingId === cand.id}
                onClick={() => void linkCandidate(cand)}
                className="min-h-10 rounded-full bg-card px-4 text-sm font-semibold text-foreground hover:bg-segmented cursor-pointer disabled:opacity-50"
              >
                {cand.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {!habit && resolution.ambiguousCandidates.length === 0 && !habits.loading && (
        <div className="flex flex-col gap-2 rounded-2xl bg-muted px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{es ? `Sigue tu rutina de ${timeLabel} en Hoy para marcarla cada día.` : `Track your ${timeLabel} routine in Today to tick it off each day.`}</p>
            <button type="button" disabled={adding} onClick={() => void track()} className="min-h-11 rounded-full bg-card px-4 text-sm font-semibold text-foreground hover:bg-segmented disabled:opacity-50 cursor-pointer">
              {es ? 'Seguir como hábito' : 'Track as a habit'}
            </button>
          </div>
          {trackError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {es ? 'No se pudo activar el seguimiento. Comprueba tu conexión.' : 'Could not enable tracking. Check your connection.'}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h4 className="text-sm sm:text-base font-semibold text-foreground">{es ? `Pasos de la rutina de ${timeLabel}` : `${time === 'morning' ? 'Morning' : 'Evening'} routine steps`}</h4>
          {steps.length > 1 && <p className="text-sm text-muted-foreground">{es ? 'Usa las flechas para ordenarlos' : 'Use the arrows to reorder'}</p>}
        </div>
        {steps.length === 0 ? (
          <p className="rounded-2xl bg-muted px-4 py-4 text-sm text-muted-foreground">
            {es ? 'Aún no hay pasos. Añade tus productos a esta rutina.' : 'No steps yet. Add your products to this routine.'}
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {steps.map((p, i) => {
              const stepDone = savedStepMap.get(p.id) === true;
              return (
                <li key={p.id} className={`flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 rounded-2xl px-3 py-2.5 ${stepDone ? 'bg-verde-soft/60' : 'bg-muted'}`}>
                  {habit ? (
                    <button
                      type="button"
                      aria-pressed={stepDone}
                      aria-label={`${stepDone ? (es ? 'Desmarcar' : 'Uncheck') : (es ? 'Marcar' : 'Check')} ${productLabel(p)}`}
                      onClick={() => void toggleStep(p.id)}
                      className={`size-9 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer ${stepDone ? 'bg-verde text-card' : 'bg-card text-muted-foreground hover:bg-segmented'}`}
                    >
                      <Icon name={stepDone ? 'check' : 'radio_button_unchecked'} size={18} weight={stepDone ? 'bold' : 'light'} />
                    </button>
                  ) : (
                    <span className="size-8 shrink-0 rounded-full bg-card flex items-center justify-center text-sm font-semibold tabular-nums text-foreground">{i + 1}</span>
                  )}
                  <div className="min-w-[140px] flex-1">
                    <p className={`text-[15px] font-semibold leading-tight truncate ${stepDone ? 'text-verde-ink line-through' : 'text-foreground'}`}>{productLabel(p)}</p>
                    {p.zones.length > 0 && <p className="text-sm text-muted-foreground truncate">{zonesText(p)}</p>}
                  </div>
                  {steps.length > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      {i > 0 && (
                        <button type="button" onClick={() => move(i, -1)}
                          aria-label={es ? `Subir ${p.title}` : `Move ${p.title} up`}
                          className="size-10 rounded-full bg-card flex items-center justify-center text-foreground hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer">
                          <Icon name="expand_less" size={18} weight="bold" />
                        </button>
                      )}
                      {i < steps.length - 1 && (
                        <button type="button" onClick={() => move(i, 1)}
                          aria-label={es ? `Bajar ${p.title}` : `Move ${p.title} down`}
                          className="size-10 rounded-full bg-card flex items-center justify-center text-foreground hover:bg-segmented focus-visible:outline-2 focus-visible:outline-primary cursor-pointer">
                          <Icon name="expand_more" size={18} weight="bold" />
                        </button>
                      )}
                    </div>
                  )}
                  <button type="button" onClick={() => removeStep(p)} aria-label={es ? `Quitar ${p.title} de la rutina` : `Remove ${p.title} from the routine`}
                    className="size-11 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card focus-visible:outline-2 focus-visible:outline-primary">
                    <Icon name="close" size={18} />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {candidates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-sm text-muted-foreground">{es ? 'Añadir de tus productos:' : 'Add from your products:'}</span>
            {candidates.map((p) => (
              <button key={p.id} type="button" onClick={() => addStep(p)}
                className="inline-flex items-center gap-1.5 min-h-11 rounded-full border border-dashed border-border-separator px-4 text-sm text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                <Icon name="add" size={16} />{productLabel(p)}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Zones */

function CareZones({ lang, products, zones, onToggle }: { lang: Lang; products: SkinProduct[]; zones: SkinZone[]; onToggle: (z: SkinZone) => void }) {
  const es = lang === 'es';
  const counts = zoneCounts(products, toISODate(new Date()));
  return (
    <section className={`${card} p-5 sm:p-7 flex flex-col gap-4`} aria-labelledby="skin-zones-title">
      <div>
        <div className="flex items-center gap-2">
          <h3 id="skin-zones-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Zonas que cuidas' : 'Areas you care for'}</h3>
          <InfoTooltip label={es ? 'Sobre las zonas' : 'About areas'}>
            <p>{es ? 'Marca las zonas que quieres seguir. El número indica cuántos de tus productos aplicas en cada una; los asignas al añadir o editar un producto.' : 'Mark the areas you want to follow. The number shows how many of your products you apply there; assign them when adding or editing a product.'}</p>
          </InfoTooltip>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{es ? 'Toca las zonas donde aplicas tus productos.' : 'Tap the areas where you apply your products.'}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:gap-3">
        {ZONE_KEYS.map((z) => {
          const on = zones.includes(z);
          const n = counts[z];
          return (
            <li key={z}>
              <button type="button" aria-pressed={on} onClick={() => onToggle(z)}
                className={`w-full flex items-center gap-2 sm:gap-3 min-h-12 sm:min-h-14 rounded-2xl border px-3 sm:px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary cursor-pointer ${on ? 'border-rosa bg-rosa-soft/60 text-vino' : 'border-transparent bg-muted text-foreground hover:bg-segmented'}`}>
                <Icon name={SKIN_ZONES[z].icon} size={20} className="shrink-0" />
                <span className={`flex-1 min-w-0 truncate text-sm sm:text-[15px] ${on ? 'font-semibold' : ''}`}>{SKIN_ZONES[z][lang]}</span>
                {n > 0 && <span className={`text-xs sm:text-sm shrink-0 ${on ? 'font-semibold' : 'text-muted-foreground'}`}>{n} <span className="hidden sm:inline">{es ? (n === 1 ? 'producto' : 'productos') : (n === 1 ? 'product' : 'products')}</span></span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------------- Timeline */

function ProductTimeline({ lang, products }: { lang: Lang; products: SkinProduct[] }) {
  const es = lang === 'es';
  const today = toISODate(new Date());
  const dated = products
    .filter((p) => p.entry_date)
    .sort((a, b) => (b.entry_date ?? '').localeCompare(a.entry_date ?? ''));
  if (dated.length === 0) return null;

  const fmt = (iso: string) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');

  return (
    <section className={`${card} p-5 sm:p-7 flex flex-col gap-3`} aria-labelledby="skin-timeline-title">
      <div className="flex items-center justify-between gap-2">
        <h3 id="skin-timeline-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">
          {es ? 'Cronología de productos' : 'Product timeline'}
        </h3>
        <span className="text-xs text-muted-foreground">{es ? 'Privada' : 'Private'}</span>
      </div>
      <ol className="flex flex-col gap-2">
        {dated.slice(0, 8).map((p) => {
          const s = productStatus(p, today);
          const day = dayOfUse(p, today);
          return (
            <li key={p.id} className="flex items-start gap-3 rounded-2xl bg-muted px-3.5 py-2.5 text-sm">
              <span className={`mt-0.5 size-2.5 shrink-0 rounded-full ${s === 'active' ? 'bg-verde' : s === 'paused' ? 'bg-durazno' : 'bg-muted-foreground'}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground truncate">{productLabel(p)}</p>
                <p className="text-xs text-muted-foreground">
                  {es ? 'Inicio' : 'Started'} {fmt(p.entry_date!)}
                  {p.opened_at && p.opened_at !== p.entry_date ? ` · ${es ? 'Abierto' : 'Opened'} ${fmt(p.opened_at)}` : ''}
                  {p.paused_at ? ` · ${es ? 'Pausado' : 'Paused'} ${fmt(p.paused_at)}` : ''}
                  {p.end_date ? ` · ${es ? 'Hasta' : 'Until'} ${fmt(p.end_date)}` : ''}
                </p>
              </div>
              {s === 'active' && day != null && (
                <span className="shrink-0 text-xs font-semibold text-verde-ink tabular-nums">
                  {es ? `Día ${day}` : `Day ${day}`}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------- Page */

function SkincareContent({ lang, userId }: { lang: Lang; userId: string | null }) {
  const es = lang === 'es';
  const habits = useHabits();
  const derivedSources = useHabitActivitySources(userId, habits.today);
  const skin = useSkincare(userId);
  const [addingHabit, setAddingHabit] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  // Links such as /skincare?add=habit open the dialog straight away.
  useEffect(() => {
    if (!userId) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('add') !== 'habit') return;
    setAddingHabit(true);
    url.searchParams.delete('add');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, [userId]);

  const header = (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">{es ? 'Hábitos y piel' : 'Habits & skin'}</h1>
        <p className="mt-1 text-sm sm:text-base text-muted-foreground">{es ? 'Pequeños pasos, sin rachas que castigan.' : 'Small steps, no streaks that punish.'}</p>
      </div>
      {userId && (
        <button type="button" onClick={() => setAddingHabit(true)} className="cta-bloom inline-flex items-center gap-2 min-h-11 px-5 rounded-full text-sm font-bold">
          <Icon name="add" size={18} weight="bold" />{es ? 'Añadir hábito' : 'Add habit'}
        </button>
      )}
    </header>
  );

  if (!userId) {
    return (
      <>
        {header}
        <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para guardar tus hábitos, rutina, productos y fotos de piel.' : 'Sign in to save your habits, skin routine, products and photos.'}</p>
      </>
    );
  }

  return (
    <>
      {header}
      {(addingHabit || editingHabit) && (
        <HabitDialog
          lang={lang}
          habit={editingHabit}
          existingNames={habits.habits.map((h) => h.name)}
          onCreate={habits.addHabit}
          onUpdate={habits.updateHabit}
          onPause={habits.pauseHabit}
          onResume={habits.resumeHabit}
          onArchive={habits.archiveHabit}
          onAdd={habits.addCustomHabit}
          onClose={() => { setAddingHabit(false); setEditingHabit(null); }}
        />
      )}

      <TodayHabitsStrip lang={lang} habits={habits} derivedSources={derivedSources} onEditHabit={setEditingHabit} />

      <div className="flex flex-wrap items-center justify-between gap-3 -mb-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">{es ? 'Cuidado de piel' : 'Skin care'}</h2>
          <InfoTooltip label={es ? 'Sobre el cuidado de piel' : 'About skin care'}>
            <p>{es ? 'Organiza tus pasos de mañana y noche, registra desde cuándo usas cada producto y compara fotos de la misma zona. No diagnostica ni recomienda activos o dosis.' : 'Organise your morning and evening steps, record when you started each product and compare photos of the same area. It does not diagnose or recommend ingredients or doses.'}</p>
          </InfoTooltip>
        </div>
        <span className="inline-flex items-center gap-2 min-h-10 rounded-full bg-card border border-border px-4 text-sm font-semibold text-foreground">
          <Icon name="lock" size={16} />{es ? 'Solo tú puedes ver esto' : 'Only you can see this'}
        </span>
      </div>

      {skin.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">
          <p>{es ? 'No se pudo cargar o guardar. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not load or save. Check your connection and try again.'}</p>
          <button type="button" onClick={() => void skin.reload()} className="min-h-11 rounded-full bg-card px-4 font-semibold">{es ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-5 sm:gap-6 items-start">
        <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
          <WeeklyRoutine lang={lang} habits={habits} products={skin.products} patchProduct={skin.patchProduct} setPositions={skin.setPositions} />
          <ProductsPanel lang={lang} skin={skin} />
          <SkinPhotos lang={lang} userId={userId} products={skin.products} />
        </div>
        <div className="flex flex-col gap-5 sm:gap-6 min-w-0">
          <CareZones lang={lang} products={skin.products} zones={skin.zones} onToggle={(z) => void skin.toggleZone(z)} />
          <SkinNotesCard lang={lang} caredZones={skin.zones} />
          <ProductTimeline lang={lang} products={skin.products} />
        </div>
      </div>

    </>
  );
}

export default function Skincare() {
  const { language } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 flex flex-col gap-5 sm:gap-7 pb-32">
        <AccountScope>{(userId) => <SkincareContent lang={lang} userId={userId} />}</AccountScope>
      </div>
    </div>
  );
}
