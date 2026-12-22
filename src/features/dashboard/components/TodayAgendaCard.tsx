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
import { readDailyLogs } from '@/lib/sync/readRecords';
import {
  buildTodayAgenda,
  currentDaySlot,
  groupAgendaBySlot,
  type TodayAgendaItem,
  type TodayTimeSlot,
} from '@/lib/today/todayAgenda';

const COPY = {
  es: {
    title: 'Tu día',
    today: 'Hoy',
    week: 'Mi semana',
    progress: 'Mi progreso',
    customize: 'Personalizar',
    addActivity: 'Añadir actividad',
    nextUp: 'Lo siguiente',
    showDone: (n: number) => `Ver ${n} ${n === 1 ? 'hecha' : 'hechas'}`,
    hideDone: (n: number) => `Ocultar ${n} ${n === 1 ? 'hecha' : 'hechas'}`,
    allDone: 'Todo al día',
    progressCount: (done: number, total: number) => `${done}/${total}`,
    undo: 'Deshacer',
    saved: 'Hecho',
    undone: 'Deshecho',
    pendingOffline: 'Guardado en este dispositivo · pendiente de subir',
    needsOnline: 'Esta acción requiere conexión para guardarse en tu plan.',
    needsOnlineConfirm: 'Conéctate para marcar comidas o entrenos del plan.',
    actionError: 'No se pudo guardar el cambio.',
    retry: 'Reintentar',
    loadError: 'No pudimos cargar tu plan de hoy.',
    emptyTitle: 'Tu día está despejado',
    emptyBody: 'Añade un hábito o una actividad rápida para empezar.',
    planDay: 'Planear mi día',
    guestHint: 'Crea tu cuenta para organizar tu día por mañana, tarde y noche.',
    difficultNote: 'Modo día difícil activo: solo lo esencial. Descansar también cuenta.',
    openDetail: 'Abrir detalle',
    slots: {
      morning: 'Mañana',
      afternoon: 'Tarde',
      evening: 'Noche',
      anytime: 'Cuando quieras',
    } as Record<TodayTimeSlot, string>,
  },
  en: {
    title: 'Your day',
    today: 'Today',
    week: 'My week',
    progress: 'My progress',
    customize: 'Customize',
    addActivity: 'Add activity',
    nextUp: 'Up next',
    showDone: (n: number) => `Show ${n} done`,
    hideDone: (n: number) => `Hide ${n} done`,
    allDone: 'All caught up',
    progressCount: (done: number, total: number) => `${done}/${total}`,
    undo: 'Undo',
    saved: 'Done',
    undone: 'Undone',
    pendingOffline: 'Saved on this device · pending upload',
    needsOnline: 'This action requires a connection to update your plan.',
    needsOnlineConfirm: 'Go online to check off planned meals or workouts.',
    actionError: 'Could not save that change.',
    retry: 'Retry',
    loadError: 'Could not load today’s plan.',
    emptyTitle: 'Your day is open',
    emptyBody: 'Add a quick habit or activity to get started.',
    planDay: 'Plan my day',
    guestHint: 'Create an account to organize your day into morning, afternoon, and evening.',
    difficultNote: 'Tough day mode active: essentials only. Rest counts too.',
    openDetail: 'Open details',
    slots: {
      morning: 'Morning',
      afternoon: 'Afternoon',
      evening: 'Evening',
      anytime: 'Anytime',
    } as Record<TodayTimeSlot, string>,
  },
} as const;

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
  const [expandedDone, setExpandedDone] = useState<Record<string, boolean>>({});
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
      })),
    [medsApi.todayDoses, medsApi.isTaken],
  );

  const items = useMemo(
    () =>
      buildTodayAgenda({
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
      }),
    [today, lang, meals, workout, habitsApi.habits, habitsApi.todayLogs, derivedSources, medications, checkinLogged, checkin.log.energyLevel, checkin.log.mood, care.prefs, difficultDay, hideNumbers],
  );

  const slotNow = currentDaySlot();
  const { groups, nextItem, completedCount, totalCount } = useMemo(
    () => groupAgendaBySlot(items, slotNow),
    [items, slotNow],
  );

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

  const loading = planLoading && habitsApi.loading;
  const isEmpty = !isGuest && !loading && totalCount === 0;

  return (
    <section
      aria-labelledby="today-agenda-title"
      className="bg-card rounded-[28px] border border-border p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 id="today-agenda-title" className="text-foreground text-[16px] sm:text-[18px] font-semibold tracking-tight">
            {c.title}
          </h2>
          {!isGuest && totalCount > 0 && !hideNumbers && (
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${completedCount === totalCount ? 'bg-leaf-soft text-leaf' : 'bg-muted text-muted-foreground'}`}>
              {completedCount === totalCount ? c.allDone : c.progressCount(completedCount, totalCount)}
            </span>
          )}
          {!isGuest && totalCount > 0 && hideNumbers && completedCount === totalCount && (
            <span className="inline-flex items-center rounded-full bg-leaf-soft text-leaf px-2.5 py-0.5 text-xs font-semibold">
              {c.allDone}
            </span>
          )}
        </div>

        <nav aria-label={c.title} className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/planner?week=${weekStart}&layers=habits`}
            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
          >
            <Icon name="calendar_month" size={15} />
            {c.week}
          </Link>
          <Link
            href="/progress"
            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
          >
            <Icon name="trending_up" size={15} />
            {c.progress}
          </Link>
          <Link
            href="/settings#customize"
            className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full text-muted-foreground text-xs font-semibold hover:text-foreground hover:bg-muted transition-colors"
          >
            <Icon name="tune" size={15} />
            {c.customize}
          </Link>
          {!difficultDay && (
            <button
              type="button"
              onClick={() => (isGuest ? promptSignup() : setAddOpen(true))}
              className="inline-flex items-center gap-1 min-h-9 px-3 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
            >
              <Icon name="add" size={15} />
              {c.addActivity}
            </button>
          )}
        </nav>
      </div>

      {difficultDay && (
        <p className="rounded-xl bg-lila-soft/60 text-foreground px-3.5 py-2.5 text-xs font-medium flex items-center gap-2">
          <Icon name="bedtime" size={16} className="text-lila-ink shrink-0" />
          {c.difficultNote}
        </p>
      )}

      {offlineConfirmItem && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-durazno-soft px-3.5 py-2.5 text-xs text-durazno-ink">
          <span className="flex items-center gap-1.5">
            <Icon name="cloud_off" size={15} />
            {c.needsOnlineConfirm}
          </span>
          <button
            type="button"
            onClick={() => setOfflineConfirmItem(null)}
            className="font-semibold underline cursor-pointer"
          >
            OK
          </button>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs font-medium ${
            feedback.kind === 'error' ? 'bg-durazno-soft text-durazno-ink' : 'bg-muted text-foreground'
          }`}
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
                className="font-semibold text-primary hover:underline cursor-pointer"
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
                className="font-semibold underline cursor-pointer"
              >
                {c.retry}
              </button>
            )}
          </div>
        </div>
      )}

      {planError && !isGuest && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-durazno-soft px-3.5 py-2 text-xs text-durazno-ink">
          <span>{c.loadError}</span>
          <button type="button" onClick={() => void loadTodayPlan()} className="font-semibold underline cursor-pointer">
            {c.retry}
          </button>
        </div>
      )}

      {isGuest ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted px-4 py-3">
          <p className="text-sm text-muted-foreground">{c.guestHint}</p>
          <button
            type="button"
            onClick={promptSignup}
            className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
          >
            {c.addActivity}
          </button>
        </div>
      ) : loading ? (
        <div className="flex flex-col gap-2.5 animate-pulse">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 rounded-xl bg-muted" />
          ))}
        </div>
      ) : isEmpty ? (
        <div className="rounded-2xl bg-muted px-4 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-foreground">{c.emptyTitle}</p>
            <p className="text-xs text-muted-foreground">{c.emptyBody}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
            >
              {c.addActivity}
            </button>
            <Link
              href={`/planner?week=${weekStart}`}
              className="inline-flex items-center min-h-10 px-3.5 rounded-full border border-border text-xs font-semibold text-foreground hover:bg-card"
            >
              {c.planDay}
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {nextItem && (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-rosa-soft/45 border border-border/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="size-8 rounded-full bg-card flex items-center justify-center shrink-0 text-primary">
                  <Icon name={nextItem.icon} size={17} />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">{c.nextUp}</p>
                  <p className="text-sm font-semibold text-foreground truncate">{nextItem.title}</p>
                </div>
              </div>
              {nextItem.source === 'checkin' ? (
                <Link
                  href={nextItem.href}
                  className="shrink-0 inline-flex items-center min-h-9 px-3 rounded-full bg-primary text-primary-foreground text-xs font-semibold"
                >
                  {c.openDetail}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => void runToggle(nextItem)}
                  className="shrink-0 inline-flex items-center gap-1 min-h-9 px-3 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
                >
                  <Icon name="check" size={14} />
                  {c.saved}
                </button>
              )}
            </div>
          )}

          {groups.map((group) => {
            const showCompleted = Boolean(expandedDone[group.slot]);
            return (
              <div key={group.slot} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {c.slots[group.slot]}
                    {group.slot === slotNow && (
                      <span className="ml-2 inline-block size-1.5 rounded-full bg-primary align-middle" aria-hidden="true" />
                    )}
                  </h3>
                  {group.completed.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandedDone((prev) => ({ ...prev, [group.slot]: !prev[group.slot] }))}
                      className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      {showCompleted ? c.hideDone(group.completed.length) : c.showDone(group.completed.length)}
                    </button>
                  )}
                </div>

                <ul className="flex flex-col gap-1.5">
                  {[...group.pending, ...(showCompleted ? group.completed : [])].map((item) => {
                    const isOfflineBlocked = item.requiresOnline && !online;
                    return (
                      <li
                        key={item.key}
                        className={`flex items-center gap-2.5 rounded-xl px-3 py-2 transition-colors ${
                          item.done ? 'bg-leaf-soft/45' : 'bg-muted/70'
                        }`}
                      >
                        {item.source === 'checkin' ? (
                          <Link
                            href={item.href}
                            className="size-9 rounded-full flex items-center justify-center shrink-0 bg-card border border-border text-primary hover:bg-segmented"
                            aria-label={item.title}
                          >
                            <Icon name={item.done ? 'check_circle' : item.icon} size={18} weight={item.done ? 'fill' : 'regular'} className={item.done ? 'text-leaf' : ''} />
                          </Link>
                        ) : (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={item.done}
                            aria-label={item.title}
                            onClick={() => void runToggle(item)}
                            className="size-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:bg-card transition-colors"
                          >
                            <Icon
                              name="check_circle"
                              size={22}
                              weight={item.done ? 'fill' : 'regular'}
                              className={item.done ? 'text-leaf' : isOfflineBlocked ? 'text-muted-foreground/50' : 'text-muted-foreground'}
                            />
                          </button>
                        )}

                        <Link href={item.href} className="flex-1 min-w-0 hover:underline decoration-border underline-offset-2">
                          <span className={`block text-sm font-medium truncate ${item.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                            {item.title}
                          </span>
                          {(item.subtitle || isOfflineBlocked) && (
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground truncate">
                              {item.subtitle}
                              {isOfflineBlocked && (
                                <span className="text-durazno-ink font-medium">· {c.needsOnline}</span>
                              )}
                            </span>
                          )}
                        </Link>

                        {item.timeLabel && (
                          <span className="text-xs text-muted-foreground tabular-nums shrink-0">{item.timeLabel}</span>
                        )}

                        {item.quantity && item.habit && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`${item.title}: -1`}
                              onClick={() => void runIncrement(item, -item.quantity!.step)}
                              disabled={item.quantity.value <= 0}
                              className="size-8 rounded-full bg-card border border-border flex items-center justify-center text-foreground disabled:opacity-40 cursor-pointer"
                            >
                              <Icon name="remove" size={14} />
                            </button>
                            <button
                              type="button"
                              aria-label={`${item.title}: +1`}
                              onClick={() => void runIncrement(item, item.quantity!.step)}
                              className="size-8 rounded-full bg-card border border-border flex items-center justify-center text-foreground cursor-pointer"
                            >
                              <Icon name="add" size={14} />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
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
