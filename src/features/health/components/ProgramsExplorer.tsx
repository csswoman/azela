'use client';

import React, { useState, useMemo } from 'react';
import programsData from '@/data/programsDataset.json';
import { Icon } from '@/components/ui/Icon';
import type { Exercise } from '@/types/exercises';
import type { AddToRoutineRequest } from './AddToRoutineDialog';
import { useLanguage } from '@/i18n/LanguageContext';
import { programExerciseDisplayName } from '@/data/exerciseNamesEs';
import {
  programDisplayName,
  programDisplayDescription,
  routineDisplayName,
} from '@/data/programTranslations';
import { AccountScope } from '@/components/AccountScope';
import { userKey } from '@/lib/privacy/userStorage';
import { useGuest } from '@/hooks/useGuest';
import { WorkoutPlayer, type SetState } from './WorkoutPlayer';
const SESSION_NAME = 'routines_session';
const PROGRAM_ICONS: Record<string, string> = {
  'home-bare-minimum': 'chair',
  'home-abdomen': 'local_fire_department',
  'home-gluteos': 'accessibility_new',
  'home-piernas': 'directions_run',
  'home-cardio': 'favorite',
  'home-pecho': 'fitness_center',
  'home-cuerpo-completo': 'bolt',
  'home-femenino': 'spa',
  'home-pilates': 'self_improvement',
  'home-celulitis': 'auto_awesome',
  'home-calentamiento': 'autorenew',
  'home-hiit': 'bolt',
  'home-tonificacion': 'fitness_center',
  'home-calistenia': 'sports_gymnastics',
  'home-adulto-mayor': 'elderly',
  'home-hombros': 'fitness_center',
  'home-espalda-avanzada': 'fitness_center',
  'home-brazos': 'fitness_center',
  'gym-pecho': 'fitness_center',
  'gym-espalda': 'fitness_center',
  'gym-biceps': 'fitness_center',
  'gym-triceps': 'fitness_center',
  'gym-piernas': 'directions_run',
  'gym-gluteos': 'accessibility_new',
  'gym-abdominales': 'local_fire_department',
  'gym-pantorrillas': 'directions_run',
  'gym-ppl': 'autorenew',
  'gym-fullbody': 'fitness_center',
  'gym-upperlower': 'swap_vert',
  'gym-fuerza5x5': 'emoji_events'
};
const DIFFICULTY_STYLE: Record<string, { chip: string; tile: string }> = {
  principiante: { chip: 'bg-leaf-soft text-leaf', tile: 'bg-leaf-soft text-leaf' },
  intermedio: { chip: 'bg-sun/25 text-sun-ink', tile: 'bg-sun/25 text-sun-ink' },
  avanzado: { chip: 'bg-blush text-bud', tile: 'bg-blush text-bud' },
};
const difficultyStyle = (d: string) => DIFFICULTY_STYLE[d?.toLowerCase()] ?? { chip: 'bg-secondary text-muted-foreground', tile: 'bg-secondary text-muted-foreground' };
const programIcon = (id: string) => PROGRAM_ICONS[id] ?? 'fitness_center';
const MUSCLES_ES: Record<string, string> = {
  abs: 'Abdomen', obliques: 'Oblicuos', glutes: 'Glúteos', quads: 'Cuádriceps', hamstrings: 'Isquiotibiales',
  calves: 'Pantorrillas', pectorals: 'Pecho', triceps: 'Tríceps', deltoids: 'Hombros', delts: 'Hombros',
  shoulders: 'Hombros', back: 'Espalda', lats: 'Dorsales', 'upper back': 'Espalda alta', traps: 'Trapecio',
  biceps: 'Bíceps', flexibility: 'Flexibilidad', neck: 'Cuello', 'cardiovascular system': 'Cardio', adductors: 'Aductores',
};
const MUSCLES_EN: Record<string, string> = {
  abs: 'Abs', obliques: 'Obliques', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings',
  calves: 'Calves', pectorals: 'Chest', triceps: 'Triceps', deltoids: 'Shoulders', delts: 'Shoulders',
  shoulders: 'Shoulders', back: 'Back', lats: 'Lats', 'upper back': 'Upper back', traps: 'Traps',
  biceps: 'Biceps', flexibility: 'Flexibility', neck: 'Neck', 'cardiovascular system': 'Cardio', adductors: 'Adductors',
};
const musclesI18n = (list?: string[], isEn = false) => {
  const dict = isEn ? MUSCLES_EN : MUSCLES_ES;
  return Array.from(new Set((list ?? []).map((m) => dict[m.toLowerCase()] ?? m)));
};
const formatDifficulty = (d: string, isEn: boolean) => {
  const norm = d?.toLowerCase() ?? '';
  if (!isEn) return norm;
  if (norm === 'principiante') return 'beginner';
  if (norm === 'intermedio') return 'intermediate';
  if (norm === 'avanzado') return 'advanced';
  return norm;
};
// Routine names look like "Abdomen - Rutina 1". When every day of a program shares the prefix,
// the prefix tells nothing apart, so the label uses the part after it ("Rutina 1").
// Program exercises have a video and sets × reps instead of the catalog's GIF: they are saved with those fields.
const toSavedExercise = (ex: ExerciseItem, lang: 'es' | 'en' = 'es'): Exercise => ({
  id: `program:${ex.id}`,
  name: programExerciseDisplayName(ex, lang),
  bodyPart: ex.category ?? '',
  equipment: '',
  gifUrl: (ex.videoUrl && (ex.videoUrl.endsWith('.gif') || ex.videoUrl.includes('.gif'))) ? ex.videoUrl : '',
  target: ex.pattern ?? ex.category ?? '',
  instructions: [ex.notes, ex.formTip].filter((t): t is string => !!t),
  videoUrl: ex.videoUrl || ex.fallbackVideoUrl || null,
  sets: ex.sets,
  reps: ex.reps,
  restSeconds: ex.restSeconds,
});
const routineLabel = (routine: RoutineItem, all: RoutineItem[], lang: 'es' | 'en' = 'es') => {
  const name = routineDisplayName(routine, lang);
  const [head, ...rest] = name.split(' - ');
  const allNames = all.map((r) => routineDisplayName(r, lang));
  const sharedHead = allNames.length > 1 && allNames.every((n) => n.split(' - ')[0] === head);
  return sharedHead && rest.length ? rest.join(' - ') : head;
};

export interface ExerciseItem {
  id: string;
  exerciseDbId: string;
  name: string;
  nameEs: string;
  sets: number;
  reps: string;
  restSeconds: number;
  notes?: string;
  formTip?: string;
  category?: string;
  pattern?: string;
  videoUrl?: string | null;
  fallbackVideoUrl?: string | null;
  videoType?: string;
}

export interface RoutineItem {
  id: string;
  name: string;
  description?: string;
  targetMuscles?: string[];
  estimatedMinutes?: number;
  exercises: ExerciseItem[];
}

export interface ProgramItem {
  id: string;
  name: string;
  description: string;
  category: 'home' | 'gym';
  difficulty: string;
  durationWeeks: number;
  icon?: string;
  routines: RoutineItem[];
}

export interface ProgramsExplorerProps {
  /** Saves one exercise to the training log. Resolves to the log id, or null when it could not be saved. */
  onLogWorkout?: (entry: ProgramLogEntry) => Promise<string | null>;
  /** Called when the user finishes a started routine. */
  onFinishSession?: (summary: ProgramSessionSummary) => void;
  /** Sets from the user's last log of an exercise, used to prefill the form. */
  getLastSets?: (exerciseName: string) => { reps: number | null; weight: number | null }[] | null;
  /** Current cycle phase, used to tint the session UI. */
  phaseKey?: string;
  /** Opens the "add to my routine" picker with a whole routine or one exercise. */
  onAddToRoutine?: (request: AddToRoutineRequest) => void;
}

interface ExerciseVideoPlayerProps {
  exercise: ExerciseItem;
  onExpand?: () => void;
}

const ExerciseVideoPlayer: React.FC<ExerciseVideoPlayerProps> = ({ exercise, onExpand }) => {
  const { language } = useLanguage();
  const displayName = programExerciseDisplayName(exercise, language);
  const [videoSrc, setVideoSrc] = useState<string | null>(exercise.videoUrl || null);
  const [hasError, setHasError] = useState(false);

  // Update when exercise changes
  React.useEffect(() => {
    setVideoSrc(exercise.videoUrl || null);
    setHasError(false);
  }, [exercise.videoUrl]);

  const handleError = () => {
    if (videoSrc === exercise.videoUrl && exercise.fallbackVideoUrl) {
      // Try fallback video (male version or alternative)
      setVideoSrc(exercise.fallbackVideoUrl);
    } else {
      setHasError(true);
    }
  };

  if (!videoSrc || hasError) {
    return (
      <div className="w-full h-full garden-wash wash-leaf pattern-leaves flex flex-col items-center justify-center gap-2 text-muted-foreground p-4 text-center">
        <div className="size-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <Icon name="barbell" size={22} weight="regular" />
        </div>
        <span className="text-xs font-bold text-foreground">
          {displayName}
        </span>
        <span className="text-xs text-muted-foreground">{language === 'en' ? 'Technical demonstration' : 'Demostración técnica'}</span>
      </div>
    );
  }

  const isImage = Boolean(videoSrc && (videoSrc.endsWith('.gif') || videoSrc.endsWith('.webp') || videoSrc.includes('.gif')));

  return (
    <div className="w-full h-full relative overflow-hidden group bg-black flex items-center justify-center">
      {isImage ? (
        <img
          key={videoSrc}
          src={videoSrc!}
          alt={displayName}
          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <video
          key={videoSrc}
          src={videoSrc}
          autoPlay
          loop
          muted
          playsInline
          onError={handleError}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          aria-label={displayName}
        />
      )}
      {onExpand && (
        <button
          type="button"
          onClick={onExpand}
          className="absolute bottom-2 right-2 bg-black/70 hover:bg-black/90 text-white p-1.5 rounded-lg opacity-80 hover:opacity-100 transition-opacity flex items-center justify-center shadow-md cursor-pointer"
          aria-label={language === 'en' ? 'Watch larger video' : 'Ver video en grande'}
        >
          <span className="material-symbols-outlined !text-[16px]">fullscreen</span>
        </button>
      )}
    </div>
  );
};


export interface ProgramLogEntry {
  exercise: string;
  sets: number | null;
  weightKg: number | null;
  durationMinutes: number | null;
  notes: string | null;
  source: 'program';
  /** Program day id ("home-abs-r1"), so the journal can suggest the next day. */
  refId: string;
  refName: string;
  sessionId: string;
  setDetails: { reps: number | null; weight: number | null }[];
}
export interface ProgramSessionSummary {
  sessionId: string;
  refId: string;
  label: string;
  durationMinutes: number;
  exercisesLogged: number;
}
const ExercisePreviewCard: React.FC<{ exercise: ExerciseItem; index: number; onOpen: () => void }> = ({ exercise, index, onOpen }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const displayName = programExerciseDisplayName(exercise, language);
  const btnRef = React.useRef<HTMLButtonElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [src, setSrc] = useState<string | null>(exercise.videoUrl || exercise.fallbackVideoUrl || null);
  const play = () => { void videoRef.current?.play().catch(() => undefined); };
  const stop = () => {
    const v = videoRef.current;
    if (v) { v.pause(); v.currentTime = 0.1; }
  };
  const onError = () => {
    if (src === exercise.videoUrl && exercise.fallbackVideoUrl) setSrc(exercise.fallbackVideoUrl);
    else setSrc(null);
  };
  // Request the video only once the card is near the viewport, not for every card in the strip.
  React.useEffect(() => {
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // Touch screens have no hover: play the card that is mostly on screen, unless the user prefers less motion.
  React.useEffect(() => {
    const el = btnRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (!window.matchMedia('(hover: none)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const io = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.75) play(); else stop(); }, { threshold: [0, 0.75, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const isImage = Boolean(src && (src.endsWith('.gif') || src.endsWith('.webp') || src.includes('.gif')));

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onOpen}
      onPointerEnter={play}
      onPointerLeave={stop}
      onFocus={play}
      onBlur={stop}
      className="group w-full h-full text-left rounded-xl border border-border bg-background overflow-hidden flex flex-col max-sm:flex-row hover:border-primary/50 hover:shadow-sm transition-all cursor-pointer"
    >
      <span className="relative block overflow-hidden aspect-[4/3] max-sm:aspect-square max-sm:w-28 max-sm:shrink-0 bg-black">
        {src && near ? (
          isImage ? (
            <img
              src={src}
              alt={displayName}
              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <video
              ref={videoRef}
              src={`${src}#t=0.1`}
              muted
              loop
              playsInline
              preload="metadata"
              onError={onError}
              aria-hidden
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          )
        ) : (
          <span className="absolute inset-0 garden-wash wash-leaf flex items-center justify-center text-primary">
            <Icon name="barbell" size={28} weight="regular" />
          </span>
        )}
        <span className="absolute top-2 left-2 size-7 rounded-full bg-background/90 text-foreground text-xs font-bold flex items-center justify-center tabular-nums shadow-sm">{index + 1}</span>
        <span aria-hidden className="absolute bottom-2 right-2 size-7 rounded-full max-sm:hidden bg-black/60 text-white flex items-center justify-center">
          <span className="material-symbols-outlined !text-lg">open_in_full</span>
        </span>
      </span>
      <span className="p-3 flex flex-col gap-1 max-sm:flex-1 max-sm:min-w-0 max-sm:justify-center">
        <span className="text-sm font-bold text-foreground leading-snug line-clamp-2">{displayName}</span>
        <span className="text-sm tabular-nums">
          <span className="font-bold text-primary">{exercise.sets} × {exercise.reps}</span>
          <span className="text-xs text-foreground/70"> · {isEn ? 'Rest' : 'Descanso'} {exercise.restSeconds}s</span>
        </span>
      </span>
    </button>
  );
};

const ProgramsExplorerInner: React.FC<ProgramsExplorerProps & { userId: string | null }> = ({ onLogWorkout, onFinishSession, getLastSets, phaseKey, onAddToRoutine, userId }) => {
  const SESSION_KEY = userKey(userId, SESSION_NAME);
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [activeCategory, setActiveCategory] = useState<'home' | 'gym'>('home');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  // Below lg the program list and the program detail are separate screens.
  const [mobileDetail, setMobileDetail] = useState(false);
  const isGuest = !onLogWorkout;
  const { promptSignup } = useGuest();
  const [savePanelOpen, setSavePanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProgramId, setSelectedProgramId] = useState<string>('home-abdomen');
  const [selectedRoutineIndex, setSelectedRoutineIndex] = useState<number>(0);
  const [videoModalExercise, setVideoModalExercise] = useState<ExerciseItem | null>(null);
  const [loggedMsg, setLoggedMsg] = useState<string | null>(null);
  const [session, setSession] = useState<{ label: string; startedAt: number; sessionId: string; pausedAt: number | null } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [setLog, setSetLog] = useState<SetState[][]>([]);
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState<null | 'empty' | 'partial' | 'ready'>(null);
  const [finishMinutes, setFinishMinutes] = useState('');
  const [finishNote, setFinishNote] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  // Restore a session that was running when the page was reloaded.
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d.startedAt === 'number' && typeof d.programId === 'string') {
          setActiveCategory(d.category === 'gym' ? 'gym' : 'home');
          setSelectedProgramId(d.programId);
          setSelectedRoutineIndex(Number(d.routineIndex) || 0);
          setSetLog(Array.isArray(d.setLog) ? d.setLog : []);
          setCurrentIdx(Number(d.currentIdx) || 0);
          setSession({ label: String(d.label ?? ''), startedAt: d.startedAt, sessionId: typeof d.sessionId === 'string' ? d.sessionId : crypto.randomUUID(), pausedAt: typeof d.pausedAt === 'number' ? d.pausedAt : null });
          setElapsed(Math.floor(((typeof d.pausedAt === 'number' ? d.pausedAt : Date.now()) - d.startedAt) / 1000));
          setPlayerOpen(true);
        }
      }
    } catch {
      /* storage unavailable or corrupt: start clean */
    }
    setHydrated(true);
  }, []);
  React.useEffect(() => {
    if (!hydrated) return;
    try {
      if (!session) { sessionStorage.removeItem(SESSION_KEY); return; }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        ...session,
        category: activeCategory,
        programId: selectedProgramId,
        routineIndex: selectedRoutineIndex,
        currentIdx,
        setLog,
      }));
    } catch {
      /* ignore */
    }
  }, [hydrated, session, activeCategory, selectedProgramId, selectedRoutineIndex, currentIdx, setLog]);
  React.useEffect(() => {
    if (!session || session.pausedAt) return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - session.startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [session]);

  const homePrograms = (programsData.homePrograms || []) as ProgramItem[];
  const gymPrograms = (programsData.gymPrograms || []) as ProgramItem[];

  const currentProgramList = activeCategory === 'home' ? homePrograms : gymPrograms;

  // Filter programs by difficulty & search query
  const filteredPrograms = useMemo(() => {
    return currentProgramList.filter((p) => {
      const matchDiff = selectedDifficulty === 'all' || p.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const name = programDisplayName(p, language).toLowerCase();
      const desc = programDisplayDescription(p, language).toLowerCase();
      const origName = p.name.toLowerCase();
      const origDesc = p.description.toLowerCase();
      const matchSearch = !q || name.includes(q) || desc.includes(q) || origName.includes(q) || origDesc.includes(q);
      return matchDiff && matchSearch;
    });
  }, [currentProgramList, selectedDifficulty, searchQuery, language]);

  // Selected program object
  const activeProgram = useMemo(() => {
    return (
      currentProgramList.find((p) => p.id === selectedProgramId) ||
      filteredPrograms[0] ||
      currentProgramList[0]
    );
  }, [currentProgramList, selectedProgramId, filteredPrograms]);

  // Active routine
  const activeRoutine = useMemo(() => {
    if (!activeProgram || !activeProgram.routines || activeProgram.routines.length === 0) return null;
    return activeProgram.routines[selectedRoutineIndex] || activeProgram.routines[0];
  }, [activeProgram, selectedRoutineIndex]);

  const handleSelectProgram = (progId: string) => {
    setSelectedProgramId(progId);
    setSelectedRoutineIndex(0);
    setCurrentIdx(0);
  };

  const flash = (msg: string) => {
    setLoggedMsg(msg);
    setTimeout(() => setLoggedMsg(null), 3500);
  };
  // Sets of one exercise: what she did last time when known, else the program's prescription.
  const rowsFor = (ex: ExerciseItem, idx: number): SetState[] => {
    if (setLog[idx]) return setLog[idx];
    const last = getLastSets?.(programExerciseDisplayName(ex, language).slice(0, 80));
    if (last?.length) return last.slice(0, 10).map((l) => ({ reps: l.reps, weight: l.weight, done: false }));
    const reps = parseInt(ex.reps, 10);
    return Array.from({ length: Math.min(Math.max(ex.sets || 3, 1), 10) }, () => ({ reps: Number.isFinite(reps) ? reps : null, weight: null, done: false }));
  };
  const allSets = activeRoutine ? activeRoutine.exercises.map(rowsFor) : [];
  const loggedExercises = allSets.filter((rows) => rows.some((r) => r.done)).length;
  const setSets = (idx: number, rows: SetState[]) => setSetLog((prev) => { const n = allSets.map((r, i) => prev[i] ?? r); n[idx] = rows; return n; });
  const startSession = () => {
    if (!activeProgram || !activeRoutine) return;
    setSetLog([]);
    setElapsed(0);
    setCurrentIdx(0);
    const pName = programDisplayName(activeProgram, language);
    const rName = routineLabel(activeRoutine, activeProgram.routines, language);
    setSession({ label: `${pName}: ${rName}`, startedAt: Date.now(), sessionId: crypto.randomUUID(), pausedAt: null });
    setPlayerOpen(true);
  };
  // Pausing moves startedAt forward on resume, so the clock and the saved duration skip the pause.
  const togglePause = () => setSession((s) => (s ? (s.pausedAt ? { ...s, startedAt: s.startedAt + (Date.now() - s.pausedAt), pausedAt: null } : { ...s, pausedAt: Date.now() }) : s));
  const endSession = () => {
    setSession(null);
    setPlayerOpen(false);
    setSetLog([]);
    setConfirmFinish(null);
    setFinishNote(null);
    setCurrentIdx(0);
  };
  // Exercises with at least one completed set are saved together when the session ends.
  const commitFinish = async () => {
    if (!session || !activeProgram || !activeRoutine || !onLogWorkout) return;
    setFinishing(true);
    const typed = Math.round(Number(finishMinutes.replace(',', '.')));
    const minutes = Number.isFinite(typed) && typed >= 1 ? Math.min(typed, 300) : 1;
    const programName = programDisplayName(activeProgram, language);
    const label = routineLabel(activeRoutine, activeProgram.routines, language);
    let saved = 0;
    for (let i = 0; i < activeRoutine.exercises.length; i++) {
      const done = allSets[i].filter((r) => r.done).map(({ reps, weight }) => ({ reps, weight }));
      if (done.length === 0) continue;
      const weights = done.map((r) => r.weight).filter((w): w is number => w != null);
      const detail = done.map((r) => `${r.reps ?? '–'}${r.weight != null ? ` × ${r.weight} kg` : ''}`).join(' · ');
      const id = await onLogWorkout({
        exercise: programExerciseDisplayName(activeRoutine.exercises[i], language).slice(0, 80),
        sets: done.length,
        weightKg: weights.length ? Math.max(...weights) : null,
        durationMinutes: null,
        notes: `${detail} — ${programName}, ${label}`.slice(0, 300),
        source: 'program',
        refId: activeRoutine.id,
        refName: `${programName} · ${label}`,
        sessionId: session.sessionId,
        setDetails: done,
      });
      if (!id) {
        setFinishing(false);
        return flash(isEn ? 'Could not save. Sign in and try again.' : 'No se pudo guardar. Inicia sesión e inténtalo de nuevo.');
      }
      saved++;
    }
    onFinishSession?.({ sessionId: session.sessionId, refId: activeRoutine.id, label: session.label, durationMinutes: minutes, exercisesLogged: saved });
    flash(isEn ? `Session saved: ${minutes} min.` : `Sesión guardada: ${minutes} min.`);
    setFinishing(false);
    endSession();
  };
  const exitWithoutCredit = () => {
    if (onLogWorkout) flash(isEn ? 'Session closed without saving: does not count toward your streak or minutes.' : 'Sesión cerrada sin registrar: no suma a tu racha ni a tus minutos.');
    endSession();
  };
  // A session only counts when a set was completed, and its length is confirmed (and capped) before saving.
  const requestFinish = () => {
    if (!session || !activeRoutine) return;
    if (!onLogWorkout) return endSession();
    const raw = Math.max(1, Math.round(elapsed / 60));
    const cap = Math.ceil((activeRoutine.estimatedMinutes || 30) * 1.5);
    setFinishMinutes(String(Math.min(raw, cap)));
    setFinishNote(raw > cap ? (isEn ? `Timer marked ${raw} min. Capped to ${cap}: adjust if needed.` : `El cronómetro marcó ${raw} min. Lo ajustamos a ${cap}: corrígelo si hace falta.`) : null);
    if (loggedExercises === 0) return setConfirmFinish('empty');
    setConfirmFinish(loggedExercises * 2 < activeRoutine.exercises.length ? 'partial' : 'ready');
  };
  return (
    <div data-phase={phaseKey} className="w-full flex flex-col gap-4">
      {loggedMsg && (
        <div className="p-3 bg-leaf/10 border border-leaf/30 text-leaf text-xs font-bold rounded-xl text-center">
          {loggedMsg}
        </div>
      )}
      <div className="grid gap-5 lg:gap-0 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:bg-card lg:rounded-3xl lg:border lg:border-border lg:shadow-sm lg:overflow-hidden">
      {/* ── LEFT: filters + vertical program list with days as sub-items ── */}
      <div className={`flex flex-col gap-3 lg:gap-4 lg:p-4 lg:border-r lg:border-border ${mobileDetail ? 'max-lg:hidden' : ''}`}>
        <div role="group" aria-label={isEn ? 'Training location' : 'Lugar de entrenamiento'} className="flex bg-secondary/60 p-1 rounded-xl border border-border gap-1">
          {([
            { id: 'home', label: isEn ? 'At home' : 'En casa', first: 'home-abdomen' },
            { id: 'gym', label: isEn ? 'Gym' : 'Gimnasio', first: 'gym-ppl' },
          ] as const).map((opt) => {
            const active = activeCategory === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                disabled={!!session}
                onClick={() => {
                  setActiveCategory(opt.id);
                  setSelectedProgramId(opt.first);
                  setSelectedRoutineIndex(0);
                  setCurrentIdx(0);
                }}
                className={`flex-1 flex items-center justify-center min-h-10 rounded-lg text-sm font-semibold transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                  active ? 'bg-card text-foreground shadow-sm border border-border' : 'text-muted-foreground hover:text-foreground border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="flex gap-2">
          <select
            aria-label={isEn ? 'Level' : 'Nivel'}
            value={selectedDifficulty}
            onChange={(e) => setSelectedDifficulty(e.target.value)}
            className={`min-h-11 px-3 whitespace-nowrap bg-card border border-border rounded-xl text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${currentProgramList.length > 8 ? 'w-auto shrink-0' : 'w-full'}`}
          >
            {['all', 'principiante', 'intermedio', 'avanzado'].map((d) => {
              const label = d === 'all' ? (isEn ? 'All' : 'Todos') : formatDifficulty(d, isEn);
              const capLabel = label.charAt(0).toUpperCase() + label.slice(1);
              return <option key={d} value={d}>{(isEn ? 'Level: ' : 'Nivel: ') + capLabel}</option>;
            })}
          </select>
          {/* Search only earns its row once the list is long */}
          {currentProgramList.length > 8 && (
            <div className="relative min-w-0 flex-1">
              <span aria-hidden className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-[18px]">search</span>
              <input
                type="search"
                aria-label={isEn ? 'Search programs' : 'Buscar programas'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isEn ? 'Search…' : 'Buscar…'}
                className="w-full pl-10 pr-4 min-h-11 py-2 bg-card border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          )}
        </div>
        {filteredPrograms.length === 0 ? (
          <div className="bg-card rounded-xl p-8 text-center text-muted-foreground text-sm border border-border">
            {isEn ? 'No programs found matching criteria.' : 'No se encontraron programas con ese criterio.'}
          </div>
        ) : (
          <ol aria-label={isEn ? 'Programs' : 'Programas'} className="flex flex-col gap-2 lg:gap-2.5 lg:max-h-[40rem] overflow-y-auto -m-1 p-1">
            {filteredPrograms.map((program) => {
              const isSelected = activeProgram?.id === program.id;
              const diff = difficultyStyle(program.difficulty);
              return (
                <li key={program.id}>
                  <button
                    type="button"
                    onClick={() => { handleSelectProgram(program.id); setMobileDetail(true); }}
                    aria-pressed={isSelected}
                    className={`w-full text-left p-3 lg:p-3.5 rounded-xl border transition-all flex items-center gap-3 lg:gap-3.5 cursor-pointer ${
                      isSelected ? 'bg-card border-primary ring-1 ring-primary shadow-md' : 'bg-card hover:bg-secondary/60 border-border'
                    }`}
                  >
                    <span aria-hidden className={`size-10 rounded-lg flex items-center justify-center shrink-0 ${diff.tile}`}>
                      <span className="material-symbols-outlined !text-xl">{programIcon(program.id)}</span>
                    </span>
                    <span className="min-w-0 flex-1 flex flex-col gap-1">
                      <span className="font-bold text-sm text-foreground leading-snug line-clamp-2">{programDisplayName(program, language)}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                        <span className="capitalize">{formatDifficulty(program.difficulty, isEn)}</span>
                        <span aria-hidden>·</span>
                        <span className="whitespace-nowrap">{program.durationWeeks} {isEn ? 'wks' : 'sem'}</span>
                      </span>
                    </span>
                    <span aria-hidden className="material-symbols-outlined !text-xl text-muted-foreground lg:hidden">chevron_right</span>
                  </button>
                  {isSelected && program.routines.length > 1 && (
                    <ul aria-label={isEn ? 'Program days' : 'Días del programa'} className="max-lg:hidden mt-1.5 mb-2 ml-7 pl-3 border-l border-border flex flex-col gap-1">
                      {program.routines.map((rot, idx) => {
                        const active = selectedRoutineIndex === idx;
                        return (
                          <li key={rot.id}>
                            <button
                              type="button"
                              aria-current={active ? 'true' : undefined}
                              disabled={!!session && !active}
                              title={routineDisplayName(rot, language)}
                              onClick={() => { setSelectedRoutineIndex(idx); setCurrentIdx(0); }}
                              className={`w-full min-h-10 px-2.5 rounded-lg flex items-center gap-2 text-left text-sm transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                                active ? 'bg-primary/10 text-foreground font-bold' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60 font-medium'
                              }`}
                            >
                              <span aria-hidden className={`size-2 rounded-full shrink-0 ${active ? 'bg-primary' : 'border border-muted-foreground/60'}`} />
                              <span className="min-w-0 flex-1 truncate">{isEn ? 'Day' : 'Día'} {idx + 1} · {routineLabel(rot, program.routines, language)}</span>
                              <span className="text-xs tabular-nums text-muted-foreground shrink-0">{rot.estimatedMinutes || 30} min</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* ── RIGHT: selected program and routine ── */}
      <section aria-label={isEn ? 'Selected program' : 'Programa seleccionado'} className={`bg-card rounded-3xl border border-border shadow-sm overflow-hidden min-w-0 lg:rounded-none lg:border-0 lg:shadow-none ${mobileDetail ? '' : 'max-lg:hidden'}`}>
        {activeProgram && (
          <div className="flex flex-col">
            <header className="flex flex-col gap-1.5 px-4 py-3 sm:px-6 xl:px-8 xl:py-6 border-b border-border">
              <button
                type="button"
                onClick={() => setMobileDetail(false)}
                disabled={!!session}
                className="lg:hidden self-start -ml-2 mb-1 min-h-10 px-2 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-60"
              >
                <span aria-hidden className="material-symbols-outlined !text-xl">arrow_back</span>
                {isEn ? 'All programs' : 'Todos los programas'}
              </button>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span aria-hidden className={`size-9 xl:size-11 rounded-lg flex items-center justify-center shrink-0 ${difficultyStyle(activeProgram.difficulty).tile}`}>
                  <span className="material-symbols-outlined !text-xl">{programIcon(activeProgram.id)}</span>
                </span>
                <h3 className="text-lg sm:text-xl font-bold text-foreground text-balance leading-tight">{programDisplayName(activeProgram, language)}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${difficultyStyle(activeProgram.difficulty).chip}`}>{formatDifficulty(activeProgram.difficulty, isEn)}</span>
                <span className="text-xs sm:text-sm text-muted-foreground tabular-nums">{activeProgram.durationWeeks} {isEn ? 'wks' : 'sem'} · {activeProgram.routines.length} {activeProgram.routines.length === 1 ? (isEn ? 'routine' : 'rutina') : (isEn ? 'routines' : 'rutinas')}</span>
              </div>
              <p title={programDisplayDescription(activeProgram, language)} className="text-sm text-muted-foreground truncate">{programDisplayDescription(activeProgram, language)}</p>
            </header>

            <div className="grid gap-5 p-3 sm:p-5 xl:p-8">
              {/* Below lg the days are pills here; from lg they live under the program in the left list */}
              {activeProgram.routines.length > 1 && (
                <div role="tablist" aria-label={isEn ? 'Program routines' : 'Rutinas del programa'} className="lg:hidden flex gap-1.5 overflow-x-auto scrollbar-hide -mx-1 px-1">
                  {activeProgram.routines.map((rot, idx) => {
                    const active = selectedRoutineIndex === idx;
                    return (
                      <button
                        key={rot.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        disabled={!!session && !active}
                        title={routineDisplayName(rot, language)}
                        onClick={() => { setSelectedRoutineIndex(idx); setCurrentIdx(0); }}
                        className={`shrink-0 min-h-10 px-3.5 rounded-full text-sm font-semibold whitespace-nowrap border transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                          active ? 'bg-primary text-primary-foreground border-primary' : 'bg-card border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {isEn ? 'Day' : 'Día'} {idx + 1}
                      </button>
                    );
                  })}
                </div>
              )}
              {activeRoutine && (
                <div className="flex flex-col gap-5 xl:gap-7 min-w-0">
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 xl:gap-6">
                    <div className="min-w-0">
                      <h4 className="font-bold text-foreground text-base sm:text-lg leading-snug text-balance">{routineDisplayName(activeRoutine, language)}</h4>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] font-semibold text-muted-foreground tabular-nums">
                        <span>~{activeRoutine.estimatedMinutes || 30} min · {activeRoutine.exercises.length} {isEn ? 'exercises' : 'ejercicios'}</span>
                        {musclesI18n(activeRoutine.targetMuscles, isEn).map((m) => (
                          <span key={m} className="max-sm:hidden px-2.5 py-0.5 rounded-full bg-leaf-soft text-leaf text-xs">{m}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-row gap-2 shrink-0 max-md:sticky max-md:bottom-20 max-md:z-10 max-md:-mx-1 max-md:p-1 max-md:rounded-2xl max-md:bg-background/90 max-md:backdrop-blur-md">
                      {onAddToRoutine && (
                        <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape') setSavePanelOpen(false); }}>
                          <button
                            type="button"
                            onClick={() => {
                              if (isGuest) { setSavePanelOpen((o) => !o); return; }
                              onAddToRoutine({
                                label: routineDisplayName(activeRoutine, language),
                                suggestedName: `${programDisplayName(activeProgram, language)}: ${routineLabel(activeRoutine, activeProgram.routines, language)}`,
                                exercises: activeRoutine.exercises.map((e) => toSavedExercise(e, language)),
                              });
                            }}
                            aria-label={isEn ? 'Assign to a day' : 'Asignar a un día'}
                            aria-expanded={isGuest ? savePanelOpen : undefined}
                            title={isEn ? 'Assign to a day' : 'Asignar a un día'}
                            className="size-11 rounded-xl border border-border bg-card text-foreground flex items-center justify-center hover:border-primary/50 transition-colors cursor-pointer"
                          >
                            <span aria-hidden className="material-symbols-outlined !text-xl">event_upcoming</span>
                          </button>
                          {isGuest && savePanelOpen && (
                            <div role="dialog" aria-label={isEn ? 'Save routine' : 'Guardar rutina'} className="absolute right-0 top-full mt-2 z-30 w-64 max-md:bottom-full max-md:top-auto max-md:mb-2 max-md:mt-0 rounded-xl border border-border bg-card p-3.5 shadow-lg flex flex-col gap-3">
                              <p className="text-sm text-foreground text-pretty">{isEn ? 'Create a free account to save this routine.' : 'Crea una cuenta gratis para guardar esta rutina.'}</p>
                              <button type="button" onClick={() => { setSavePanelOpen(false); promptSignup(); }} className="min-h-10 rounded-lg border border-primary/40 bg-primary/10 text-primary text-sm font-bold cursor-pointer hover:bg-primary/15">
                                {isEn ? 'Create account' : 'Crear cuenta'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={session ? () => setPlayerOpen(true) : startSession}
                        title={isEn ? 'Step-by-step guide' : 'Guía paso a paso'}
                        className="max-md:flex-1 max-md:min-w-0 min-h-11 px-4 sm:px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:bg-primary/90 hover:shadow-lg transition-all cursor-pointer"
                      >
                        <span aria-hidden className="material-symbols-outlined !text-xl">{session ? 'resume' : 'play_arrow'}</span>
                        <span className="whitespace-nowrap truncate">{session ? (isEn ? 'Back to session' : 'Volver a la sesión') : (isEn ? 'Start routine' : 'Empezar rutina')}</span>
                      </button>
                    </div>
                  </div>
                  <h4 className="-mb-2 xl:-mb-3 text-base font-bold text-foreground">{isEn ? 'Routine exercises' : 'Ejercicios de la rutina'}</h4>
                  <ol className="grid grid-cols-1 sm:grid-cols-2 min-[1400px]:grid-cols-4 gap-3 xl:gap-4">
                    {activeRoutine.exercises.map((ex, idx) => (
                      <li key={ex.id || idx}>
                        <ExercisePreviewCard exercise={ex} index={idx} onOpen={() => setVideoModalExercise(ex)} />
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
      </div>

      {/* ── WORKOUT PLAYER: training happens on its own screen, away from the catalog ── */}
      {session && playerOpen && activeProgram && activeRoutine && (
        <WorkoutPlayer
          programName={programDisplayName(activeProgram, language)}
          routineName={routineLabel(activeRoutine, activeProgram.routines, language)}
          estimatedMinutes={activeRoutine.estimatedMinutes || 30}
          exercises={activeRoutine.exercises}
          sets={allSets}
          currentIdx={Math.min(currentIdx, activeRoutine.exercises.length - 1)}
          elapsed={elapsed}
          paused={!!session.pausedAt}
          canLog={!!onLogWorkout}
          confirm={confirmFinish}
          loggedCount={loggedExercises}
          finishMinutes={finishMinutes}
          finishNote={finishNote}
          saving={finishing}
          renderMedia={(ex) => <div className="absolute inset-0"><ExerciseVideoPlayer exercise={ex} onExpand={ex.videoUrl ? () => setVideoModalExercise(ex) : undefined} /></div>}
          onSetsChange={setSets}
          onSelect={setCurrentIdx}
          onTogglePause={togglePause}
          onClose={() => setPlayerOpen(false)}
          onFinish={requestFinish}
          onKeepTraining={() => setConfirmFinish(null)}
          onConfirm={confirmFinish === 'empty' ? exitWithoutCredit : () => void commitFinish()}
          onFinishMinutes={setFinishMinutes}
        />
      )}

      {/* ── VIDEO MODAL ── */}
      {videoModalExercise && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setVideoModalExercise(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-card border border-border rounded-2xl overflow-hidden max-w-2xl w-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 flex items-center justify-between border-b border-border">
              <div>
                <h3 className="font-bold text-foreground text-base">
                  {programExerciseDisplayName(videoModalExercise, language)}
                </h3>
                <span className="text-xs text-muted-foreground">
                  {videoModalExercise.sets} {isEn ? 'sets' : 'series'} × {videoModalExercise.reps} · {videoModalExercise.restSeconds}s {isEn ? 'rest' : 'descanso'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setVideoModalExercise(null)}
                className="p-1.5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground"
              >
                <span className="material-symbols-outlined !text-[20px]">close</span>
              </button>
            </div>

            <div className="aspect-video bg-black flex items-center justify-center">
              {videoModalExercise.videoUrl ? (
                videoModalExercise.videoUrl.endsWith('.gif') || videoModalExercise.videoUrl.includes('.gif') ? (
                  <img
                    src={videoModalExercise.videoUrl}
                    alt={programExerciseDisplayName(videoModalExercise, language)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <video
                    src={videoModalExercise.videoUrl}
                    autoPlay
                    loop
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                  />
                )
              ) : (
                <p className="text-muted-foreground text-sm">{isEn ? 'Video not available' : 'Video no disponible'}</p>
              )}
            </div>

            {videoModalExercise.formTip && (
              <div className="p-4 bg-secondary/50 border-t border-border text-xs text-muted-foreground">
                <span aria-hidden className="material-symbols-outlined !text-base align-text-bottom mr-1">lightbulb</span><strong>{isEn ? 'Form tip:' : 'Consejo biomecánico:'}</strong> {videoModalExercise.formTip}
              </div>
            )}
            {onAddToRoutine && (
              <div className="p-3 border-t border-border flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    const ex = videoModalExercise;
                    setVideoModalExercise(null);
                    onAddToRoutine({
                      label: programExerciseDisplayName(ex, language),
                      suggestedName: isEn ? 'My routine' : 'Mi rutina',
                      exercises: [toSavedExercise(ex, language)],
                    });
                  }}
                  className="min-h-11 px-4 rounded-xl border border-border bg-card text-sm font-semibold flex items-center gap-2 hover:border-primary/50 cursor-pointer"
                >
                  <span aria-hidden className="material-symbols-outlined !text-lg">event_upcoming</span>
                  {isEn ? 'Assign to a day' : 'Asignar a un día'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
/** A workout in progress is remembered per account (the tab may outlive a session). */
export const ProgramsExplorer: React.FC<ProgramsExplorerProps> = (props) => (
  <AccountScope>{(userId) => <ProgramsExplorerInner {...props} userId={userId} />}</AccountScope>
);
