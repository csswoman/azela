'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fetchWorkoutVideos, getExercisesByIds, loadExercisesDataset } from '@/services/exercisesService';
import { Exercise, WorkoutVideo, Routine, VideoCategory, VideoIntensity } from '@/types/exercises';
import phaseData from '@/data/phaseExercises.json';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { effortPhaseFallback, suggestEffort, summarizeWeek, weekStartOf, type Effort } from '@/lib/exercise/weeklyActivity';
import LogWorkoutModal from './components/LogWorkoutModal';
import EditSessionModal from './components/EditSessionModal';
import TrainingLogView from './components/TrainingLogView';
import type { HistoryItem } from '@/lib/exercise/trainingStats';
import { RoutinePlayer, type RoutinePlay } from './components/RoutinePlayer';
import { daysPatch, routineDays } from '@/lib/exercise/routineDays';
import { addDays, dayTotals, groupHistory, lastSetsFor } from '@/lib/exercise/trainingStats';
import { PHASE_WHY, COPY, pick, resolvePhaseTabWhy } from './phaseTabCopy';
import RoutineBuilder from './components/RoutineBuilder';
import { ProgramsExplorer } from './components/ProgramsExplorer';
import { ExerciseCard, VideoCard, VideoModal } from './components/RoutinesComponents';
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
  EQUIPMENT_OPTIONS,
  isExerciseExcluded,
  readMovementPrefs,
  saveMovementPrefs,
  type MovementPrefs,
  type TrainingLocation,
} from '@/lib/exercise/movementPrefs';
import { AdaptWorkoutModal } from '@/features/planner/AdaptWorkoutModal';
import { shortenDuration } from '@/lib/exercise/adaptiveMovement';

const VIDEOS_PAGE = 9;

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
const EFFORT_ORDER: { id: Effort; es: string; en: string }[] = [
  { id: 'gentle', es: 'Suave', en: 'Gentle' },
  { id: 'moderate', es: 'Moderada', en: 'Moderate' },
  { id: 'strong', es: 'Intensa', en: 'Intense' },
];

const FREE_ACTIVITIES: { id: 'walk' | 'bike' | 'yoga' | 'strength'; es: string; en: string }[] = [
  { id: 'walk', es: 'Caminata', en: 'Walk' },
  { id: 'bike', es: 'Bici', en: 'Bike' },
  { id: 'yoga', es: 'Yoga', en: 'Yoga' },
  { id: 'strength', es: 'Fuerza', en: 'Strength' },
];

const getCategories = (isEs: boolean): { id: VideoCategory | 'all'; label: string }[] => [
  { id: 'all', label: isEs ? 'Todos' : 'All' },
  { id: 'yoga', label: 'Yoga' },
  { id: 'pilates', label: 'Pilates' },
  { id: 'gym', label: isEs ? 'Fuerza' : 'Strength' },
  { id: 'dance', label: isEs ? 'Danza' : 'Dance' },
];

const getIntensities = (isEs: boolean): { id: VideoIntensity | 'all'; label: string }[] => [
  { id: 'all', label: isEs ? 'Todas' : 'Any' },
  { id: 'low', label: isEs ? 'Suave' : 'Gentle' },
  { id: 'medium', label: isEs ? 'Moderada' : 'Moderate' },
  { id: 'high', label: isEs ? 'Intensa' : 'Intense' },
];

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

const ROUTINE_ICONS = ['wb_sunny', 'directions_run', 'self_improvement'];
const card = 'bg-card rounded-card p-5 sm:p-6';
const primaryBtn = 'inline-flex items-center justify-center gap-2 min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-60';
const chip = (active: boolean) => `min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${active ? 'bg-rosa-soft text-vino border-primary/40' : 'bg-secondary text-foreground border-transparent hover:border-border'}`;
const seg = (active: boolean) => `min-h-10 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`;

/** Keeps external exercise GIFs framed cleanly with a loading skeleton and fallback. */
const ExerciseThumb: React.FC<{ gifUrl?: string; videoUrl?: string; alt: string }> = ({ gifUrl, videoUrl, alt }) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (gifUrl && !failed) {
    return (
      <div className="size-full overflow-hidden rounded-[inherit] bg-white dark:brightness-90 relative flex items-center justify-center">
        {!loaded && (
          <div aria-hidden className="absolute inset-0 bg-secondary animate-pulse flex items-center justify-center">
            <span className="material-symbols-outlined text-muted-foreground !text-2xl">fitness_center</span>
          </div>
        )}
        <img
          src={gifUrl}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`size-full object-contain transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>
    );
  }
  if (videoUrl) {
    return <video src={`${videoUrl}#t=0.1`} muted playsInline preload="metadata" aria-hidden className="size-full object-cover" />;
  }
  return (
    <div aria-hidden className="size-full bg-secondary flex items-center justify-center">
      <span className="material-symbols-outlined text-muted-foreground !text-2xl">fitness_center</span>
    </div>
  );
};

const Ring: React.FC<{ value: number; goal: number; className?: string }> = ({ value, goal, className = 'stroke-primary' }) => (
  <svg aria-hidden viewBox="0 0 36 36" className="size-14 -rotate-90 shrink-0">
    <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="stroke-border" />
    <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${Math.min(100, (value / goal) * 100)} 100`} className={className} />
  </svg>
);

const Routines: React.FC = () => {
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const { isGuest, promptSignup } = useGuest();
  const { t, language } = useLanguage();
  const isEs = language === 'es';
  const TABS = useMemo(() => getTabs(isEs), [isEs]);
  const CATEGORIES = useMemo(() => getCategories(isEs), [isEs]);
  const INTENSITIES = useMemo(() => getIntensities(isEs), [isEs]);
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
  const [videoCategory, setVideoCategory] = useState<VideoCategory | 'all'>('all');
  const [videoIntensity, setVideoIntensity] = useState<VideoIntensity | 'all'>('all');
  const [videosShown, setVideosShown] = useState(VIDEOS_PAGE);
  const [showAllPhaseEx, setShowAllPhaseEx] = useState(false);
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
  const [intensityMenuOpen, setIntensityMenuOpen] = useState(false);
  const intensityMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!calculadoraOpen && !intensityMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCalculadoraOpen(false);
        setIntensityMenuOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (intensityMenuOpen && intensityMenuRef.current && !intensityMenuRef.current.contains(e.target as Node)) {
        setIntensityMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [calculadoraOpen, intensityMenuOpen]);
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
  const [excludeDraft, setExcludeDraft] = useState('');
  const editItem = (item: HistoryItem, date: string) => (item.source === 'quick' ? openLog(date, item) : setEditSession(item));
  const openLog = (date: string | null = null, item?: HistoryItem, activity?: 'strength' | 'walk' | 'cardio' | 'yoga' | 'dance' | 'bike' | 'swim' | 'other') => {
    if (isGuest) return promptSignup();
    setLogDate(date);
    setLogInitialActivity(activity ?? null);
    setLogEditing(item && date ? { ids: item.ids, date, title: item.title, minutes: item.minutes, feeling: item.feeling, notes: item.exercises[0]?.notes ?? item.session?.notes ?? null } : null);
    setLogOpen(true);
  };
  const [effortPick, setEffortPick] = useState<Effort | null>(null);
  const [freeActivity, setFreeActivity] = useState<'walk' | 'bike' | 'yoga' | 'strength'>('walk');
  const [freeMinutes, setFreeMinutes] = useState(30);

  // The phase comes from the cycle and is never picked by hand. Guests have no cycle, so they see
  // the follicular phase as an example.
  const phaseKey = !isGuest && cycleInfo ? PHASE_KEY_MAP[cycleInfo.phase] || 'follicular' : 'follicular';
  const phaseNames = isEs ? PHASE_NAMES_ES : PHASE_NAMES_EN;
  const today = toISODate(new Date());
  const trainingDays = useMemo(() => dayTotals(workoutLogs.logs), [workoutLogs.logs]);
  const week = useMemo(() => summarizeWeek(workoutLogs.logs), [workoutLogs.logs]);
  const recentHistory = useMemo(() => groupHistory(workoutLogs.logs).flatMap((d) => d.items.map((item) => ({ date: d.date, item }))).slice(0, 3), [workoutLogs.logs]);
  const paused = !!cycleInfo?.paused;
  const periodLate = (cycleInfo?.daysLate ?? 0) > 0;
  const suggestion = suggestEffort(phaseReliable ? phaseKey : '', energyToday, periodLate);
  const effortId = effortPick ?? suggestion.effort;
  const eff = EFFORT_COPY[effortId];
  const usesPhaseContext = isGuest || phaseReliable;
  const viewKey = explorePhase ?? (usesPhaseContext ? phaseKey : effortPhaseFallback(effortId));
  const todayContextEyebrow = usesPhaseContext
    ? `${isEs ? 'Para tu fase' : 'For your phase'} · ${phaseNames[phaseKey]}`
    : energyToday != null
      ? (isEs ? 'Según tu energía de hoy' : 'Based on today’s energy')
      : (isEs ? 'Según cómo te sientes hoy' : 'Based on how you feel today');
  // Saved routines carry a weekday (0 = Monday).
  const inRoutineIds = useMemo(() => new Set(userRoutines.flatMap((r) => r.exercises.map((e) => e.id))), [userRoutines]);
  const todayFormatted = new Date().toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = todayFormatted.charAt(0).toUpperCase() + todayFormatted.slice(1);
  const routineMinutes = (r: Routine) => r.exercises.length * 5;
  const weekdayNames = isEs ? ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] : ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const weekdayLetters = isEs ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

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

  const filteredVideos = workoutVideos
    .filter((v) => videoCategory === 'all' || v.category === videoCategory)
    .filter((v) => videoIntensity === 'all' || v.intensity === videoIntensity)
    .filter((v) => explorePhase === null || v.phases.includes(explorePhase as any))
    .sort((a, b) => phaseReliable ? Number(b.phases.includes(phaseKey as any)) - Number(a.phases.includes(phaseKey as any)) : 0);
  // Without a category filter, alternate categories so the first page is not one channel's strength series.
  const visibleVideos = videoCategory === 'all'
    ? (() => {
      const groups = new Map<string, WorkoutVideo[]>();
      filteredVideos.forEach((v) => groups.set(v.category, [...(groups.get(v.category) ?? []), v]));
      const lists = [...groups.values()];
      const mixed: WorkoutVideo[] = [];
      for (let i = 0; mixed.length < filteredVideos.length; i++) lists.forEach((l) => { if (l[i]) mixed.push(l[i]); });
      return mixed;
    })()
    : filteredVideos;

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
  const carouselRef = useRef<HTMLOListElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });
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

  useEffect(() => {
    const el = carouselRef.current;
    if (!el || loading) {
      setCanScroll({ left: false, right: false });
      return;
    }
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setCanScroll({ left: el.scrollLeft > 2, right: max - el.scrollLeft > 2 });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', update);
      ro?.disconnect();
    };
  }, [loading, sessionExercises.length, view]);

  const activityLabel = (id: string) => FREE_ACTIVITIES.find((a) => a.id === id)![isEs ? 'es' : 'en'];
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

  const goTab = (id: RoutineTab) => (id === 'routines' && isGuest ? promptSignup() : setView(id));
  const weekStart = weekStartOf(new Date());
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekRange = `${+weekDates[0].slice(8)}–${+weekDates[6].slice(8)} ${new Date(weekDates[6] + 'T12:00').toLocaleDateString(isEs ? 'es' : 'en', { month: 'short' }).replace('.', '')}`;
  const todayWeekday = (new Date().getDay() + 6) % 7;

  return (
    <div className="flex-1 min-w-0 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full min-w-0 max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-8 flex flex-col gap-3 sm:gap-6 pb-40">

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
                  className={`max-sm:flex-1 inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-10 px-2 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <span aria-hidden className="material-symbols-outlined !text-lg max-sm:!hidden">{tab.icon}</span>
                  {tab.label}
                  {tab.id === 'routines' && isGuest && <span aria-hidden className="material-symbols-outlined !text-sm">lock</span>}
                </button>
              );
            })}
          </div>
          <div className="col-start-2 row-start-1 justify-self-end xl:col-start-3">
            <button type="button" onClick={() => openLog()} aria-label={isEs ? 'Registrar entrenamiento' : 'Log workout'} className={`${primaryBtn} whitespace-nowrap max-sm:px-4`}>
              <span aria-hidden className="material-symbols-outlined !text-lg">add</span>
              <span className="sm:hidden">{isEs ? 'Registrar' : 'Log'}</span>
              <span className="max-sm:hidden">{isEs ? 'Registrar entrenamiento' : 'Log workout'}</span>
            </button>
          </div>
        </header>

        {isGuest && <GuestPreviewBanner message={t.guestRoutinesPreview} />}

        {error && (
          <div role="alert" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-destructive/10 text-foreground rounded-2xl border border-destructive/20 text-sm">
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
          <div role="status" className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[56] max-w-[calc(100vw-2rem)] px-4 py-3 rounded-full bg-foreground text-background text-sm font-semibold flex items-center gap-2">
            <span aria-hidden className="material-symbols-outlined !text-lg text-leaf">check_circle</span>
            {toast}
          </div>
        )}

        {/* Hoy */}
        <div role="tabpanel" id="routines-panel-today" aria-labelledby="routines-tab-today" className={view === 'today' ? 'flex flex-col gap-4 sm:gap-6 min-w-0 tab-panel-in' : 'hidden'}>
          <section className={`${card} max-sm:p-4 min-w-0`}>
            {paused ? (
              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold text-foreground">{isEs ? 'Modo embarazo' : 'Pregnancy mode'}</h2>
                <p className="text-sm text-muted-foreground max-w-prose">
                  {isEs ? 'Consulta con tu médica qué tipo de ejercicio te conviene. Las recomendaciones por fase del ciclo están en pausa.' : 'Consult your doctor on what exercise is right for you. Phase recommendations are paused.'}
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold tracking-wider uppercase text-verde-ink">
                      {todayContextEyebrow}
                    </p>
                    <h2 className="text-2xl font-semibold tracking-tight text-foreground mt-1">{eff.label[isEs ? 'es' : 'en']}</h2>
                    <p className="text-sm text-muted-foreground mt-1 max-w-xl">{eff.examples[isEs ? 'es' : 'en']}</p>
                    {isGuest && <p className="text-sm text-muted-foreground mt-1">{isEs ? 'Ejemplo: con tu cuenta se adapta a tu ciclo.' : 'Example: with an account it adapts to your cycle.'}</p>}
                  </div>
                  <div role="group" aria-label={isEs ? 'Intensidad de la sesión' : 'Session intensity'} className="flex gap-0.5 p-1 rounded-full bg-segmented shrink-0 self-start">
                    {EFFORT_ORDER.map((e) => (
                      <button key={e.id} type="button" aria-pressed={effortId === e.id} onClick={() => setEffortPick(e.id)} className={seg(effortId === e.id)}>
                        {isEs ? e.es : e.en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative mt-3 sm:mt-5">
                {(['chevron_left', 'chevron_right'] as const).map((n, d) => {
                  const show = d ? canScroll.right : canScroll.left;
                  if (!show) return null;
                  return (
                    <button key={n} type="button" aria-label={d ? (isEs ? 'Siguiente' : 'Next') : (isEs ? 'Anterior' : 'Previous')} onClick={() => carouselRef.current?.scrollBy({ left: (d ? 1 : -1) * carouselRef.current.clientWidth * 0.8, behavior: 'smooth' })} className={`hidden lg:flex absolute top-[30%] -translate-y-1/2 ${d ? 'right-1' : 'left-1'} z-10 size-10 rounded-full bg-card border border-border items-center justify-center text-foreground cursor-pointer hover:bg-secondary transition-colors`}>
                      <span aria-hidden className="material-symbols-outlined !text-lg">{n}</span>
                    </button>
                  );
                })}
                <ol ref={carouselRef} className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {loading ? [...Array(eff.count)].map((_, i) => <li key={i} className="shrink-0 w-[58%] sm:w-[40%] lg:w-[calc(25%-12px)] aspect-[16/10] sm:aspect-[4/3] rounded-[20px] bg-secondary animate-pulse" />) : sessionExercises.map((ex, i) => {
                    const name = exerciseDisplayName(ex, language);
                    const setsLabel = effortId === 'gentle' ? (isEs ? '2 × 10 · suave' : '2 × 10 · gentle') : effortId === 'strong' ? '4 × 10' : '3 × 12';
                    const isDone = !!quickDoneIds[ex.id] || workoutLogs.logs.some((l) => l.date === today && l.exercise === name.slice(0, 80));
                    return (
                      <li key={ex.id} className="min-w-0 shrink-0 snap-start w-[58%] sm:w-[40%] lg:w-[calc(25%-12px)]">
                        <div className="relative aspect-[16/10] sm:aspect-[4/3] rounded-[20px] overflow-hidden border border-border bg-secondary">
                          <ExerciseThumb gifUrl={ex.gifUrl} videoUrl={ex.videoUrl} alt={name} />
                          <span aria-hidden className="absolute top-2 left-2 size-7 rounded-full bg-card border border-border text-foreground text-xs font-bold flex items-center justify-center">{i + 1}</span>
                          <button
                            type="button"
                            onClick={() => void toggleQuickExercise(ex)}
                            aria-pressed={isDone}
                            aria-label={isDone ? (isEs ? `${name} completado` : `${name} completed`) : (isEs ? `Marcar ${name} como hecho` : `Mark ${name} done`)}
                            title={isDone ? (isEs ? 'Completado hoy' : 'Completed today') : (isEs ? 'Marcar como hecho' : 'Mark as done')}
                            className={`absolute top-2 right-2 size-10 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${isDone ? 'bg-verde border-verde text-white dark:text-[#2A1A22]' : 'bg-card/90 border-border text-foreground hover:border-primary/50'}`}
                          >
                            <span aria-hidden className="material-symbols-outlined !text-lg">check</span>
                          </button>
                        </div>
                        <p className="mt-2 text-sm font-semibold leading-snug text-foreground line-clamp-2">{name}</p>
                        <p className="text-xs font-semibold text-vino tabular-nums">{setsLabel}</p>
                      </li>
                    );
                  })}
                </ol>
                </div>

                <div className="mt-3 sm:mt-5 flex flex-wrap items-center justify-between gap-2.5">
                  {loading ? (
                    <span className="h-4 w-32 rounded-full bg-secondary animate-pulse" aria-hidden />
                  ) : (
                    <p className="text-xs text-muted-foreground tabular-nums">
                      ~{sessionEstimatedMinutes} min · {sessionExercises.length} {pick(COPY.exercises, language)}
                      {shortMode ? (isEs ? ' · versión corta' : ' · short version') : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setShortMode((v) => !v)}
                      aria-pressed={shortMode}
                      className={`min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${shortMode ? 'bg-rosa-soft text-vino border-primary/40' : 'bg-secondary text-foreground border-transparent hover:border-border'}`}
                    >
                      {shortMode ? (isEs ? 'Duración normal' : 'Full length') : (isEs ? 'Tengo menos tiempo' : 'Less time')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdaptOpen(true)}
                      className="min-h-10 px-4 rounded-full text-sm font-semibold bg-secondary text-foreground hover:bg-muted transition-colors cursor-pointer"
                    >
                      {isEs ? 'Cambiar' : 'Swap'}
                    </button>
                    <button type="button" onClick={startPhaseSession} disabled={sessionExercises.length === 0} className={`${primaryBtn} min-h-11 px-6`}>
                      <span aria-hidden className="material-symbols-outlined !text-lg">play_arrow</span>
                      {isEs ? 'Comenzar' : 'Start'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {!isGuest && (
            <>
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h2 className="text-lg font-semibold text-foreground">{isEs ? '¿Qué entrenas hoy?' : 'What are you training today?'}</h2>
                <p className="text-xs text-muted-foreground max-sm:hidden">{isEs ? 'Empieza una rutina tuya o registra lo que hiciste' : 'Start one of your routines or log what you did'}</p>
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-6">
                <section className={card}>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-base font-semibold text-foreground">{isEs ? 'Mis rutinas' : 'My routines'}</h3>
                    <button type="button" onClick={() => setView('routines')} className="text-sm font-semibold text-vino hover:underline cursor-pointer">{isEs ? 'Ver todas →' : 'See all →'}</button>
                  </div>
                  {routinesLoading ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="h-16 rounded-2xl bg-secondary animate-pulse" />
                    <div className="h-16 rounded-2xl bg-secondary animate-pulse" />
                  </div>
                ) : userRoutines.length === 0 ? (
                    <p className="text-sm text-muted-foreground mt-3">
                      {isEs ? 'Aún no tienes rutinas. ' : 'No routines yet. '}
                      <button type="button" onClick={() => setView('routines')} className="font-semibold text-vino hover:underline cursor-pointer">{isEs ? 'Crea la primera' : 'Create your first'}</button>
                    </p>
                  ) : (
                    <ul className="mt-3 flex flex-col gap-2">
                      {[...userRoutines].sort((a, b) => Number(routineDays(b).includes(todayWeekday)) - Number(routineDays(a).includes(todayWeekday))).slice(0, 3).map((r, i) => (
                        <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-secondary p-2.5 pr-3">
                          <span aria-hidden className="size-11 rounded-xl bg-rosa-soft text-rosa flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined">{ROUTINE_ICONS[i % ROUTINE_ICONS.length]}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground truncate">{r.name}</span>
                            <span className="block text-xs text-muted-foreground tabular-nums">{r.exercises.length} {isEs ? 'ejercicios' : 'exercises'} · {routineMinutes(r)} min</span>
                          </span>
                          <button type="button" aria-label={`${isEs ? 'Empezar' : 'Start'} ${r.name}`} onClick={() => startRoutine(r)} className="size-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center shrink-0 cursor-pointer hover:bg-primary-hover">
                            <span aria-hidden className="material-symbols-outlined !text-xl">play_arrow</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className={card}>
                  <h3 className="text-base font-semibold text-foreground">{isEs ? 'Entrenamiento libre' : 'Free workout'}</h3>
                  <div role="group" aria-label={isEs ? 'Tipo de actividad' : 'Activity type'} className="mt-3 flex flex-wrap gap-2">
                    {FREE_ACTIVITIES.map((a) => (
                      <button key={a.id} type="button" aria-pressed={freeActivity === a.id} onClick={() => setFreeActivity(a.id)} className={chip(freeActivity === a.id)}>{isEs ? a.es : a.en}</button>
                    ))}
                  </div>
                  <div className="mt-5 flex flex-wrap items-center gap-2.5">
                    <div className="flex items-center gap-1 rounded-full bg-secondary p-1 shrink-0">
                      <button type="button" aria-label={isEs ? 'Menos minutos' : 'Fewer minutes'} onClick={() => setFreeMinutes((m) => Math.max(5, m - 5))} className="size-10 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined !text-lg">remove</span></button>
                      <span className="w-16 text-center text-sm font-semibold tabular-nums">{freeMinutes} min</span>
                      <button type="button" aria-label={isEs ? 'Más minutos' : 'More minutes'} onClick={() => setFreeMinutes((m) => Math.min(300, m + 5))} className="size-10 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined !text-lg">add</span></button>
                    </div>
                    <button type="button" onClick={() => void submitFree()} disabled={workoutLogs.saving} className={`${primaryBtn} min-h-11 flex-1`}>
                      {workoutLogs.saving ? (isEs ? 'Guardando…' : 'Saving…') : `${isEs ? 'Registrar' : 'Log'} ${activityLabel(freeActivity).toLowerCase()}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => openLog(today, undefined, freeActivity)}
                      className="min-h-11 px-4 rounded-full bg-secondary text-foreground text-sm font-semibold hover:bg-muted transition-colors cursor-pointer"
                    >
                      {isEs ? 'Con detalle' : 'Details'}
                    </button>
                  </div>
                </section>

                <section className={card}>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-base font-semibold text-foreground">{isEs ? 'Tu semana' : 'Your week'}</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">{weekRange}</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div className="flex items-center gap-3 rounded-2xl bg-secondary p-3">
                      <Ring value={week.minutes} goal={150} className="stroke-rosa" />
                      <span className="leading-tight"><span className="block text-xs text-muted-foreground">{isEs ? 'Minutos activos' : 'Active minutes'}</span><span className="block text-xl font-semibold tabular-nums">{week.minutes}<span className="text-xs font-medium text-muted-foreground"> /150</span></span></span>
                    </div>
                    <div className="flex items-center gap-3 rounded-2xl bg-secondary p-3">
                      <Ring value={week.strengthDays} goal={2} className="stroke-foreground" />
                      <span className="leading-tight"><span className="block text-xs text-muted-foreground">{isEs ? 'Días de fuerza' : 'Strength days'}</span><span className="block text-xl font-semibold tabular-nums">{week.strengthDays}<span className="text-xs font-medium text-muted-foreground"> /2</span></span></span>
                    </div>
                  </div>
                  {week.knownDistanceKm != null && (
                    <p className="mt-2.5 text-xs text-muted-foreground tabular-nums">
                      {isEs ? 'Distancia registrada esta semana:' : 'Logged distance this week:'}{' '}
                      <strong className="text-foreground">{week.knownDistanceKm} km</strong>
                    </p>
                  )}
                  <ul className="mt-3 grid grid-cols-7 gap-1.5">
                    {weekDates.map((d, i) => {
                      const mins = trainingDays.get(d)?.minutes ?? 0;
                      const isToday = d === today;
                      return (
                        <li key={d} className={`rounded-2xl py-2 flex flex-col items-center gap-0.5 text-xs border ${mins > 0 ? 'bg-rosa-soft border-transparent' : 'bg-secondary border-transparent'} ${isToday ? '!border-foreground bg-card' : ''}`}>
                          <span className="font-semibold text-foreground">{weekdayLetters[i]}</span>
                          <span aria-hidden className={`material-symbols-outlined !text-lg ${mins > 0 ? 'text-rosa' : 'text-muted-foreground'}`}>{mins > 0 ? 'check_circle' : isToday ? 'event' : 'radio_button_unchecked'}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{mins > 0 ? `${mins} min` : '—'}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>

                <section className={card}>
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-base font-semibold text-foreground">{isEs ? 'Diario' : 'Journal'}</h3>
                    <button type="button" onClick={() => setView('log')} className="text-sm font-semibold text-vino hover:underline cursor-pointer">{isEs ? 'Ver todo →' : 'See all →'}</button>
                  </div>
                  {recentHistory.length === 0 ? (
                    <p className="text-sm text-muted-foreground mt-3">{isEs ? 'Aún no hay entrenamientos registrados.' : 'No workouts logged yet.'}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-border-separator">
                      {recentHistory.map(({ date, item }) => {
                        const d = new Date(date + 'T12:00');
                        return (
                          <li key={item.id} className="flex items-center gap-4 py-3">
                            <span className="w-8 text-center leading-tight shrink-0">
                              <span className="block text-xs text-muted-foreground">{d.toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'short' }).replace('.', '')}</span>
                              <span className="block text-lg font-semibold tabular-nums">{d.getDate()}</span>
                            </span>
                            <span className="min-w-0 flex-1 text-sm font-semibold text-foreground truncate">{item.title}</span>
                            <span className="text-sm font-semibold tabular-nums shrink-0">{item.minutes} min</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
              <ActivityExperienceCard logs={workoutLogs.logs} isEs={isEs} />
              <section className={card}>
                <button
                  type="button"
                  onClick={() => setPrefsOpen((v) => !v)}
                  aria-expanded={prefsOpen}
                  className="w-full flex items-center justify-between gap-3 text-left cursor-pointer min-h-10"
                >
                  <div>
                    <h3 className="text-base font-semibold text-foreground">{isEs ? 'Preferencias de movimiento' : 'Movement preferences'}</h3>
                    <p className="text-xs text-muted-foreground">
                      {movementPrefs.location === 'home' ? (isEs ? 'Casa' : 'Home') : movementPrefs.location === 'gym' ? (isEs ? 'Gimnasio' : 'Gym') : (isEs ? 'Casa y gimnasio' : 'Home & gym')}
                      {' · '}~{movementPrefs.preferredMinutes} min
                      {movementPrefs.restDays.length > 0 ? ` · ${movementPrefs.restDays.length} ${isEs ? 'días de descanso' : 'rest days'}` : ''}
                    </p>
                  </div>
                  <span aria-hidden className="material-symbols-outlined text-muted-foreground">{prefsOpen ? 'expand_less' : 'expand_more'}</span>
                </button>
                {prefsOpen && (
                  <div className="mt-4 pt-4 border-t border-border flex flex-col gap-4 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-24 text-xs font-semibold text-muted-foreground">{isEs ? 'Lugar' : 'Place'}</span>
                      {(['home', 'gym', 'both'] as TrainingLocation[]).map((loc) => (
                        <button key={loc} type="button" aria-pressed={movementPrefs.location === loc} onClick={() => updateMovementPrefs({ location: loc })} className={chip(movementPrefs.location === loc)}>
                          {loc === 'home' ? (isEs ? 'Casa' : 'Home') : loc === 'gym' ? (isEs ? 'Gimnasio' : 'Gym') : (isEs ? 'Ambos' : 'Both')}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-24 text-xs font-semibold text-muted-foreground">{isEs ? 'Equipo' : 'Equipment'}</span>
                      {EQUIPMENT_OPTIONS.map((eq) => {
                        const on = movementPrefs.equipment.includes(eq.id);
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() => updateMovementPrefs({
                              equipment: on ? movementPrefs.equipment.filter((x) => x !== eq.id) : [...movementPrefs.equipment, eq.id],
                            })}
                            className={chip(on)}
                          >
                            {isEs ? eq.es : eq.en}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-24 text-xs font-semibold text-muted-foreground">{isEs ? 'Duración' : 'Duration'}</span>
                      {[15, 20, 30, 45, 60].map((m) => (
                        <button key={m} type="button" aria-pressed={movementPrefs.preferredMinutes === m} onClick={() => updateMovementPrefs({ preferredMinutes: m })} className={chip(movementPrefs.preferredMinutes === m)}>
                          {m} min
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-24 text-xs font-semibold text-muted-foreground">{isEs ? 'Descanso' : 'Rest days'}</span>
                      {weekdayLetters.map((letter, idx) => {
                        const on = movementPrefs.restDays.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            aria-pressed={on}
                            aria-label={`${isEs ? 'Descanso' : 'Rest'} ${weekdayNames[idx]}`}
                            onClick={() => updateMovementPrefs({
                              restDays: on ? movementPrefs.restDays.filter((d) => d !== idx) : [...movementPrefs.restDays, idx].sort((a, b) => a - b),
                            })}
                            className={`size-10 rounded-full text-xs font-semibold border cursor-pointer ${on ? 'bg-rosa-soft text-vino border-primary/40' : 'bg-secondary text-foreground border-transparent'}`}
                          >
                            {letter}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-col gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">{isEs ? 'Excluir ejercicios que contengan' : 'Exclude exercises containing'}</span>
                      <div className="flex flex-wrap items-center gap-2">
                        {movementPrefs.excludedKeywords.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => updateMovementPrefs({ excludedKeywords: movementPrefs.excludedKeywords.filter((k) => k !== kw) })}
                            className="min-h-9 px-3 rounded-full bg-rosa-soft text-vino text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {kw}
                            <span aria-hidden className="material-symbols-outlined !text-sm">close</span>
                          </button>
                        ))}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const v = excludeDraft.trim();
                            if (v && !movementPrefs.excludedKeywords.includes(v)) {
                              updateMovementPrefs({ excludedKeywords: [...movementPrefs.excludedKeywords, v] });
                            }
                            setExcludeDraft('');
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={excludeDraft}
                            onChange={(e) => setExcludeDraft(e.target.value)}
                            placeholder={isEs ? 'Ej. salto, burpee' : 'e.g. jump, burpee'}
                            aria-label={isEs ? 'Palabra clave a excluir' : 'Keyword to exclude'}
                            className="min-h-9 rounded-full border border-border bg-background px-3 text-xs"
                          />
                          <button type="submit" className="min-h-9 px-3 rounded-full bg-secondary text-foreground text-xs font-semibold cursor-pointer">
                            {isEs ? 'Añadir' : 'Add'}
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>

        {/* Explorar */}
        <div role="tabpanel" id="routines-panel-explore" aria-labelledby="routines-tab-explore" className={view === 'explore' ? 'flex flex-col gap-4 sm:gap-6 tab-panel-in' : 'hidden'}>
          <div className="border-b border-border flex items-center gap-6 px-1">
            <div role="group" aria-label={isEs ? 'Qué explorar' : 'What to explore'} className="flex items-center gap-5">
              {([['programs', isEs ? 'Programas' : 'Programs'], ['videos', 'Videos'], ['exercises', isEs ? 'Ejercicios' : 'Exercises']] as const).map(([id, label]) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSection(id)}
                    className={`min-h-10 pb-2 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                      active ? 'border-vino text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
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
            <section className="flex flex-col gap-4">
              <div className="bg-card rounded-card p-3 sm:p-4 flex flex-col gap-3">
                <div role="group" aria-label={isEs ? 'Fase' : 'Phase'} className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={explorePhase === null} onClick={() => { setExplorePhase(null); setShowAllPhaseEx(false); }} className={chip(explorePhase === null)}>{isEs ? 'Todas' : 'All'}</button>
                  {Object.keys(phaseNames).map((k) => (
                    <button key={k} type="button" aria-pressed={explorePhase === k} onClick={() => { setExplorePhase(k); setShowAllPhaseEx(false); }} className={chip(explorePhase === k)}>{phaseNames[k]}</button>
                  ))}
                </div>
                <div className="border-t border-border/60 pt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
                  <div role="group" aria-label={isEs ? 'Disciplina' : 'Discipline'} className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => (
                      <button key={cat.id} type="button" aria-pressed={videoCategory === cat.id} onClick={() => { setVideoCategory(cat.id); setVideosShown(VIDEOS_PAGE); }} className={chip(videoCategory === cat.id)}>{cat.label}</button>
                    ))}
                  </div>
                  <div ref={intensityMenuRef} className="relative flex items-center gap-2 text-sm font-semibold text-foreground">
                    <span>{isEs ? 'Intensidad' : 'Intensity'}</span>
                    <button
                      type="button"
                      aria-label={isEs ? 'Intensidad' : 'Intensity'}
                      aria-haspopup="listbox"
                      aria-expanded={intensityMenuOpen}
                      onClick={() => setIntensityMenuOpen((v) => !v)}
                      className="h-10 pl-3.5 pr-3 rounded-full border border-border bg-secondary text-sm font-medium text-foreground inline-flex items-center gap-1.5 hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                    >
                      <span>{INTENSITIES.find((l) => l.id === videoIntensity)?.label ?? (isEs ? 'Todas' : 'All')}</span>
                      <span aria-hidden="true" className="material-symbols-outlined !text-[18px] text-muted-foreground">expand_more</span>
                    </button>
                    {intensityMenuOpen && (
                      <ul
                        role="listbox"
                        aria-label={isEs ? 'Opciones de intensidad' : 'Intensity options'}
                        className="absolute right-0 top-full mt-1.5 z-30 min-w-40 rounded-2xl border border-border bg-card p-1 flex flex-col gap-0.5"
                      >
                        {INTENSITIES.map((lvl) => {
                          const selected = videoIntensity === lvl.id;
                          return (
                            <li key={lvl.id} role="option" aria-selected={selected}>
                              <button
                                type="button"
                                onClick={() => {
                                  setVideoIntensity(lvl.id as VideoIntensity | 'all');
                                  setVideosShown(VIDEOS_PAGE);
                                  setIntensityMenuOpen(false);
                                }}
                                className={`w-full min-h-9 px-3 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                                  selected ? 'bg-rosa-soft text-vino' : 'text-foreground hover:bg-secondary'
                                }`}
                              >
                                <span>{lvl.label}</span>
                                {selected && <span aria-hidden="true" className="material-symbols-outlined !text-[16px]">check</span>}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                  <span className="text-sm text-muted-foreground tabular-nums ml-auto" aria-live="polite">{visibleVideos.length} videos</span>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-5">
                {loading ? (
                  [...Array(6)].map((_, i) => <div key={i} className="h-64 rounded-card bg-card animate-pulse" />)
                ) : visibleVideos.length === 0 ? (
                  <div className="col-span-full py-12 text-center flex flex-col items-center gap-3 bg-card rounded-card p-6">
                    <p className="text-foreground font-semibold">{isEs ? 'No hay videos con los filtros seleccionados' : 'No videos found with selected filters'}</p>
                    <button type="button" onClick={() => { setVideoCategory('all'); setVideoIntensity('all'); setExplorePhase(null); }} className="text-sm font-semibold text-vino hover:underline cursor-pointer">
                      {isEs ? 'Restablecer filtros' : 'Reset filters'}
                    </button>
                  </div>
                ) : (
                  visibleVideos.slice(0, videosShown).map((video) => (
                    <VideoCard key={video.id} video={video} isPhaseRecommended={!isGuest && phaseReliable && video.phases.includes(phaseKey as any)} onPlay={(v) => setActiveVideo(v)} />
                  ))
                )}
              </div>
              {!loading && visibleVideos.length > videosShown && (
                <button type="button" onClick={() => setVideosShown((n) => n + VIDEOS_PAGE)} className="self-center min-h-10 px-6 rounded-full text-sm font-semibold bg-card text-foreground hover:bg-secondary cursor-pointer">
                  {isEs ? `Cargar más videos (${visibleVideos.length - videosShown} restantes)` : `Load more videos (${visibleVideos.length - videosShown} remaining)`}
                </button>
              )}
            </section>
          )}

          {section === 'exercises' && (
            <section className="flex flex-col gap-4">
              <div role="group" aria-label={isEs ? 'Fase' : 'Phase'} className="bg-card rounded-card p-3 sm:p-4 flex flex-wrap gap-2">
                <button type="button" aria-pressed={explorePhase === null} onClick={() => { setExplorePhase(null); setShowAllPhaseEx(false); }} className={chip(explorePhase === null)}>{phaseReliable ? (isEs ? 'Mi fase' : 'My phase') : !isGuest ? (energyToday != null ? (isEs ? 'Según mi energía' : 'By my energy') : (isEs ? 'Sugeridos hoy' : 'Suggested today')) : (isEs ? 'Todas' : 'All')}</button>
                {Object.keys(phaseNames).map((k) => (
                  <button key={k} type="button" aria-pressed={explorePhase === k} onClick={() => { setExplorePhase(k); setShowAllPhaseEx(false); }} className={chip(explorePhase === k)}>{phaseNames[k]}</button>
                ))}
              </div>
              {!isGuest && !phaseReliable && (
                <p className="text-sm text-muted-foreground px-1">
                  {energyToday != null
                    ? (isEs ? 'Sin fase estimada del ciclo: adaptamos estas sugerencias según tu energía de hoy. También puedes explorar cualquier fase.' : 'No estimated cycle phase: we adapted these suggestions to today’s energy. You can also explore any phase.')
                    : (isEs ? 'Sin fase estimada del ciclo: elige según cómo te sientes hoy o explora cualquier fase.' : 'No estimated cycle phase: choose by how you feel today or explore any phase.')}
                </p>
              )}
              {!loading && recommendedExercises.length > 0 && (
                <div className="flex items-center justify-between gap-3 rounded-card bg-card p-4 sm:px-6">
                  <p className="text-sm font-semibold text-foreground">{pick(COPY.session, language)} · {recommendedExercises.length} {pick(COPY.exercises, language)}</p>
                  <button
                    type="button"
                    onClick={() => openAddToRoutine({
                      label: explorePhase || usesPhaseContext ? phaseNames[viewKey] : eff.label[isEs ? 'es' : 'en'],
                      suggestedName: explorePhase || usesPhaseContext
                        ? (language === 'en' ? `Routine ${viewKey}` : `Rutina ${phaseNames[viewKey]}`)
                        : eff.label[isEs ? 'es' : 'en'],
                      exercises: recommendedExercises.map((ex) => ({ ...ex, name: exerciseDisplayName(ex, language) })),
                    })}
                    className={`${primaryBtn} shrink-0`}
                  >
                    {pick(COPY.addAll, language)}
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {loading ? (
                  [...Array(2)].map((_, i) => <div key={i} className="h-44 rounded-card bg-card animate-pulse" />)
                ) : recommendedExercises.length === 0 ? (
                  <p className="text-muted-foreground text-sm col-span-full">{isEs ? 'No hay ejercicios específicos cargados para esta fase.' : 'No specific exercises loaded for this phase.'}</p>
                ) : (
                  recommendedExercises.map((ex, i) => (
                    <div key={ex.id} className={i >= 6 && !showAllPhaseEx ? 'hidden' : ''}>
                      <ExerciseCard
                        exercise={ex}
                        variant="horizontal"
                        added={inRoutineIds.has(ex.id)}
                        note={explorePhase || usesPhaseContext
                          ? (PHASE_WHY[viewKey] ? pick(PHASE_WHY[viewKey], language) : undefined)
                          : resolvePhaseTabWhy({ phaseKey: '', effort: effortId, hasEnergy: energyToday != null, lang: language })}
                        onSave={() => openAddToRoutine({
                          label: exerciseDisplayName(ex, language),
                          suggestedName: explorePhase || usesPhaseContext
                            ? (language === 'en' ? `Routine ${viewKey}` : `Rutina ${phaseNames[viewKey]}`)
                            : eff.label[isEs ? 'es' : 'en'],
                          exercises: [{ ...ex, name: exerciseDisplayName(ex, language) }],
                        })}
                      />
                    </div>
                  ))
                )}
              </div>
              {!loading && recommendedExercises.length > 6 && (
                <button type="button" aria-expanded={showAllPhaseEx} onClick={() => setShowAllPhaseEx((v) => !v)} className="self-center min-h-10 px-6 rounded-full bg-card text-sm font-semibold hover:bg-secondary cursor-pointer">
                  {pick(showAllPhaseEx ? COPY.showLess : COPY.showMore, language)}
                </button>
              )}
            </section>
          )}
        </div>

        {/* Mis rutinas (members only) */}
        {!isGuest && (
          <div role="tabpanel" id="routines-panel-routines" aria-labelledby="routines-tab-routines" className={view === 'routines' ? 'flex flex-col gap-4 sm:gap-6 tab-panel-in' : 'hidden'}>
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 sm:gap-6">
              <section className={card}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-base font-semibold text-foreground">{isEs ? 'Tus rutinas' : 'Your routines'}</h2>
                  <span className="text-xs text-muted-foreground">{userRoutines.length} {userRoutines.length === 1 ? (isEs ? 'rutina' : 'routine') : (isEs ? 'rutinas' : 'routines')}</span>
                </div>
                {routinesLoading ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <div className="h-16 rounded-2xl bg-secondary animate-pulse" />
                    <div className="h-16 rounded-2xl bg-secondary animate-pulse" />
                  </div>
                ) : userRoutines.length === 0 ? (
                  <p className="text-sm text-muted-foreground mt-3">{isEs ? 'Aún no tienes rutinas guardadas. Crea una abajo.' : 'No saved routines yet. Create one below.'}</p>
                ) : (
                  <ul className="mt-3 flex flex-col gap-2">
                    {[...userRoutines].sort((a, b) => (routineDays(a)[0] ?? 7) - (routineDays(b)[0] ?? 7)).map((r, i) => (
                      <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-secondary p-2.5 pr-3">
                        <span aria-hidden className="size-11 rounded-xl bg-rosa-soft text-rosa flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined">{ROUTINE_ICONS[i % ROUTINE_ICONS.length]}</span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-foreground truncate">{r.name}</span>
                          <span className="block text-xs text-muted-foreground tabular-nums">{r.exercises.length} {isEs ? 'ejercicios' : 'exercises'} · {routineMinutes(r)} min · {routineDays(r).length ? routineDays(r).map((d) => weekdayNames[d]).join(isEs ? ' y ' : ' & ') : (isEs ? 'sin día' : 'no day')}</span>
                        </span>
                        <button type="button" aria-label={`${isEs ? 'Editar' : 'Edit'} ${r.name}`} onClick={() => { setEditingRoutine(r); document.getElementById('routine-builder')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="size-10 rounded-full bg-card flex items-center justify-center shrink-0 cursor-pointer hover:bg-segmented">
                          <span aria-hidden className="material-symbols-outlined !text-lg">edit</span>
                        </button>
                        <button type="button" onClick={() => startRoutine(r)} className={`${primaryBtn} min-h-10 px-4 shrink-0`}>
                          <span aria-hidden className="material-symbols-outlined !text-lg">play_arrow</span>
                          {isEs ? 'Empezar' : 'Start'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className={card}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-base font-semibold text-foreground">{isEs ? 'Tu plan semanal' : 'Your weekly plan'}</h2>
                  <span className="text-xs text-muted-foreground">{isEs ? 'Toca un día para cambiar' : 'Tap a day to change'}</span>
                </div>
                <ul className="mt-3 grid grid-cols-7 gap-1.5">
                  {weekdayNames.map((name, i) => {
                    const assigned = userRoutines.find((r) => routineDays(r).includes(i));
                    return (
                      <li key={name} className={`relative rounded-2xl py-3 px-1 min-h-24 flex flex-col items-center gap-1 text-center focus-within:ring-2 focus-within:ring-primary ${assigned ? 'bg-rosa-soft' : 'bg-secondary'} ${i === todayWeekday ? 'ring-1 ring-foreground' : ''}`}>
                        <span className={`text-xs font-semibold capitalize ${assigned ? 'text-vino' : 'text-muted-foreground'}`}>{name}</span>
                        <span aria-hidden className={`material-symbols-outlined !text-xl ${assigned ? 'text-rosa' : 'text-muted-foreground'}`}>{assigned ? 'fitness_center' : 'bedtime'}</span>
                        <span className="text-xs leading-tight text-muted-foreground line-clamp-2">{assigned?.name ?? (isEs ? 'Descanso' : 'Rest')}</span>
                        {userRoutines.length > 0 && (
                          <span aria-hidden className="material-symbols-outlined !text-sm text-muted-foreground mt-auto">expand_more</span>
                        )}
                        <select
                          aria-label={`${isEs ? 'Rutina del' : 'Routine for'} ${name}`}
                          value={assigned?.id ?? ''}
                          disabled={userRoutines.length === 0}
                          onChange={(e) => void assignDay(i, e.target.value || null)}
                          className="absolute inset-0 size-full opacity-0 cursor-pointer disabled:cursor-default"
                        >
                          <option value="">{isEs ? 'Descanso' : 'Rest'}</option>
                          {userRoutines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>

            <section id="routine-builder" className={`${card} scroll-mt-4`}>
              <RoutineBuilder phaseKey={phaseReliable ? phaseKey : ''} effort={effortId} hasEnergy={energyToday != null} editing={editingRoutine} onCancelEdit={() => setEditingRoutine(null)} onSaved={() => { void fetchUserRoutines(); setEditingRoutine(null); }} onOpenCalculator={() => setCalculadoraOpen(true)} />
            </section>
            {calculadoraOpen && (
              <div role="dialog" aria-modal="true" aria-labelledby="rm-calc-heading" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm" onClick={() => setCalculadoraOpen(false)}>
                <div className="relative w-full max-w-6xl max-h-[90vh] overflow-y-auto bg-card border border-border rounded-3xl" onClick={(e) => e.stopPropagation()}>
                  <OneRepMaxCalculator currentPhaseKey={phaseReliable ? phaseKey : ''} onClose={() => setCalculadoraOpen(false)} />
                </div>
              </div>
            )}
          </div>
        )}

        {!isGuest && view === 'log' && (
          <div role="region" aria-label={isEs ? 'Entrenamientos' : 'Workouts'} className="flex flex-col gap-4 tab-panel-in">
            <button type="button" onClick={() => setView('today')} className="self-start inline-flex items-center gap-1 text-sm font-semibold text-vino hover:underline cursor-pointer">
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
