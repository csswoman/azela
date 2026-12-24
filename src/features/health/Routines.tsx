'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EXERCISE_ATTRIBUTION, fetchWorkoutVideos, getExercisesByIds, loadExercisesDataset } from '@/services/exercisesService';
import { Exercise, WorkoutVideo, Routine } from '@/types/exercises';
import phaseData from '@/data/phaseExercises.json';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { effortPhaseFallback, suggestEffort, summarizeWeek, weekStartOf, type Effort } from '@/lib/exercise/weeklyActivity';
import { Dialog } from '@/components/ui/Dialog';
import LogWorkoutModal from './components/LogWorkoutModal';
import EditSessionModal from './components/EditSessionModal';
import TrainingLogView from './components/TrainingLogView';
import type { HistoryItem } from '@/lib/exercise/trainingStats';
import { RoutinePlayer, type RoutinePlay } from './components/RoutinePlayer';
import { daysPatch, routineDays } from '@/lib/exercise/routineDays';
import { addDays, groupHistory, lastSetsFor } from '@/lib/exercise/trainingStats';
import { PHASE_WHY, COPY, pick, resolvePhaseTabWhy } from './phaseTabCopy';
import RoutineBuilder from './components/RoutineBuilder';
import { ProgramsExplorer } from './components/ProgramsExplorer';
import { VideoModal } from './components/RoutinesComponents';
import { useGuest } from '@/hooks/useGuest';
import { useLanguage } from '@/i18n/LanguageContext';
import GuestPreviewBanner from '@/components/layout/GuestPreviewBanner';
import AddToRoutineDialog, { type AddToRoutineRequest } from './components/AddToRoutineDialog';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { OneRepMaxCalculator } from './components/OneRepMaxCalculator';
import { ActivityExperienceCard } from './components/ActivityExperienceCard';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import {
  DEFAULT_MOVEMENT_PREFS,
  isExerciseExcluded,
  readMovementPrefs,
  saveMovementPrefs,
  type MovementPrefs,
} from '@/lib/exercise/movementPrefs';
import { AdaptWorkoutModal } from '@/features/planner/AdaptWorkoutModal';
import { shortenDuration } from '@/lib/exercise/adaptiveMovement';
import { TodaySession } from './components/movement/TodaySession';
import { WeekCard } from './components/movement/WeekCard';
import { QuickLogCard, QUICK_ACTIVITIES, type QuickActivity } from './components/movement/QuickLogCard';
import { RoutineCards } from './components/movement/RoutineCards';
import { WeeklyPlan } from './components/movement/WeeklyPlan';
import { MovementPrefsDialog } from './components/movement/MovementPrefsDialog';
import { ExerciseInfoDialog } from './components/movement/ExerciseInfoDialog';
import { VideosExplorer } from './components/movement/VideosExplorer';
import { ExercisesExplorer } from './components/movement/ExercisesExplorer';
import { LoadDrawing } from './components/movement/LoadDrawing';
import { Glyph, TintIcon, card, historyStyle, linkBtn, primaryBtn, roundBtn } from './components/movement/ui';

const PHASE_KEY_MAP: Record<string, string> = {
  Menstrual: 'menstrual',
  Follicular: 'follicular',
  Ovulation: 'ovulation',
  Luteal: 'luteal',
};

const PHASE_NAMES_ES: Record<string, string> = { menstrual: 'Menstrual', follicular: 'Folicular', ovulation: 'Ovulación', luteal: 'Lútea' };
const PHASE_NAMES_EN: Record<string, string> = { menstrual: 'Menstrual', follicular: 'Follicular', ovulation: 'Ovulation', luteal: 'Luteal' };

// The phase is a starting point, not a rule: suggestEffort() adjusts it to today's energy and the
// copy only suggests. Exercises shown per effort level are a count, not a different catalog.
const EFFORT_COPY: Record<Effort, { label: { es: string; en: string }; examples: { es: string; en: string }; count: number }> = {
  gentle: {
    label: { es: 'Sesión suave', en: 'Gentle session' },
    examples: { es: 'Caminata, movilidad, yoga o pilates suave. Elige según cómo te sientas.', en: 'Walking, mobility, gentle yoga or pilates. Choose by how you feel.' },
    count: 3,
  },
  moderate: {
    label: { es: 'Sesión moderada', en: 'Moderate session' },
    examples: { es: 'Fuerza con pesos cómodos, pilates o cardio conversacional. Elige según cómo te sientas.', en: 'Strength with comfortable weights, pilates, or conversational cardio. Choose by how you feel.' },
    count: 4,
  },
  strong: {
    label: { es: 'Sesión intensa', en: 'Intense session' },
    examples: { es: 'Fuerza con más carga, intervalos o un circuito. Elige según cómo te sientas.', en: 'Heavier strength, intervals, or a circuit. Choose by how you feel.' },
    count: 5,
  },
};
type RoutineTab = 'today' | 'explore' | 'routines';
// "log" (calendar of workouts) is reached from Hoy, not from the tab bar.
type RoutineView = RoutineTab | 'log';
type ExploreSection = 'programs' | 'videos' | 'exercises';

const getTabs = (isEs: boolean): { id: RoutineTab; label: string; icon: string }[] => [
  { id: 'today', label: isEs ? 'Hoy' : 'Today', icon: 'calendar_today' },
  { id: 'explore', label: isEs ? 'Explorar' : 'Explore', icon: 'explore' },
  { id: 'routines', label: isEs ? 'Mis rutinas' : 'My routines', icon: 'bookmarks' },
];

// Old deep links (/routines?tab=phase) land on the closest new section.
const LEGACY_TABS: Record<string, { view: RoutineView; section?: ExploreSection }> = {
  programs: { view: 'explore', section: 'programs' },
  phase: { view: 'explore', section: 'exercises' },
  videos: { view: 'explore', section: 'videos' },
  builder: { view: 'routines' },
  create: { view: 'routines' },
  log: { view: 'log' },
  today: { view: 'today' },
  explore: { view: 'explore' },
  routines: { view: 'routines' },
};

const Routines: React.FC = () => {
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const { isGuest, promptSignup } = useGuest();
  const { t, language } = useLanguage();
  const isEs = language === 'es';
  const TABS = useMemo(() => getTabs(isEs), [isEs]);
  const workoutLogs = useWorkoutLogs();
  const [energyToday, setEnergyToday] = useState<number | null>(null);

  const [view, setView] = useState<RoutineView>('today');
  const [section, setSection] = useState<ExploreSection>('programs');
  // Deep link such as /routines?tab=phase (used by the home page phase card).
  useEffect(() => {
    const target = LEGACY_TABS[new URLSearchParams(window.location.search).get('tab') ?? ''];
    if (!target) return;
    setView(target.view);
    if (target.section) setSection(target.section);
  }, []);
  const [recommendedExercises, setRecommendedExercises] = useState<Exercise[]>([]);
  const [workoutVideos, setWorkoutVideos] = useState<WorkoutVideo[]>([]);
  // Phase chosen in Explorar; null means "Todas" (videos) / the user's own phase (exercises).
  const [explorePhase, setExplorePhase] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [userRoutines, setUserRoutines] = useState<Routine[]>([]);
  const [routinesLoading, setRoutinesLoading] = useState(true);
  const [addRequest, setAddRequest] = useState<AddToRoutineRequest | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [quickDoneIds, setQuickDoneIds] = useState<Record<string, boolean>>({});
  const [activeVideo, setActiveVideo] = useState<WorkoutVideo | null>(null);
  const [play, setPlay] = useState<RoutinePlay | null>(null);
  const [editingRoutine, setEditingRoutine] = useState<Routine | null>(null);
  const [calculadoraOpen, setCalculadoraOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [info, setInfo] = useState<Exercise | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [logDate, setLogDate] = useState<string | null>(null);
  const [logInitialActivity, setLogInitialActivity] = useState<'strength' | 'walk' | 'cardio' | 'yoga' | 'dance' | 'bike' | 'swim' | 'other' | null>(null);
  const [logEditing, setLogEditing] = useState<{ ids: string[]; date: string; title: string; minutes: number; feeling: number | null; notes: string | null } | null>(null);
  const [editSession, setEditSession] = useState<HistoryItem | null>(null);
  const [movementPrefs, setMovementPrefs] = useState<MovementPrefs>(DEFAULT_MOVEMENT_PREFS);
  const [prefsUserId, setPrefsUserId] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [shortMode, setShortMode] = useState(false);
  const [adaptOpen, setAdaptOpen] = useState(false);
  const editItem = (item: HistoryItem, date: string) => (item.source === 'quick' ? openLog(date, item) : setEditSession(item));
  const openLog = (date: string | null = null, item?: HistoryItem, activity?: 'strength' | 'walk' | 'cardio' | 'yoga' | 'dance' | 'bike' | 'swim' | 'other') => {
    if (isGuest) return promptSignup();
    setLogDate(date);
    setLogInitialActivity(activity ?? null);
    setLogEditing(item && date ? { ids: item.ids, date, title: item.title, minutes: item.minutes, feeling: item.feeling, notes: item.exercises[0]?.notes ?? item.session?.notes ?? null } : null);
    setLogOpen(true);
  };
  const [effortPick, setEffortPick] = useState<Effort | null>(null);
  const [freeActivity, setFreeActivity] = useState<QuickActivity>('walk');
  const [freeMinutes, setFreeMinutes] = useState(30);

  // The phase comes from the cycle and is never picked by hand. Guests have no cycle, so they see
  // the follicular phase as an example.
  const phaseKey = !isGuest && cycleInfo ? PHASE_KEY_MAP[cycleInfo.phase] || 'follicular' : 'follicular';
  const phaseNames = isEs ? PHASE_NAMES_ES : PHASE_NAMES_EN;
  const today = toISODate(new Date());
  const history = useMemo(() => groupHistory(workoutLogs.logs), [workoutLogs.logs]);
  const week = useMemo(() => summarizeWeek(workoutLogs.logs), [workoutLogs.logs]);
  const recentHistory = useMemo(() => history.flatMap((d) => d.items.map((item) => ({ date: d.date, item }))).slice(0, 4), [history]);
  const historyByDate = useMemo(() => new Map(history.map((d) => [d.date, d.items])), [history]);
  const paused = !!cycleInfo?.paused;
  const periodLate = (cycleInfo?.daysLate ?? 0) > 0;
  const suggestion = suggestEffort(phaseReliable ? phaseKey : '', energyToday, periodLate);
  const effortId = effortPick ?? suggestion.effort;
  const eff = EFFORT_COPY[effortId];
  const usesPhaseContext = isGuest || phaseReliable;
  const viewKey = explorePhase ?? (usesPhaseContext ? phaseKey : effortPhaseFallback(effortId));
  const todayContextEyebrow = usesPhaseContext
    ? `${isEs ? 'Para tu fase' : 'For your phase'}: ${phaseNames[phaseKey].toLowerCase()}`
    : energyToday != null
      ? (isEs ? 'Según tu energía de hoy' : 'Based on today’s energy')
      : (isEs ? 'Según cómo te sientes hoy' : 'Based on how you feel today');
  // Saved routines carry a weekday (0 = Monday).
  const inRoutineIds = useMemo(() => new Set(userRoutines.flatMap((r) => r.exercises.map((e) => e.id))), [userRoutines]);
  const todayFormatted = new Date().toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = todayFormatted.charAt(0).toUpperCase() + todayFormatted.slice(1);
  const weekdayNames = isEs ? ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] : ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  // Today's energy from the daily log, used to adjust the phase suggestion.
  const recordsRevision = useRecordsRevision();
  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;
      if (active) {
        setPrefsUserId(session.user.id);
        setMovementPrefs(readMovementPrefs(session.user.id));
      }
      const day = toISODate(new Date());
      const { data } = await readDailyLogs(session.user.id, day, day, false);
      if (active) setEnergyToday(data[0]?.energy_level ?? null);
    })().catch(() => {});
    return () => { active = false; };
  }, [recordsRevision]);

  const updateMovementPrefs = (patch: Partial<MovementPrefs>) => {
    setMovementPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveMovementPrefs(prefsUserId, next);
      return next;
    });
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const currentPhaseData = (phaseData as any)[viewKey];
        if (currentPhaseData) {
          await loadExercisesDataset();
          setRecommendedExercises(getExercisesByIds(currentPhaseData.exerciseIds));
        }

        const videos = await fetchWorkoutVideos();
        setWorkoutVideos(videos);
        setError(null);
      } catch (err) {
        console.error('Error loading routines data:', err);
        setError(isEs ? 'No se pudieron cargar las rutinas. Por favor intenta de nuevo.' : 'Could not load routines. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    if (!cycleLoading) loadData();
    fetchUserRoutines();
  }, [cycleLoading, viewKey, reloadKey]);

  const fetchUserRoutines = async () => {
    setRoutinesLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from('routines')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setUserRoutines(data || []);
    } catch (err) {
      console.error('Error fetching user routines:', err);
      showToast(isEs ? 'No pudimos cargar tus rutinas guardadas.' : 'Could not load your saved routines.');
    } finally {
      setRoutinesLoading(false);
    }
  };

  // The training days are set from "Mis rutinas", not while building the routine.
  const updateRoutineDays = async (routine: Routine, days: number[]) => {
    const patch = daysPatch(days);
    const { error } = await supabase.from('routines').update(patch).eq('id', routine.id);
    if (error) throw error;
    setUserRoutines((prev) => prev.map((r) => (r.id === routine.id ? { ...r, ...patch } : r)));
  };
  // The plan shows one routine per day: picking one replaces the previous one on that day.
  const assignDay = async (weekday: number, routineId: string | null) => {
    const previous = userRoutines.filter((x) => x.id !== routineId && routineDays(x).includes(weekday));
    if (routineId && previous.length > 0) {
      const dayLabel = weekdayNames[weekday];
      const ok = window.confirm(
        isEs
          ? `¿Reemplazar "${previous[0].name}" el ${dayLabel}?`
          : `Replace "${previous[0].name}" on ${dayLabel}?`,
      );
      if (!ok) return;
    }
    try {
      for (const r of previous) await updateRoutineDays(r, routineDays(r).filter((d) => d !== weekday));
      const chosen = userRoutines.find((r) => r.id === routineId);
      if (chosen && !routineDays(chosen).includes(weekday)) await updateRoutineDays(chosen, [...routineDays(chosen), weekday]);
      const dayLabel = weekdayNames[weekday];
      if (chosen && previous.length > 0) {
        showToast(isEs ? `${chosen.name} asignada al ${dayLabel} (reemplazó a ${previous[0].name}).` : `${chosen.name} set for ${dayLabel} (replaced ${previous[0].name}).`);
      } else if (chosen) {
        showToast(isEs ? `${chosen.name} asignada al ${dayLabel}.` : `${chosen.name} set for ${dayLabel}.`);
      } else if (previous.length > 0) {
        showToast(isEs ? `${dayLabel} marcado como descanso.` : `${dayLabel} set to rest.`);
      }
    } catch {
      showToast(isEs ? 'No se pudo guardar el día.' : 'Could not save the day.');
    }
  };

  const showToast = (message: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  };
  // Guests get the sign-up prompt: routines are saved to the account.
  const openAddToRoutine = (request: AddToRoutineRequest) => (isGuest ? promptSignup() : setAddRequest(request));
  const closeAddToRoutine = React.useCallback(() => setAddRequest(null), []);
  const onRoutineSaved = (message: string) => {
    setAddRequest(null);
    showToast(message);
    void fetchUserRoutines();
  };
  // A video counts once per day: the button turns into "saved" when it is already in today's history.
  const videoLogName = (v: WorkoutVideo) => `${v.category === 'gym' ? 'Fuerza: ' : ''}${v.title}`.slice(0, 80);
  const activeVideoLogged = !!activeVideo && workoutLogs.logs.some(
    (l) => l.date === today && l.notes === 'Video guiado' && l.exercise === videoLogName(activeVideo),
  );

  // Sets of the last log of an exercise, to prefill the program guide.
  const getLastSets = (exerciseName: string, exerciseId?: string | null) => lastSetsFor(workoutLogs.logs, exerciseName, exerciseId);

  const startRoutine = (r: Routine) => (isGuest ? promptSignup() : setPlay({ title: r.name, eyebrow: isEs ? 'Mi rutina' : 'My routine', exercises: r.exercises, refId: r.id, source: 'routine' }));
  const filteredRecommended = useMemo(
    () => recommendedExercises.filter((ex) => !isExerciseExcluded(exerciseDisplayName(ex, language), movementPrefs.excludedKeywords)),
    [recommendedExercises, language, movementPrefs.excludedKeywords],
  );
  const baseSessionCount = shortMode ? Math.max(2, Math.ceil(eff.count * 0.6)) : eff.count;
  const sessionExercises = filteredRecommended.slice(0, baseSessionCount);
  const sessionEstimatedMinutes = shortMode
    ? shortenDuration(eff.count * 5)
    : sessionExercises.length * 5;
  const startPhaseSession = () => setPlay({ title: eff.label[isEs ? 'es' : 'en'], eyebrow: todayContextEyebrow, exercises: sessionExercises, refId: null, source: 'free' });
  const toggleQuickExercise = async (ex: Exercise) => {
    if (isGuest) return promptSignup();
    const name = exerciseDisplayName(ex, language);
    const already = quickDoneIds[ex.id] || workoutLogs.logs.some((l) => l.date === today && l.exercise === name.slice(0, 80));
    if (already) return;
    setQuickDoneIds((prev) => ({ ...prev, [ex.id]: true }));
    const setsCount = effortId === 'gentle' ? 2 : effortId === 'strong' ? 4 : 3;
    const ok = await workoutLogs.addLog({
      exercise: name.slice(0, 80),
      sets: setsCount,
      weightKg: null,
      durationMinutes: null,
      feeling: 3,
      notes: isEs ? 'Registro en 1 toque' : '1-tap log',
      phase: phaseReliable ? phaseKey : null,
      source: 'free',
    });
    if (ok) {
      showToast(isEs ? `${name} registrado.` : `${name} logged.`);
    } else {
      setQuickDoneIds((prev) => ({ ...prev, [ex.id]: false }));
      showToast(isEs ? 'No se pudo guardar. Intenta de nuevo.' : 'Could not save. Please try again.');
    }
  };

  const activityLabel = (id: string) => QUICK_ACTIVITIES.find((a) => a.id === id)![isEs ? 'es' : 'en'];
  const submitFree = async () => {
    if (isGuest) return promptSignup();
    const ok = await workoutLogs.addLog({
      exercise: activityLabel(freeActivity),
      sets: null,
      weightKg: null,
      durationMinutes: freeMinutes,
      feeling: 3,
      notes: 'Registro rápido',
      phase: phaseReliable ? phaseKey : null,
      source: 'quick',
    });
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    showToast(
      ok
        ? (isEs ? 'Entrenamiento guardado.' : 'Workout saved.')
        : offline
          ? (isEs ? 'Sin conexión. Intenta de nuevo cuando recuperes red.' : 'Offline. Try again when back online.')
          : (isEs ? 'No se pudo guardar. Intenta de nuevo.' : 'Could not save. Please try again.'),
    );
  };

  const handleCompleteWorkout = () => {
    // A finished video goes to the workout log so it counts for the streak and the weekly goal.
    if (activeVideo) {
      void workoutLogs.addLog({
        exercise: videoLogName(activeVideo),
        sets: null,
        weightKg: null,
        durationMinutes: activeVideo.durationMinutes > 0 ? Math.round(activeVideo.durationMinutes) : null,
        feeling: 3,
        notes: 'Video guiado',
        phase: phaseReliable ? phaseKey : null,
        source: 'video',
        refId: activeVideo.id,
        refName: activeVideo.title.slice(0, 120),
      });
    }
  };

  const scroller = useRef<HTMLDivElement>(null);
  const toTop = () => scroller.current?.scrollTo({ top: 0 });
  // The builder stays mounted while hidden, so an unfinished routine is not lost.
  const openBuilder = (routine: Routine | null) => {
    if (isGuest) return promptSignup();
    setEditingRoutine(routine);
    setView('routines');
    setBuilderOpen(true);
    toTop();
  };
  const closeBuilder = () => {
    setBuilderOpen(false);
    setEditingRoutine(null);
    toTop();
  };
  const isExerciseDone = (ex: Exercise) => !!quickDoneIds[ex.id] || workoutLogs.logs.some((l) => l.date === today && l.exercise === exerciseDisplayName(ex, language).slice(0, 80));
  const chosenPhase = !!explorePhase || usesPhaseContext;
  const suggestedLabel = chosenPhase ? phaseNames[viewKey] : eff.label[isEs ? 'es' : 'en'];
  const suggestedName = chosenPhase ? (isEs ? `Rutina ${phaseNames[viewKey]}` : `Routine ${viewKey}`) : eff.label[isEs ? 'es' : 'en'];
  const suggestedWhy = chosenPhase
    ? (PHASE_WHY[viewKey] ? pick(PHASE_WHY[viewKey], language) : undefined)
    : resolvePhaseTabWhy({ phaseKey: '', effort: effortId, hasEnergy: energyToday != null, lang: language });
  const withName = (ex: Exercise) => ({ ...ex, name: exerciseDisplayName(ex, language) });
  const assignExercise = (ex: Exercise) => {
    setInfo(null);
    openAddToRoutine({ label: exerciseDisplayName(ex, language), suggestedName, exercises: [withName(ex)] });
  };

  const goTab = (id: RoutineTab) => (id === 'routines' && isGuest ? promptSignup() : setView(id));
  const plannedToday = (r: Routine) => routineDays(r).includes((new Date().getDay() + 6) % 7);
  const weekStart = weekStartOf(new Date());
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const todayWeekday = (new Date().getDay() + 6) % 7;

  return (
    <div ref={scroller} className="flex-1 min-w-0 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full min-w-0 max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-8 flex flex-col gap-3 sm:gap-6 pb-24">

        <header className="grid grid-cols-[minmax(0,1fr)_auto] xl:grid-cols-[1fr_auto_1fr] items-center gap-3 xl:gap-6">
          <div className="min-w-0">
            <h1 className="text-foreground text-2xl sm:text-3xl font-semibold tracking-tight">{isEs ? 'Movimiento' : 'Movement'}</h1>
            <p className="text-sm text-muted-foreground">{dateLabel}</p>
          </div>
          <div role="tablist" aria-label={isEs ? 'Secciones de entrenamiento' : 'Training sections'} className="flex gap-1 p-1.5 rounded-full bg-card col-span-2 row-start-2 xl:col-span-1 xl:col-start-2 xl:row-start-1 sm:justify-self-start xl:justify-self-center max-w-full overflow-x-auto scrollbar-hide">
            {TABS.map((tab) => {
              const active = view === tab.id || (view === 'log' && tab.id === 'today');
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`routines-tab-${tab.id}`}
                  aria-selected={active}
                  aria-controls={`routines-panel-${tab.id}`}
                  onClick={() => goTab(tab.id)}
                  className={`max-sm:flex-1 inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-11 px-2 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <span aria-hidden className="material-symbols-outlined !text-lg max-sm:!hidden">{tab.icon}</span>
                  {tab.label}
                  {tab.id === 'routines' && isGuest && <span aria-hidden className="material-symbols-outlined !text-sm">lock</span>}
                </button>
              );
            })}
          </div>
          <div className="col-start-2 row-start-1 justify-self-end xl:col-start-3 flex items-center gap-2">
            {!isGuest && (
              <button type="button" onClick={() => setPrefsOpen(true)} aria-label={isEs ? 'Preferencias de movimiento' : 'Movement preferences'} title={isEs ? 'Preferencias de movimiento' : 'Movement preferences'} className={`${roundBtn} !bg-card`}><Glyph name="tune" /></button>
            )}
            <button type="button" onClick={() => openLog()} aria-label={isEs ? 'Registrar entrenamiento' : 'Log workout'} className={`${primaryBtn} max-sm:!px-4`}>
              <Glyph name="add" className="!text-lg" />{isEs ? 'Registrar' : 'Log'}
            </button>
          </div>
        </header>

        {isGuest && <GuestPreviewBanner message={t.guestRoutinesPreview} />}

        {error && (
          <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-destructive/10 text-foreground rounded-3xl text-sm">
            <p className="flex items-start gap-2">
              <span aria-hidden className="material-symbols-outlined !text-lg text-destructive shrink-0">error</span>
              <span>{error}</span>
            </p>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="px-4 min-h-10 rounded-full text-sm font-semibold border border-border bg-card hover:border-primary/50 cursor-pointer shrink-0">
              {isEs ? 'Reintentar' : 'Retry'}
            </button>
          </div>
        )}

        {toast && (
          <div role="status" className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[56] w-max max-w-[calc(100vw-2rem)] px-5 py-3 rounded-3xl bg-foreground text-background text-sm font-semibold flex items-center gap-2">
            <span aria-hidden className="material-symbols-outlined !text-lg text-leaf">check_circle</span>
            {toast}
          </div>
        )}

        {/* Hoy */}
        <div role="tabpanel" id="routines-panel-today" aria-labelledby="routines-tab-today" className={view === 'today' ? 'flex flex-col gap-4 sm:gap-6 min-w-0 tab-panel-in' : 'hidden'}>
          {paused ? (
            <section className={`${card} flex items-center gap-5`}>
              <TintIcon icon="pregnant_woman" tint="rosa" className="size-16" />
              <div className="min-w-0">
                <h2 className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Modo embarazo' : 'Pregnancy mode'}</h2>
                <p className="text-sm text-muted-foreground max-w-prose mt-1">
                  {isEs ? 'Consulta con tu médica qué tipo de ejercicio te conviene. Las recomendaciones por fase del ciclo están en pausa.' : 'Consult your doctor on what exercise is right for you. Phase recommendations are paused.'}
                </p>
              </div>
            </section>
          ) : (
            <TodaySession
              isEs={isEs}
              loading={loading}
              eyebrow={todayContextEyebrow}
              title={eff.label[isEs ? 'es' : 'en']}
              description={eff.examples[isEs ? 'es' : 'en']}
              note={isGuest ? (isEs ? 'Ejemplo: con tu cuenta se adapta a tu ciclo.' : 'Example: with an account it adapts to your cycle.') : undefined}
              effort={effortId}
              onEffort={setEffortPick}
              exercises={sessionExercises}
              minutes={sessionEstimatedMinutes}
              shortMode={shortMode}
              onToggleShort={() => setShortMode((v) => !v)}
              isDone={isExerciseDone}
              onMarkDone={(ex) => void toggleQuickExercise(ex)}
              onStart={startPhaseSession}
              onSwap={() => setAdaptOpen(true)}
              onInfo={setInfo}
            />
          )}

          {!isGuest && (
            <>
              <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-4">
                <WeekCard
                  isEs={isEs}
                  week={week}
                  dates={weekDates}
                  today={today}
                  historyByDate={historyByDate}
                  routines={userRoutines}
                  restDays={movementPrefs.restDays}
                  onStart={startRoutine}
                  onLog={(date) => openLog(date)}
                  onOpenPlan={() => { setView('routines'); toTop(); }}
                />
                <QuickLogCard
                  isEs={isEs}
                  activity={freeActivity}
                  minutes={freeMinutes}
                  saving={workoutLogs.saving}
                  onActivity={setFreeActivity}
                  onMinutes={setFreeMinutes}
                  onSave={() => void submitFree()}
                  onDetail={() => openLog(today, undefined, freeActivity)}
                />
              </div>

              <section aria-labelledby="today-routines" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3 px-1">
                  <h2 id="today-routines" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Mis rutinas' : 'My routines'}</h2>
                  <button type="button" onClick={() => { setView('routines'); toTop(); }} className={linkBtn}>{isEs ? 'Ver todas' : 'See all'}</button>
                </div>
                <RoutineCards
                  isEs={isEs}
                  routines={[...userRoutines].sort((a, b) => Number(plannedToday(b)) - Number(plannedToday(a))).slice(0, 2)}
                  loading={routinesLoading}
                  onStart={startRoutine}
                  onEdit={openBuilder}
                  onCreate={() => openBuilder(null)}
                />
              </section>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
                <section aria-labelledby="journal-title" className={card}>
                  <div className="flex items-center justify-between gap-3">
                    <h2 id="journal-title" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Diario' : 'Journal'}</h2>
                    <button type="button" onClick={() => { setView('log'); toTop(); }} className={linkBtn}><Glyph name="calendar_month" className="!text-lg" />{isEs ? 'Ver calendario' : 'See calendar'}</button>
                  </div>
                  {recentHistory.length === 0 ? (
                    <p className="text-sm text-muted-foreground mt-3">{isEs ? 'Aún no hay entrenamientos registrados.' : 'No workouts logged yet.'}</p>
                  ) : (
                    <ul className="mt-3 flex flex-col gap-3.5">
                      {recentHistory.map(({ date, item }) => {
                        const look = historyStyle(item);
                        return (
                          <li key={item.id} className="flex items-center gap-3.5">
                            <TintIcon icon={look.icon} tint={look.tint} />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[15px] font-semibold text-foreground truncate">{item.title}</span>
                              <span className="block text-sm text-muted-foreground first-letter:uppercase">{date === today ? (isEs ? 'Hoy' : 'Today') : new Date(`${date}T12:00`).toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
                            </span>
                            <span className="text-[15px] font-semibold tabular-nums shrink-0">{item.minutes > 0 && `${item.minutes} min`}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
                <ActivityExperienceCard logs={workoutLogs.logs} isEs={isEs} />
              </div>
            </>
          )}
        </div>

        {/* Explorar */}
        <div role="tabpanel" id="routines-panel-explore" aria-labelledby="routines-tab-explore" className={view === 'explore' ? 'flex flex-col gap-4 sm:gap-6 tab-panel-in' : 'hidden'}>
          <div role="group" aria-label={isEs ? 'Qué explorar' : 'What to explore'} className="self-start max-sm:self-stretch flex gap-1 p-1.5 rounded-full bg-card">
            {([['programs', isEs ? 'Programas' : 'Programs', 'event_repeat'], ['videos', 'Videos', 'smart_display'], ['exercises', isEs ? 'Ejercicios' : 'Exercises', 'fitness_center']] as const).map(([id, label, icon]) => (
              <button
                key={id}
                type="button"
                aria-pressed={section === id}
                onClick={() => setSection(id)}
                className={`max-sm:flex-1 inline-flex items-center justify-center gap-2 min-h-11 px-3 sm:px-5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${section === id ? 'bg-rosa-soft text-vino' : 'text-muted-foreground hover:text-foreground'}`}
              >
                <Glyph name={icon} className="!text-lg max-sm:!hidden" />{label}
              </button>
            ))}
          </div>

          {section === 'programs' && (
            <ProgramsExplorer
              onAddToRoutine={openAddToRoutine}
              phaseKey={phaseReliable ? phaseKey : undefined}
              energyLevel={energyToday}
              onNotify={showToast}
              getLastSets={isGuest ? undefined : getLastSets}
              onLogWorkout={isGuest ? undefined : (entry) => workoutLogs.addLogWithId({ ...entry, feeling: 3, phase: phaseReliable ? phaseKey : null })}
              onFinishSession={isGuest ? undefined : ({ sessionId, refId, label, durationMinutes, exercisesLogged }) => {
                void workoutLogs.addLog({
                  exercise: label.slice(0, 80),
                  sets: null,
                  weightKg: null,
                  durationMinutes,
                  feeling: 3,
                  notes: `Sesión completada: ${exercisesLogged} ejercicios guardados`,
                  phase: phaseReliable ? phaseKey : null,
                  source: 'session',
                  sessionId,
                  refId: refId || null,
                  refName: label.slice(0, 120),
                });
              }}
            />
          )}

          {section === 'videos' && (
            <VideosExplorer
              isEs={isEs}
              loading={loading}
              videos={workoutVideos}
              phaseNames={phaseNames}
              phase={explorePhase}
              onPhase={setExplorePhase}
              ownPhase={!isGuest && phaseReliable ? phaseKey : null}
              onPlay={setActiveVideo}
            />
          )}

          {section === 'exercises' && (
            <ExercisesExplorer
              isEs={isEs}
              loading={loading}
              phaseNames={phaseNames}
              phase={explorePhase}
              onPhase={setExplorePhase}
              ownLabel={phaseReliable ? (isEs ? 'Mi fase' : 'My phase') : !isGuest ? (energyToday != null ? (isEs ? 'Según mi energía' : 'By my energy') : (isEs ? 'Sugeridos hoy' : 'Suggested today')) : (isEs ? 'Todas' : 'All')}
              notice={!isGuest && !phaseReliable
                ? (energyToday != null
                  ? (isEs ? 'Sin fase estimada del ciclo: adaptamos estas sugerencias según tu energía de hoy. También puedes explorar cualquier fase.' : 'No estimated cycle phase: we adapted these suggestions to today’s energy. You can also explore any phase.')
                  : (isEs ? 'Sin fase estimada del ciclo: elige según cómo te sientes hoy o explora cualquier fase.' : 'No estimated cycle phase: choose by how you feel today or explore any phase.'))
                : undefined}
              suggested={recommendedExercises}
              suggestedTitle={suggestedLabel}
              why={suggestedWhy}
              inRoutineIds={inRoutineIds}
              onInfo={setInfo}
              onAssign={assignExercise}
              onAssignAll={() => openAddToRoutine({ label: suggestedLabel, suggestedName, exercises: recommendedExercises.map(withName) })}
            />
          )}
        </div>

        {/* Mis rutinas (members only) */}
        {!isGuest && (
          <div role="tabpanel" id="routines-panel-routines" aria-labelledby="routines-tab-routines" className={view === 'routines' ? 'flex flex-col gap-4 sm:gap-6 tab-panel-in' : 'hidden'}>
            <div className={builderOpen ? 'hidden' : 'flex flex-col gap-4 sm:gap-6'}>
              <WeeklyPlan isEs={isEs} routines={userRoutines} todayWeekday={todayWeekday} onAssign={(d, id) => void assignDay(d, id)} />
              <section aria-labelledby="all-routines" className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3 px-1">
                  <h2 id="all-routines" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Tus rutinas' : 'Your routines'}</h2>
                  <span className="text-sm text-muted-foreground tabular-nums">{userRoutines.length} {userRoutines.length === 1 ? (isEs ? 'rutina' : 'routine') : (isEs ? 'rutinas' : 'routines')}</span>
                </div>
                <RoutineCards
                  isEs={isEs}
                  routines={[...userRoutines].sort((a, b) => (routineDays(a)[0] ?? 7) - (routineDays(b)[0] ?? 7))}
                  loading={routinesLoading}
                  onStart={startRoutine}
                  onEdit={openBuilder}
                  onCreate={() => openBuilder(null)}
                />
              </section>
              <button type="button" onClick={() => setCalculadoraOpen(true)} className="group rounded-card bg-lila-soft p-5 sm:p-6 grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-4 text-left cursor-pointer">
                <span>
                  <span className="block text-xl font-semibold tracking-tight text-foreground">{isEs ? '¿Cuánto peso te toca?' : 'How much weight is right for you?'}</span>
                  <span className="block text-sm text-muted-foreground mt-1 max-w-prose">{isEs ? 'Escribe tu última serie y calcula tu repetición máxima con la carga para cada objetivo.' : 'Enter your last set to get your one-rep max and the load for each goal.'}</span>
                  <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-lila-ink group-hover:underline underline-offset-4"><Glyph name="calculate" className="!text-lg" />{isEs ? 'Abrir la calculadora 1RM' : 'Open the 1RM calculator'}</span>
                </span>
                <LoadDrawing equipment="barbell" kg={60} className="w-full max-h-28" />
              </button>
            </div>

            <div className={builderOpen ? 'flex flex-col gap-3' : 'hidden'}>
              <button type="button" onClick={closeBuilder} className={`${linkBtn} self-start`}><Glyph name="arrow_back" className="!text-lg" />{isEs ? 'Volver a mis rutinas' : 'Back to my routines'}</button>
              <RoutineBuilder
                phaseKey={phaseReliable ? phaseKey : ''}
                effort={effortId}
                hasEnergy={energyToday != null}
                editing={editingRoutine}
                onCancelEdit={closeBuilder}
                onSaved={(message) => { void fetchUserRoutines(); closeBuilder(); showToast(message); }}
                onOpenCalculator={() => setCalculadoraOpen(true)}
              />
            </div>
            {calculadoraOpen && (
              <Dialog labelledBy="rm-calc-heading" onClose={() => setCalculadoraOpen(false)} size="full">
                <div className="overflow-y-auto overscroll-contain">
                  <OneRepMaxCalculator currentPhaseKey={phaseReliable ? phaseKey : ''} onClose={() => setCalculadoraOpen(false)} />
                </div>
              </Dialog>
            )}
          </div>
        )}

        {!isGuest && view === 'log' && (
          <div role="region" aria-label={isEs ? 'Entrenamientos' : 'Workouts'} className="flex flex-col gap-4 tab-panel-in">
            <button type="button" onClick={() => setView('today')} className={`${linkBtn} self-start`}>
              <span aria-hidden className="material-symbols-outlined !text-lg">arrow_back</span>
              {isEs ? 'Volver a Hoy' : 'Back to Today'}
            </button>
            <TrainingLogView
              logs={workoutLogs.logs}
              today={today}
              loading={workoutLogs.loading}
              onAdd={(date) => openLog(date)}
              onEdit={editItem}
              onDelete={workoutLogs.removeLogs}
            />
          </div>
        )}

        {/* Required wherever the exercise animations appear. */}
        <p className="text-xs text-muted-foreground px-1">
          {isEs ? 'Animaciones de ejercicios:' : 'Exercise animations:'}{' '}
          <a href="https://gymvisual.com/" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">{EXERCISE_ATTRIBUTION.split(' — ')[0]}</a>
        </p>

        {info && (
          <ExerciseInfoDialog
            exercise={info}
            isEs={isEs}
            note={recommendedExercises.some((ex) => ex.id === info.id) ? suggestedWhy : undefined}
            onAssign={() => assignExercise(info)}
            onClose={() => setInfo(null)}
          />
        )}
        {prefsOpen && <MovementPrefsDialog isEs={isEs} prefs={movementPrefs} onChange={updateMovementPrefs} onClose={() => setPrefsOpen(false)} />}

        {editSession && (
          <EditSessionModal
            title={editSession.title}
            session={workoutLogs.logs.find((l) => l.id === editSession.session?.id) ?? null}
            exercises={workoutLogs.logs.filter((l) => editSession.exercises.some((e) => e.id === l.id))}
            saving={workoutLogs.saving}
            onSave={async (inputs) => {
              const ids = await workoutLogs.addLogs(inputs);
              if (!ids) return false;
              await workoutLogs.removeLogs(editSession.ids);
              setEditSession(null);
              showToast(isEs ? 'Entrenamiento actualizado.' : 'Workout updated.');
              return true;
            }}
            onClose={() => setEditSession(null)}
          />
        )}

        {play && (
          <RoutinePlayer
            play={play}
            phaseKey={phaseReliable ? phaseKey : null}
            isGuest={isGuest}
            lightMode={play.source === 'free' && effortId === 'gentle'}
            getLastSets={getLastSets}
            initialEnergyBefore={energyToday}
            addLog={workoutLogs.addLogWithId}
            onClose={() => setPlay(null)}
            onSaved={(msg) => (isGuest ? promptSignup() : showToast(msg))}
          />
        )}

        {adaptOpen && (
          <AdaptWorkoutModal
            isEs={isEs}
            workout={{
              id: 'suggested-today',
              date: today,
              kind: 'gym',
              videoId: null,
              title: eff.label[isEs ? 'es' : 'en'],
              durationMinutes: sessionEstimatedMinutes,
              done: false,
            }}
            onApply={async (next) => {
              if (next.kind === 'rest') {
                setEffortPick('gentle');
                setShortMode(true);
                showToast(isEs ? 'Hoy queda como descanso suave.' : 'Today set as gentle rest.');
              } else if (next.durationMinutes && next.durationMinutes < sessionEstimatedMinutes) {
                setShortMode(true);
                showToast(isEs ? `Sesión ajustada a ~${next.durationMinutes} min.` : `Session adjusted to ~${next.durationMinutes} min.`);
              } else {
                setEffortPick('gentle');
                showToast(isEs ? `Cambiada a: ${next.title}` : `Swapped to: ${next.title}`);
              }
            }}
            onMove={async (targetDate) => {
              setShortMode(true);
              showToast(isEs ? `Sugerencia movida al ${targetDate}.` : `Suggestion moved to ${targetDate}.`);
            }}
            onClose={() => setAdaptOpen(false)}
          />
        )}

        <VideoModal
          video={activeVideo}
          onClose={() => setActiveVideo(null)}
          onCompleteWorkout={isGuest ? undefined : handleCompleteWorkout}
          isLogged={activeVideoLogged}
        />
        <LogWorkoutModal
          open={logOpen}
          logs={workoutLogs.logs}
          week={week}
          today={today}
          phaseKey={phaseReliable ? phaseKey : ''}
          saving={workoutLogs.saving}
          initialDate={logDate}
          initialActivity={logInitialActivity}
          editing={logEditing}
          onSave={async (input) => {
            const ok = await workoutLogs.addLog(input);
            // Editing replaces the old entry, only after the new one is saved.
            if (ok && logEditing) await workoutLogs.removeLogs(logEditing.ids);
            if (ok) showToast(isEs ? 'Entrenamiento guardado.' : 'Workout saved.');
            return ok;
          }}
          onClose={() => setLogOpen(false)}
        />
        <AddToRoutineDialog
          request={addRequest}
          routines={userRoutines}
          phaseKey={phaseReliable ? phaseKey : ''}
          onClose={closeAddToRoutine}
          onSaved={onRoutineSaved}
        />

      </div>
    </div>
  );
};

export default Routines;
