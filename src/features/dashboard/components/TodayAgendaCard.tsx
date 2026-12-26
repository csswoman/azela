'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import HabitDialog from '@/components/habits/HabitDialog';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useHabits } from '@/hooks/useHabits';
import { useHabitActivitySources } from '@/hooks/useHabitActivitySources';
import { useLocalToday } from '@/hooks/useLocalToday';
import { useMedications } from '@/hooks/useMedications';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { TODAY_CHANGED_EVENT, useTodayCheckin } from '@/hooks/useTodayCheckin';
import { useAppStore } from '@/stores/appStore';
import { loadDay, setDone, type MealEntry, type WorkoutEntry } from '@/services/plannerService';
import { weekStartOf } from '@/lib/planner/week';
import { instructionLabel } from '@/lib/medications/schedule';
import { readDailyLogs } from '@/lib/sync/readRecords';
import {
  buildTodayAgenda,
  currentDaySlot,
  groupAgendaBySlot,
  type TodayAgendaItem,
  type TodayAgendaSource,
  type TodayTimeSlot,
} from '@/lib/today/todayAgenda';
import { splitClock } from '../homeSummary';

const COPY = {
  es: {
    title: 'Lo siguiente',
    count: (done: number, total: number) => `${done} de ${total} ${total === 1 ? 'hecha' : 'hechas'}`,
    markTaken: 'Marcar tomada',
    markDone: 'Marcar hecha',
    logNow: 'Registrar',
    showDone: 'Ver lo que ya hiciste',
    hideDone: 'Ocultar lo que ya hiciste',
    showMore: (n: number) => `Ver ${n} más`,
    showLess: 'Ver menos',
    addActivity: 'Añadir actividad',
    allDone: 'Todo al día',
    allDoneBody: 'No te queda nada pendiente hoy.',
    undo: 'Deshacer',
    saved: 'Hecho',
    undone: 'Deshecho',
    pendingOffline: 'Guardado en este dispositivo, pendiente de subir',
    needsOnline: 'Necesita conexión',
    needsOnlineConfirm: 'Conéctate para marcar comidas o entrenos del plan.',
    actionError: 'No se pudo guardar el cambio.',
    retry: 'Reintentar',
    loadError: 'No pudimos cargar tu plan de hoy.',
    emptyTitle: 'Tu día está despejado',
    emptyBody: 'Añade un hábito o una actividad rápida para empezar.',
    planDay: 'Planear mi día',
    difficultTitle: 'Lo único de hoy',
    difficultEmpty: 'Nada pendiente',
    difficultEmptyBody: 'No tienes tomas por marcar. Descansar también cuenta.',
    slots: {
      morning: 'Por la mañana',
      afternoon: 'Por la tarde',
      evening: 'Por la noche',
      anytime: 'Cuando quieras',
    } as Record<TodayTimeSlot, string>,
  },
  en: {
    title: 'Up next',
    count: (done: number, total: number) => `${done} of ${total} done`,
    markTaken: 'Mark as taken',
    markDone: 'Mark as done',
    logNow: 'Log',
    showDone: 'See what you have done',
    hideDone: 'Hide what you have done',
    showMore: (n: number) => `Show ${n} more`,
    showLess: 'Show less',
    addActivity: 'Add activity',
    allDone: 'All caught up',
    allDoneBody: 'Nothing left for today.',
    undo: 'Undo',
    saved: 'Done',
    undone: 'Undone',
    pendingOffline: 'Saved on this device, pending upload',
    needsOnline: 'Needs a connection',
    needsOnlineConfirm: 'Go online to check off planned meals or workouts.',
    actionError: 'Could not save that change.',
    retry: 'Retry',
    loadError: 'Could not load today’s plan.',
    emptyTitle: 'Your day is open',
    emptyBody: 'Add a quick habit or activity to get started.',
    planDay: 'Plan my day',
    difficultTitle: 'The only thing today',
    difficultEmpty: 'Nothing pending',
    difficultEmptyBody: 'No doses left to mark. Rest counts too.',
    slots: {
      morning: 'In the morning',
      afternoon: 'In the afternoon',
      evening: 'In the evening',
      anytime: 'Anytime',
    } as Record<TodayTimeSlot, string>,
  },
} as const;

const TONE: Record<TodayAgendaSource, string> = {
  medication: 'bg-rosa-soft text-vino',
  checkin: 'bg-rosa-soft text-vino',
  meal: 'bg-durazno-soft text-durazno-ink',
  workout: 'bg-verde-soft text-verde-ink',
  habit: 'bg-lila-soft text-lila-ink',
};

/** Rows shown under the next item before "show more". */
const VISIBLE_ROWS = 3;

/** Example day for visitors without an account; the page header labels it as sample data. */
function sampleItems(date: string, es: boolean, difficultDay: boolean, hideNumbers: boolean): TodayAgendaItem[] {
  const row = (refId: string, source: TodayAgendaSource, slot: TodayTimeSlot, icon: string, title: string, time: string, done = false, instruction?: string): TodayAgendaItem => ({
    key: `${source}:${date}:${refId}`, source, date, refId, slot, icon, title, timeLabel: time, done,
    status: done ? 'done' : 'pending', module: 'core', href: '/dashboard', requiresOnline: false,
    ...(source === 'medication' ? { medication: { medId: refId, name: title, dose: '850 mg', time, taken: done, instruction } } : {}),
  });
  const dose = row('dose-2', 'medication', 'afternoon', 'medication', 'Metformina', '14:00', false, es ? 'Con la comida' : 'With lunch');
  if (difficultDay) return [dose];
  return [
    row('dose-1', 'medication', 'morning', 'medication', 'Metformina', '08:00', true, es ? 'Con el desayuno' : 'With breakfast'),
    row('breakfast', 'meal', 'morning', 'free_breakfast', es ? 'Desayuno con proteína' : 'Protein breakfast', '08:30', true),
    dose,
    row('walk', 'workout', 'afternoon', 'sneaker', hideNumbers ? (es ? 'Caminar' : 'Walk') : es ? 'Caminar 20 minutos' : 'Walk for 20 minutes', '18:30'),
    row('skin', 'habit', 'evening', 'bedtime', es ? 'Rutina de piel de noche' : 'Evening skin routine', '22:00'),
  ];
}

type UndoAction = {
  label: string;
  offlinePending?: boolean;
  run: () => Promise<void>;
};

export const TodayAgendaCard: React.FC<{ difficultDay?: boolean }> = ({ difficultDay = false }) => {
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const c = COPY[lang];
  const { isGuest, promptSignup } = useGuest();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const today = useLocalToday();
  const weekStart = useMemo(() => weekStartOf(), [today]);
  const care = useCarePrefs();
  const { hideNumbers } = useDisplayPrefs();
  const checkin = useTodayCheckin();
  const habitsApi = useHabits();
  const derivedSources = useHabitActivitySources(userId, today);
  const medsApi = useMedications();
  const recordsRevision = useRecordsRevision();

  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [workout, setWorkout] = useState<WorkoutEntry | null>(null);
  const [checkinLogged, setCheckinLogged] = useState(false);
  const [planLoading, setPlanLoading] = useState(true);
  const [planError, setPlanError] = useState(false);
  const [online, setOnline] = useState(true);
  const [showDone, setShowDone] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'info' | 'error'; message: string; undo?: UndoAction; retry?: () => void } | null>(null);
  const [offlineConfirmItem, setOfflineConfirmItem] = useState<TodayAgendaItem | null>(null);

  const inFlightRef = useRef<Set<string>>(new Set());
  const quantityTargetRef = useRef<Map<string, number>>(new Map());
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncOnline = () => setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  const showFeedback = useCallback((next: { kind: 'info' | 'error'; message: string; undo?: UndoAction; retry?: () => void }) => {
    setFeedback(next);
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 6000);
  }, []);

  useEffect(() => () => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
  }, []);

  const loadTodayPlan = useCallback(async () => {
    if (isGuest || !userId) {
      setMeals([]);
      setWorkout(null);
      setPlanError(false);
      setPlanLoading(false);
      return;
    }
    setPlanError(false);
    try {
      const [day, logRes] = await Promise.all([
        loadDay(today),
        readDailyLogs(userId, today, today, false),
      ]);
      setMeals(day.meals);
      setWorkout(day.workout);
      setCheckinLogged(logRes.data.length > 0);
    } catch {
      setPlanError(true);
    } finally {
      setPlanLoading(false);
    }
  }, [isGuest, userId, today]);

  useEffect(() => {
    void loadTodayPlan();
    const onRefresh = () => void loadTodayPlan();
    window.addEventListener(TODAY_CHANGED_EVENT, onRefresh);
    return () => window.removeEventListener(TODAY_CHANGED_EVENT, onRefresh);
  }, [loadTodayPlan, recordsRevision]);

  const medications = useMemo(
    () =>
      medsApi.todayDoses.map((d) => ({
        medId: d.med.id,
        name: d.med.name,
        dose: d.med.dose,
        time: d.time,
        taken: medsApi.isTaken(d.med.id, d.time),
        instruction: instructionLabel(d.med.time_instructions?.[d.time], lang) ?? undefined,
      })),
    [medsApi.todayDoses, medsApi.isTaken, lang],
  );

  const items = useMemo(
    () => {
      if (isGuest) return sampleItems(today, lang === 'es', difficultDay, hideNumbers);
      const agenda = buildTodayAgenda({
        date: today,
        lang,
        meals,
        workout,
        habits: habitsApi.habits,
        habitLogs: habitsApi.todayLogs,
        derivedSources,
        medications,
        checkinLogged: checkinLogged || Boolean(checkin.log.energyLevel || checkin.log.mood),
        carePrefs: care.prefs,
        difficultDay,
        hideTodayNumbersDuplicates: true,
        hideNumbers,
      });
      // On a difficult day the check-in already sits in the panel above.
      return difficultDay ? agenda.filter((i) => i.source !== 'checkin') : agenda;
    },
    [isGuest, today, lang, meals, workout, habitsApi.habits, habitsApi.todayLogs, derivedSources, medications, checkinLogged, checkin.log.energyLevel, checkin.log.mood, care.prefs, difficultDay, hideNumbers],
  );

  const slotNow = currentDaySlot();
  const { groups, nextItem, completedCount, totalCount } = useMemo(
    () => groupAgendaBySlot(items, slotNow),
    [items, slotNow],
  );
  const queue = groups.flatMap((g) => g.pending).filter((i) => i !== nextItem);
  const completed = items.filter((i) => i.done);
  const visible = showAll ? queue : queue.slice(0, VISIBLE_ROWS);

  const runToggle = useCallback(
    async (item: TodayAgendaItem) => {
      if (isGuest) {
        promptSignup();
        return;
      }
      if (item.source === 'checkin') return;

      if (item.requiresOnline && !online) {
        setOfflineConfirmItem(item);
        return;
      }

      if (inFlightRef.current.has(item.key)) return;
      inFlightRef.current.add(item.key);
      setOfflineConfirmItem(null);

      try {
        if (item.source === 'meal' && item.meal) {
          const meal = item.meal;
          const nextDone = !meal.done;
          setMeals((prev) => prev.map((m) => (m.id === meal.id ? { ...m, done: nextDone } : m)));
          try {
            await setDone('meal', meal.id, nextDone);
            showFeedback({
              kind: 'info',
              message: `${nextDone ? c.saved : c.undone}: ${meal.title}`,
              undo: {
                label: c.undo,
                run: async () => {
                  setMeals((prev) => prev.map((m) => (m.id === meal.id ? { ...m, done: meal.done } : m)));
                  await setDone('meal', meal.id, meal.done);
                },
              },
            });
          } catch {
            setMeals((prev) => prev.map((m) => (m.id === meal.id ? meal : m)));
            showFeedback({ kind: 'error', message: c.actionError, retry: () => void runToggle(item) });
          }
          return;
        }

        if (item.source === 'workout' && item.workout) {
          const w = item.workout;
          const nextDone = !w.done;
          setWorkout({ ...w, done: nextDone });
          try {
            await setDone('workout', w.id, nextDone);
            showFeedback({
              kind: 'info',
              message: `${nextDone ? c.saved : c.undone}: ${w.title}`,
              undo: {
                label: c.undo,
                run: async () => {
                  setWorkout(w);
                  await setDone('workout', w.id, w.done);
                },
              },
            });
          } catch {
            setWorkout(w);
            showFeedback({ kind: 'error', message: c.actionError, retry: () => void runToggle(item) });
          }
          return;
        }

        if (item.source === 'medication' && item.medication) {
          const med = item.medication;
          const nextTaken = !med.taken;
          try {
            await medsApi.setTaken(med.medId, med.time, nextTaken);
            showFeedback({
              kind: 'info',
              message: !online ? c.pendingOffline : `${nextTaken ? c.saved : c.undone}: ${med.name}`,
              undo: {
                label: c.undo,
                run: async () => {
                  await medsApi.setTaken(med.medId, med.time, med.taken);
                },
              },
            });
          } catch {
            showFeedback({ kind: 'error', message: c.actionError, retry: () => void runToggle(item) });
          }
          return;
        }

        if (item.source === 'habit' && item.habit) {
          const h = item.habit;
          const prevLog = habitsApi.getLogForHabit(h.id);
          const prevValue = prevLog?.value ?? 0;
          const prevDone = Boolean(prevLog?.completed);
          const prevStatus = prevLog?.status ?? (prevDone ? 'done' : 'pending');
          const prevStepDetails = Array.isArray(prevLog?.step_details) ? prevLog.step_details : null;
          const prevNote = prevLog?.note ?? null;
          const nextDone = !item.done;
          const nextValue = nextDone ? Math.max(h.goal || 1, prevValue || 1) : 0;
          const nextStepDetails = prevStepDetails
            ? prevStepDetails.map((s) => ({ ...s, done: nextDone }))
            : undefined;
          try {
            await habitsApi.logHabit(h.id, nextValue, nextDone, {
              date: today,
              status: nextDone ? 'done' : 'pending',
              ...(nextStepDetails !== undefined ? { stepDetails: nextStepDetails } : {}),
              source: 'manual',
            });
            showFeedback({
              kind: 'info',
              message: !online ? c.pendingOffline : `${nextDone ? c.saved : c.undone}: ${h.name}`,
              undo: {
                label: c.undo,
                run: async () => {
                  await habitsApi.logHabit(h.id, prevValue, prevDone, {
                    date: today,
                    status: prevStatus,
                    stepDetails: prevStepDetails,
                    note: prevNote,
                    source: 'manual',
                  });
                },
              },
            });
          } catch {
            showFeedback({ kind: 'error', message: c.actionError, retry: () => void runToggle(item) });
          }
        }
      } finally {
        inFlightRef.current.delete(item.key);
      }
    },
    [isGuest, promptSignup, online, showFeedback, c, medsApi, habitsApi, today],
  );

  // Quantity habits allow intentional rapid taps without dropping increments.
  const runIncrement = useCallback(
    async (item: TodayAgendaItem, delta: number) => {
      if (isGuest) {
        promptSignup();
        return;
      }
      if (!item.habit || !item.quantity) return;
      const h = item.habit;
      const currentLog = habitsApi.getLogForHabit(h.id);
      const base = quantityTargetRef.current.get(item.key) ?? currentLog?.value ?? item.quantity.value;
      const prevValue = currentLog?.value ?? item.quantity.value;
      const prevDone = Boolean(currentLog?.completed);
      const nextValue = Math.max(0, base + delta);
      quantityTargetRef.current.set(item.key, nextValue);
      const nextDone = nextValue >= item.quantity.goal;

      try {
        await habitsApi.logHabit(h.id, nextValue, nextDone, {
          date: today,
          status: nextDone ? 'done' : nextValue > 0 ? 'partial' : 'pending',
          source: 'manual',
        });
        showFeedback({
          kind: 'info',
          message: !online
            ? c.pendingOffline
            : hideNumbers
              ? `${h.name}: ${nextDone ? c.saved : 'OK'}`
              : `${h.name}: ${nextValue}/${item.quantity.goal} ${item.quantity.unit}`,
          undo: {
            label: c.undo,
            run: async () => {
              quantityTargetRef.current.set(item.key, prevValue);
              await habitsApi.logHabit(h.id, prevValue, prevDone, {
                date: today,
                status: prevDone ? 'done' : prevValue > 0 ? 'partial' : 'pending',
                source: 'manual',
              });
            },
          },
        });
      } catch {
        showFeedback({ kind: 'error', message: c.actionError });
      } finally {
        if (quantityTargetRef.current.get(item.key) === nextValue) {
          quantityTargetRef.current.delete(item.key);
        }
      }
    },
    [isGuest, promptSignup, habitsApi, today, online, hideNumbers, showFeedback, c],
  );

  const loading = !isGuest && (difficultDay ? medsApi.loading : planLoading && habitsApi.loading);
  const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  const primaryBtn = `${focus} w-full inline-flex items-center justify-center min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer`;
  const quietBtn = `${focus} inline-flex items-center gap-1.5 min-h-11 rounded-full text-[15px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer`;

  const nameOf = (item: TodayAgendaItem) =>
    item.medication?.dose ? `${item.title} ${item.medication.dose}` : item.title;
  const clockOf = (item: TodayAgendaItem) => splitClock(item.timeLabel, lang);
  /** The hour when there is one, then whatever else describes the item. */
  const detailOf = (item: TodayAgendaItem) => {
    const clock = clockOf(item);
    const extra = item.medication ? item.medication.instruction : item.subtitle;
    return [clock ? `${clock.clock} ${clock.period}` : null, extra].filter(Boolean).join(', ') || c.slots[item.slot];
  };

  const renderRow = (item: TodayAgendaItem) => (
    <li key={item.key} className="flex items-center gap-3">
      <span className={`grid place-items-center size-11 shrink-0 rounded-full ${TONE[item.source]}`}>
        <Icon name={item.icon} size={19} />
      </span>
      <Link href={item.href} className={`${focus} flex-1 min-w-0 rounded-lg hover:underline underline-offset-4 decoration-border`}>
        <span className={`text-base font-semibold leading-snug line-clamp-2 ${item.done ? 'text-muted-foreground' : 'text-foreground'}`}>{nameOf(item)}</span>
        <span className="block text-sm text-muted-foreground tabular-nums truncate">
          {item.requiresOnline && !online ? c.needsOnline : detailOf(item)}
        </span>
      </Link>
      {item.quantity && item.habit && !item.done && (
        <button
          type="button"
          aria-label={`${item.title}: +1`}
          onClick={() => void runIncrement(item, item.quantity!.step)}
          className={`${focus} grid place-items-center size-11 shrink-0 rounded-full bg-muted text-foreground hover:bg-segmented cursor-pointer`}
        >
          <Icon name="add" size={18} />
        </button>
      )}
      {item.quantity && item.habit && item.quantity.value > 0 && (
        <button
          type="button"
          aria-label={`${item.title}: -1`}
          onClick={() => void runIncrement(item, -item.quantity!.step)}
          className={`${focus} grid place-items-center size-11 shrink-0 rounded-full bg-muted text-foreground hover:bg-segmented cursor-pointer`}
        >
          <Icon name="remove" size={18} />
        </button>
      )}
      {item.source === 'checkin' ? (
        <Link href={item.href} aria-label={`${item.title}: ${c.logNow}`} className={`${focus} grid place-items-center size-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground`}>
          <Icon name={item.done ? 'check_circle' : 'chevron_right'} size={item.done ? 28 : 20} weight={item.done ? 'fill' : 'regular'} className={item.done ? 'text-verde' : ''} />
        </Link>
      ) : (
        <button
          type="button"
          role="checkbox"
          aria-checked={item.done}
          aria-label={nameOf(item)}
          onClick={() => void runToggle(item)}
          className={`${focus} grid place-items-center size-11 shrink-0 rounded-full cursor-pointer group`}
        >
          <span className={`grid place-items-center size-7 rounded-full border-2 transition-colors ${item.done ? 'border-verde bg-verde text-card' : 'border-muted-foreground group-hover:border-foreground'}`}>
            {item.done && <Icon name="check" size={16} weight="bold" />}
          </span>
        </button>
      )}
    </li>
  );

  const restMessage = (title: string, body: string) => (
    <div className="flex items-center gap-4 rounded-2xl bg-muted p-5">
      <span className="grid place-items-center size-14 shrink-0 rounded-full bg-verde-soft text-verde-ink">
        <Icon name="check" size={24} />
      </span>
      <div className="min-w-0">
        <p className="text-lg font-semibold text-foreground">{title}</p>
        <p className="text-[15px] text-muted-foreground">{body}</p>
      </div>
    </div>
  );

  const nextClock = nextItem ? clockOf(nextItem) : null;

  return (
    <section aria-labelledby="today-agenda-title" className="h-full bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="today-agenda-title" className="text-foreground text-xl tracking-tight">{difficultDay ? c.difficultTitle : c.title}</h2>
        {!difficultDay && !loading && totalCount > 0 && !hideNumbers && (
          <span className="text-[15px] text-muted-foreground tabular-nums">{c.count(completedCount, totalCount)}</span>
        )}
      </div>

      {offlineConfirmItem && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-durazno-soft px-4 py-2 text-sm text-durazno-ink">
          <span className="flex items-center gap-2"><Icon name="wifi_off" size={16} />{c.needsOnlineConfirm}</span>
          <button type="button" onClick={() => setOfflineConfirmItem(null)} className="min-h-10 font-semibold underline cursor-pointer">OK</button>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-1.5 text-sm font-medium ${feedback.kind === 'error' ? 'bg-durazno-soft text-durazno-ink' : 'bg-muted text-foreground'}`}
        >
          <span>{feedback.message}</span>
          <div className="flex items-center gap-3">
            {feedback.undo && (
              <button
                type="button"
                onClick={() => {
                  const action = feedback.undo;
                  setFeedback(null);
                  void action?.run();
                }}
                className="min-h-10 font-semibold text-vino hover:underline cursor-pointer"
              >
                {feedback.undo.label}
              </button>
            )}
            {feedback.retry && (
              <button
                type="button"
                onClick={() => {
                  const retry = feedback.retry;
                  setFeedback(null);
                  retry?.();
                }}
                className="min-h-10 font-semibold underline cursor-pointer"
              >
                {c.retry}
              </button>
            )}
          </div>
        </div>
      )}

      {planError && !isGuest && !difficultDay && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-2xl bg-durazno-soft px-4 py-1.5 text-sm text-durazno-ink">
          <span>{c.loadError}</span>
          <button type="button" onClick={() => void loadTodayPlan()} className="min-h-10 font-semibold underline cursor-pointer">{c.retry}</button>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-3 motion-safe:animate-pulse" aria-hidden="true">
          <div className="h-32 rounded-2xl bg-muted" />
          <div className="h-14 rounded-2xl bg-muted" />
          <div className="h-14 rounded-2xl bg-muted" />
        </div>
      ) : totalCount === 0 && !difficultDay ? (
        <div className="rounded-2xl bg-muted p-5 flex flex-col gap-4">
          <div>
            <p className="text-lg font-semibold text-foreground">{c.emptyTitle}</p>
            <p className="text-[15px] text-muted-foreground">{c.emptyBody}</p>
          </div>
          <button type="button" onClick={() => setAddOpen(true)} className={primaryBtn}>{c.addActivity}</button>
          <Link href={`/planner?week=${weekStart}`} className={`${quietBtn} self-center`}>{c.planDay}</Link>
        </div>
      ) : (
        <>
          {nextItem ? (
            <div className={`rounded-2xl bg-muted p-3.5 flex flex-col gap-3 ${difficultDay && queue.length === 0 ? 'flex-1 justify-between' : ''}`}>
              <div className="flex items-center gap-3.5">
                <span className={`grid place-items-center size-14 shrink-0 rounded-full ${TONE[nextItem.source]}`}>
                  <Icon name={nextItem.icon} size={25} />
                </span>
                <div className="min-w-0">
                  {nextClock && (
                    <p className="text-[26px] font-semibold leading-none tracking-[-0.03em] text-foreground tabular-nums mb-1">
                      {nextClock.clock} <span className="text-base font-normal tracking-normal text-muted-foreground">{nextClock.period}</span>
                    </p>
                  )}
                  <p className={`font-semibold text-foreground leading-snug line-clamp-2 ${nextClock ? 'text-base' : 'text-lg'}`}>{nameOf(nextItem)}</p>
                  {(!nextClock || nextItem.medication?.instruction || (!nextItem.medication && nextItem.subtitle)) && (
                    <p className="text-[15px] text-muted-foreground">
                      {nextItem.medication ? nextItem.medication.instruction : nextItem.subtitle ?? c.slots[nextItem.slot]}
                    </p>
                  )}
                </div>
              </div>
              {nextItem.source === 'checkin' ? (
                <Link href={nextItem.href} className={primaryBtn}>{c.logNow}</Link>
              ) : (
                <button type="button" onClick={() => void runToggle(nextItem)} className={primaryBtn}>
                  {nextItem.source === 'medication' ? c.markTaken : c.markDone}
                </button>
              )}
            </div>
          ) : difficultDay ? restMessage(c.difficultEmpty, c.difficultEmptyBody) : restMessage(c.allDone, c.allDoneBody)}

          {visible.length > 0 && <ul className="flex flex-col gap-2">{visible.map(renderRow)}</ul>}
          {queue.length > VISIBLE_ROWS && (
            <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className={`${quietBtn} self-start`}>
              {showAll ? c.showLess : c.showMore(queue.length - VISIBLE_ROWS)}
            </button>
          )}

          {!difficultDay && (
            <div className="mt-auto flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                {completed.length > 0 ? (
                  <button type="button" aria-expanded={showDone} aria-controls="agenda-done" onClick={() => setShowDone((v) => !v)} className={quietBtn}>
                    {showDone ? c.hideDone : c.showDone}
                    <Icon name={showDone ? 'expand_less' : 'expand_more'} size={18} />
                  </button>
                ) : <span />}
                <button type="button" onClick={() => (isGuest ? promptSignup() : setAddOpen(true))} className={quietBtn}>
                  <Icon name="add" size={18} />{c.addActivity}
                </button>
              </div>
              {showDone && <ul id="agenda-done" className="flex flex-col gap-2">{completed.map(renderRow)}</ul>}
            </div>
          )}
        </>
      )}

      {addOpen && (
        <HabitDialog
          lang={lang}
          existingNames={habitsApi.habits.map((h) => h.name)}
          onCreate={habitsApi.addHabit}
          onClose={() => setAddOpen(false)}
        />
      )}
    </section>
  );
};
