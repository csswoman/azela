'use client';

import React, { useState, useMemo } from 'react';
import programsData from '@/data/programsDataset.json';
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
  principiante: { chip: 'bg-verde-soft text-verde-ink', tile: 'bg-verde-soft text-verde-ink' },
  intermedio: { chip: 'bg-durazno-soft text-durazno-ink', tile: 'bg-durazno-soft text-durazno-ink' },
  avanzado: { chip: 'bg-rosa-soft text-vino', tile: 'bg-rosa-soft text-vino' },
};
const difficultyStyle = (d: string) => DIFFICULTY_STYLE[d?.toLowerCase()] ?? { chip: 'bg-secondary text-muted-foreground', tile: 'bg-secondary text-muted-foreground' };
const programIcon = (id: string) => PROGRAM_ICONS[id] ?? 'fitness_center';

const recommendedIdsFor = (category: 'home' | 'gym', phaseKey?: string, energyLevel?: number | null): string[] => {
  const lowEnergy = energyLevel != null && energyLevel <= 2;
  if (category === 'gym') {
    if (lowEnergy || phaseKey === 'menstrual') return ['gym-fullbody', 'gym-espalda', 'gym-gluteos'];
    if (phaseKey === 'ovulation') return ['gym-ppl', 'gym-fuerza5x5', 'gym-gluteos'];
    if (phaseKey === 'luteal') return ['gym-upperlower', 'gym-gluteos', 'gym-espalda'];
    return ['gym-fullbody', 'gym-upperlower', 'gym-gluteos'];
  }
  if (lowEnergy || phaseKey === 'menstrual') return ['home-bare-minimum', 'home-pilates', 'home-calentamiento'];
  if (phaseKey === 'ovulation') return ['home-cuerpo-completo', 'home-gluteos', 'home-hiit'];
  if (phaseKey === 'luteal') return ['home-pilates', 'home-femenino', 'home-tonificacion'];
  return ['home-cuerpo-completo', 'home-pilates', 'home-gluteos'];
};

const recommendedReason = (phaseKey?: string, energyLevel?: number | null, isEn = false): string => {
  if (energyLevel != null && energyLevel <= 2) {
    return isEn ? 'Based on your low energy today' : 'Según tu energía baja hoy';
  }
  if (phaseKey === 'menstrual') return isEn ? 'Adapted to your menstrual phase' : 'Adaptado a tu fase menstrual';
  if (phaseKey === 'ovulation') return isEn ? 'Tailored for your ovulation phase' : 'Pensado para tu fase de ovulación';
  if (phaseKey === 'luteal') return isEn ? 'Gentle for your luteal phase' : 'Suave para tu fase lútea';
  return isEn ? 'Balanced picks · Log today’s energy to tailor' : 'Selección equilibrada · Registra tu energía hoy para adaptarla';
};

const programDurationLabel = (program: { routines: { estimatedMinutes?: number }[] }): string => {
  const mins = program.routines.map((r) => r.estimatedMinutes || 30);
  if (mins.length === 0) return '~30 min';
  const min = Math.min(...mins);
  const max = Math.max(...mins);
  return min === max ? `~${min} min` : `${min}–${max} min`;
};

const programEquipmentLabel = (program: { category: string; name: string; description: string }, isEn: boolean): string => {
  if (program.category === 'gym') return isEn ? 'Gym' : 'Gimnasio';
  const text = `${program.name} ${program.description}`.toLowerCase();
  const hasWeights = /mancuerna|pesa|barra|dumbbell/.test(text);
  const hasBands = /banda|elástic/.test(text);
  if (hasWeights && hasBands) return isEn ? 'Weights / Bands' : 'Mancuernas / Banda';
  if (hasWeights) return isEn ? 'Dumbbells' : 'Mancuernas';
  if (hasBands) return isEn ? 'Bands' : 'Bandas';
  return isEn ? 'No equipment' : 'Sin equipo';
};

const HOME_GENTLE_IDS = new Set(['home-bare-minimum', 'home-pilates', 'home-calentamiento', 'home-femenino', 'home-adulto-mayor']);
const HOME_CARDIO_IDS = new Set(['home-cardio', 'home-hiit']);
const GYM_FULL_IDS = new Set(['gym-fullbody', 'gym-upperlower', 'gym-ppl', 'gym-fuerza5x5']);
const GYM_LOWER_IDS = new Set(['gym-gluteos', 'gym-piernas', 'gym-pantorrillas']);
const MUSCLES_ES: Record<string, string> = {
  abs: 'Abdomen', obliques: 'Oblicuos', glutes: 'Glúteos', quads: 'Cuádriceps', hamstrings: 'Isquiotibiales',
  calves: 'Pantorrillas', pectorals: 'Pecho', triceps: 'Tríceps', deltoids: 'Hombros', delts: 'Hombros',
  shoulders: 'Hombros', back: 'Espalda', lats: 'Dorsales', 'upper back': 'Espalda alta', traps: 'Trapecio',
  biceps: 'Bíceps', flexibility: 'Flexibilidad', neck: 'Cuello', 'cardiovascular system': 'Cardio', adductors: 'Aductores',
  spine: 'Columna',
};
const MUSCLES_EN: Record<string, string> = {
  abs: 'Abs', obliques: 'Obliques', glutes: 'Glutes', quads: 'Quads', hamstrings: 'Hamstrings',
  calves: 'Calves', pectorals: 'Chest', triceps: 'Triceps', deltoids: 'Shoulders', delts: 'Shoulders',
  shoulders: 'Shoulders', back: 'Back', lats: 'Lats', 'upper back': 'Upper back', traps: 'Traps',
  biceps: 'Biceps', flexibility: 'Flexibility', neck: 'Neck', 'cardiovascular system': 'Cardio', adductors: 'Adductors',
  spine: 'Spine',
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
  getLastSets?: (exerciseName: string, exerciseId?: string | null) => { reps: number | null; weight: number | null }[] | null;
  /** Current cycle phase, used to tint the session UI and highlight recommended programs. */
  phaseKey?: string;
  /** User's recorded energy level (1-5), used to prioritize gentle programs when low. */
  energyLevel?: number | null;
  /** Unified toast callback from parent Routines view. */
  onNotify?: (message: string) => void;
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
      <div className="w-full h-full bg-rosa-soft/50 flex flex-col items-center justify-center gap-2 text-muted-foreground p-4 text-center">
        <div className="size-10 rounded-full bg-rosa-soft text-vino flex items-center justify-center">
          <span aria-hidden="true" className="material-symbols-outlined !text-[22px]">fitness_center</span>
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
    <div className={`w-full h-full relative overflow-hidden group flex items-center justify-center ${isImage ? 'bg-white dark:brightness-90' : 'bg-black'}`}>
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
          className="absolute bottom-2 right-2 size-10 rounded-full bg-black/70 hover:bg-black/90 text-white opacity-85 hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
          aria-label={language === 'en' ? 'Watch larger video' : 'Ver video en grande'}
        >
          <span aria-hidden="true" className="material-symbols-outlined !text-[18px]">fullscreen</span>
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
  const [loaded, setLoaded] = useState(false);
  const play = () => { void videoRef.current?.play().catch(() => undefined); };
  const stop = () => {
    const v = videoRef.current;
    if (v) { v.pause(); v.currentTime = 0.1; }
  };
  const onError = React.useCallback(() => {
    setLoaded(false);
    setSrc((curr) => (curr === exercise.videoUrl && exercise.fallbackVideoUrl ? exercise.fallbackVideoUrl : null));
  }, [exercise.videoUrl, exercise.fallbackVideoUrl]);
  React.useEffect(() => {
    setLoaded(false);
    setSrc(exercise.videoUrl || exercise.fallbackVideoUrl || null);
  }, [exercise.id, exercise.videoUrl, exercise.fallbackVideoUrl]);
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
  // Fall back cleanly if an external video stalls before painting a frame.
  React.useEffect(() => {
    if (!near || !src || isImage || loaded) return;
    const t = window.setTimeout(() => { onError(); }, 6000);
    return () => window.clearTimeout(t);
  }, [near, src, isImage, loaded, onError]);

  return (
    <button
      ref={btnRef}
      type="button"
      onClick={onOpen}
      onPointerEnter={play}
      onPointerLeave={stop}
      onFocus={play}
      onBlur={stop}
      className="group w-full h-full text-left rounded-xl border border-border bg-background overflow-hidden flex flex-col max-sm:flex-row hover:border-primary/50 transition-colors cursor-pointer"
    >
      <span className={`relative block overflow-hidden aspect-[4/3] max-sm:aspect-square max-sm:w-28 max-sm:shrink-0 ${isImage ? 'bg-white dark:brightness-90' : 'bg-rosa-soft/50'}`}>
        {(!src || !near || !loaded) && (
          <span className="absolute inset-0 bg-rosa-soft/50 flex items-center justify-center text-vino">
            <span aria-hidden="true" className="material-symbols-outlined !text-[28px]">fitness_center</span>
          </span>
        )}
        {src && near && (
          isImage ? (
            <img
              src={src}
              alt={displayName}
              onLoad={() => setLoaded(true)}
              onError={onError}
              className={`relative w-full h-full object-contain transition-all duration-300 group-hover:scale-105 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : (
            <video
              ref={videoRef}
              src={`${src}#t=0.1`}
              muted
              loop
              playsInline
              preload="metadata"
              onLoadedData={() => setLoaded(true)}
              onError={onError}
              aria-hidden
              className={`relative w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
          )
        )}
        <span className="absolute top-2 left-2 size-7 rounded-full bg-background/90 text-foreground text-xs font-bold flex items-center justify-center tabular-nums">{index + 1}</span>
        <span aria-hidden="true" className="absolute bottom-2 right-2 size-7 rounded-full max-sm:hidden bg-black/60 text-white flex items-center justify-center">
          <span aria-hidden="true" className="material-symbols-outlined !text-lg">fullscreen</span>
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

const ProgramsExplorerInner: React.FC<ProgramsExplorerProps & { userId: string | null }> = ({ onLogWorkout, onFinishSession, getLastSets, phaseKey, energyLevel, onNotify, onAddToRoutine, userId }) => {
  const SESSION_KEY = userKey(userId, SESSION_NAME);
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [activeCategory, setActiveCategory] = useState<'home' | 'gym'>('home');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [gentleOnly, setGentleOnly] = useState(false);
  // Below lg the program list and the program detail are separate screens.
  const [mobileDetail, setMobileDetail] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);
  const levelMenuRef = React.useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const initialRecommended = useMemo(() => recommendedIdsFor('home', phaseKey, energyLevel)[0], [phaseKey, energyLevel]);
  const [selectedProgramId, setSelectedProgramId] = useState<string>(initialRecommended);
  const [selectedRoutineIndex, setSelectedRoutineIndex] = useState<number>(0);
  const [videoModalExercise, setVideoModalExercise] = useState<ExerciseItem | null>(null);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [session, setSession] = useState<{ label: string; startedAt: number; sessionId: string; pausedAt: number | null; category: 'home' | 'gym'; programId: string; routineIndex: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [setLog, setSetLog] = useState<SetState[][]>([]);
  const [finishing, setFinishing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState<null | 'empty' | 'partial' | 'ready'>(null);
  const [finishMinutes, setFinishMinutes] = useState('');
  const [finishNote, setFinishNote] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  // Close exercise video modal or level menu with Escape, outside click, or focus leaving the menu.
  React.useEffect(() => {
    if (!videoModalExercise && !levelMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVideoModalExercise(null);
        setLevelMenuOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (levelMenuOpen && levelMenuRef.current && !levelMenuRef.current.contains(e.target as Node)) {
        setLevelMenuOpen(false);
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      if (levelMenuOpen && levelMenuRef.current && !levelMenuRef.current.contains(e.target as Node)) {
        setLevelMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [videoModalExercise, levelMenuOpen]);
  // Restore a session that was running when the page was reloaded.
  React.useEffect(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && typeof d.startedAt === 'number' && typeof d.programId === 'string') {
          const cat = d.category === 'gym' ? 'gym' : 'home';
          const rIdx = Number(d.routineIndex) || 0;
          setActiveCategory(cat);
          setSelectedProgramId(d.programId);
          setSelectedRoutineIndex(rIdx);
          setSetLog(Array.isArray(d.setLog) ? d.setLog : []);
          setCurrentIdx(Number(d.currentIdx) || 0);
          setSession({ label: String(d.label ?? ''), startedAt: d.startedAt, sessionId: typeof d.sessionId === 'string' ? d.sessionId : crypto.randomUUID(), pausedAt: typeof d.pausedAt === 'number' ? d.pausedAt : null, category: cat, programId: d.programId, routineIndex: rIdx });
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
        currentIdx,
        setLog,
      }));
    } catch {
      /* ignore */
    }
  }, [hydrated, session, currentIdx, setLog]);
  React.useEffect(() => {
    if (!session || session.pausedAt) return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - session.startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [session]);

  const homePrograms = (programsData.homePrograms || []) as ProgramItem[];
  const gymPrograms = (programsData.gymPrograms || []) as ProgramItem[];

  const currentProgramList = activeCategory === 'home' ? homePrograms : gymPrograms;

  // Filter programs by difficulty & search query
  const isGentleProgram = (p: { difficulty: string; name: string }) =>
    p.difficulty.toLowerCase() === 'principiante' ||
    /movilidad|pilates|yoga|suave|estiramiento|calentamiento|bare/i.test(p.name);

  const filteredPrograms = useMemo(() => {
    return currentProgramList.filter((p) => {
      if (gentleOnly && !isGentleProgram(p)) return false;
      const matchDiff = selectedDifficulty === 'all' || p.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();
      const q = searchQuery.toLowerCase().trim();
      const name = programDisplayName(p, language).toLowerCase();
      const desc = programDisplayDescription(p, language).toLowerCase();
      const origName = p.name.toLowerCase();
      const origDesc = p.description.toLowerCase();
      const matchSearch = !q || name.includes(q) || desc.includes(q) || origName.includes(q) || origDesc.includes(q);
      return matchDiff && matchSearch;
    });
  }, [currentProgramList, gentleOnly, selectedDifficulty, searchQuery, language]);

  // Selected program object (synced with filtered results so empty search doesn't show stale detail).
  const activeProgram = useMemo(() => {
    if (filteredPrograms.length === 0) return null;
    return (
      filteredPrograms.find((p) => p.id === selectedProgramId) ||
      filteredPrograms[0] ||
      null
    );
  }, [filteredPrograms, selectedProgramId]);

  // Active routine
  const activeRoutine = useMemo(() => {
    if (!activeProgram || !activeProgram.routines || activeProgram.routines.length === 0) return null;
    return activeProgram.routines[selectedRoutineIndex] || activeProgram.routines[0];
  }, [activeProgram, selectedRoutineIndex]);

  const handleSelectProgram = (progId: string) => {
    setSelectedProgramId(progId);
    setSelectedRoutineIndex(0);
    setDescExpanded(false);
    setCurrentIdx(0);
  };

  const resetFilters = () => {
    setGentleOnly(false);
    setSelectedDifficulty('all');
    setSearchQuery('');
  };

  const hasActiveFilters = gentleOnly || selectedDifficulty !== 'all' || searchQuery.trim().length > 0;
  const recommendedIds = useMemo(() => recommendedIdsFor(activeCategory, phaseKey, energyLevel), [activeCategory, phaseKey, energyLevel]);

  const programGroups = useMemo(() => {
    if (hasActiveFilters) {
      return [{ id: 'filtered', title: null as string | null, subtitle: null as string | null, items: filteredPrograms }];
    }
    const recSet = new Set(recommendedIds);
    const recommended = recommendedIds
      .map((id) => filteredPrograms.find((p) => p.id === id))
      .filter((p): p is ProgramItem => !!p);
    const recSubtitle = recommendedReason(phaseKey, energyLevel, isEn);
    const rest = filteredPrograms.filter((p) => !recSet.has(p.id));
    if (activeCategory === 'home') {
      const gentle = rest.filter((p) => HOME_GENTLE_IDS.has(p.id));
      const cardio = rest.filter((p) => HOME_CARDIO_IDS.has(p.id));
      const strength = rest.filter((p) => !HOME_GENTLE_IDS.has(p.id) && !HOME_CARDIO_IDS.has(p.id));
      return [
        { id: 'rec', title: isEn ? 'Recommended for today' : 'Recomendados para hoy', subtitle: recSubtitle, items: recommended },
        { id: 'gentle', title: isEn ? 'Gentle & mobility' : 'Suave y movilidad', subtitle: null, items: gentle },
        { id: 'strength', title: isEn ? 'Strength & tone' : 'Fuerza y tono', subtitle: null, items: strength },
        { id: 'cardio', title: isEn ? 'Cardio & rhythm' : 'Cardio y ritmo', subtitle: null, items: cardio },
      ].filter((g) => g.items.length > 0);
    }
    const full = rest.filter((p) => GYM_FULL_IDS.has(p.id));
    const lower = rest.filter((p) => GYM_LOWER_IDS.has(p.id));
    const upper = rest.filter((p) => !GYM_FULL_IDS.has(p.id) && !GYM_LOWER_IDS.has(p.id));
    return [
      { id: 'rec', title: isEn ? 'Recommended for today' : 'Recomendados para hoy', subtitle: recSubtitle, items: recommended },
      { id: 'full', title: isEn ? 'Full routines' : 'Rutinas completas', subtitle: null, items: full },
      { id: 'lower', title: isEn ? 'Lower body' : 'Tren inferior', subtitle: null, items: lower },
      { id: 'upper', title: isEn ? 'Upper body & core' : 'Tren superior y core', subtitle: null, items: upper },
    ].filter((g) => g.items.length > 0);
  }, [hasActiveFilters, filteredPrograms, recommendedIds, activeCategory, isEn, phaseKey, energyLevel]);

  const flash = (msg: string) => {
    if (onNotify) {
      onNotify(msg);
      return;
    }
    setLocalMsg(msg);
    setTimeout(() => setLocalMsg(null), 3500);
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
  const isCurrentSessionRoutine = !!session && session.programId === activeProgram?.id && session.routineIndex === selectedRoutineIndex && session.category === activeCategory;
  const startSession = () => {
    if (!activeProgram || !activeRoutine) return;
    setSetLog([]);
    setElapsed(0);
    setCurrentIdx(0);
    const pName = programDisplayName(activeProgram, language);
    const rName = routineLabel(activeRoutine, activeProgram.routines, language);
    setSession({ label: `${pName}: ${rName}`, startedAt: Date.now(), sessionId: crypto.randomUUID(), pausedAt: null, category: activeCategory, programId: activeProgram.id, routineIndex: selectedRoutineIndex });
    setPlayerOpen(true);
  };
  const resumeSession = () => {
    if (!session) return;
    setActiveCategory(session.category);
    setSelectedProgramId(session.programId);
    setSelectedRoutineIndex(session.routineIndex);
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
    if (onLogWorkout) flash(isEn ? 'Session closed without saving.' : 'Sesión cerrada sin registrar.');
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
      {localMsg && (
        <div role="status" className="p-3 bg-verde-soft border border-verde/30 text-verde-ink text-xs font-bold rounded-full text-center">
          {localMsg}
        </div>
      )}
      {session && !playerOpen && (
        <div
          role="region"
          aria-label={isEn ? 'Active workout session' : 'Sesión de entrenamiento en curso'}
          className="bg-card border border-vino/30 rounded-full px-4 py-2 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-rosa shrink-0 animate-pulse" />
            <span className="text-xs sm:text-sm font-semibold text-foreground truncate">
              {isEn ? 'In progress:' : 'Sesión en curso:'} {session.label}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={resumeSession}
              className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
            >
              {isEn ? 'Resume' : 'Reanudar'}
            </button>
            <button
              type="button"
              onClick={exitWithoutCredit}
              className="min-h-10 px-3.5 rounded-full border border-border bg-secondary text-foreground text-xs font-semibold hover:bg-muted transition-colors cursor-pointer"
            >
              {isEn ? 'Discard' : 'Descartar'}
            </button>
          </div>
        </div>
      )}
      <div className="grid gap-5 lg:gap-0 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:bg-card lg:rounded-card lg:border lg:border-border lg:overflow-hidden">
      {/* ── LEFT: filters + grouped program list ── */}
      <div className={`flex flex-col gap-3 lg:gap-4 lg:p-4 lg:border-r lg:border-border ${mobileDetail ? 'max-lg:hidden' : ''}`}>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div role="group" aria-label={isEn ? 'Training location' : 'Lugar de entrenamiento'} className="flex items-center gap-1.5">
              {([
                { id: 'home', label: isEn ? 'At home' : 'En casa', icon: 'home' },
                { id: 'gym', label: isEn ? 'Gym' : 'Gimnasio', icon: 'fitness_center' },
              ] as const).map((opt) => {
                const active = activeCategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveCategory(opt.id);
                      const firstId = recommendedIdsFor(opt.id, phaseKey, energyLevel)[0];
                      setSelectedProgramId(firstId);
                      setSelectedRoutineIndex(0);
                      setDescExpanded(false);
                      setCurrentIdx(0);
                    }}
                    className={`min-h-10 px-3 sm:px-3.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      active ? 'bg-rosa-soft text-vino border-vino/40' : 'bg-card border-border text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span aria-hidden="true" className="material-symbols-outlined !text-[16px]">{opt.icon}</span>
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              aria-pressed={gentleOnly}
              onClick={() => setGentleOnly((v) => !v)}
              className={`min-h-10 px-3 sm:px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${gentleOnly ? 'bg-rosa-soft text-vino border-vino/40' : 'bg-card border-border text-muted-foreground hover:text-foreground'}`}
            >
              {isEn ? 'Low fatigue / gentle' : 'Para fatiga'}
            </button>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            {currentProgramList.length > 8 && (
              <div className="relative flex-1 min-w-0">
                <span aria-hidden="true" className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-[18px]">search</span>
                <input
                  type="search"
                  aria-label={isEn ? 'Search programs' : 'Buscar programas'}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isEn ? 'Search…' : 'Buscar…'}
                  className="w-full pl-10 pr-4 min-h-10 py-2 bg-card border border-border rounded-full text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            )}
            <div ref={levelMenuRef} className={`relative ${currentProgramList.length > 8 ? 'shrink-0' : 'w-full'}`}>
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={levelMenuOpen}
                onClick={() => setLevelMenuOpen((v) => !v)}
                className="h-10 w-full pl-3.5 pr-3 bg-card border border-border rounded-full text-xs font-semibold text-foreground inline-flex items-center justify-between gap-1.5 hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <span className="whitespace-nowrap">
                  {(isEn ? 'Level: ' : 'Nivel: ') + (() => {
                    const lbl = selectedDifficulty === 'all' ? (isEn ? 'All' : 'Todos') : formatDifficulty(selectedDifficulty, isEn);
                    return lbl.charAt(0).toUpperCase() + lbl.slice(1);
                  })()}
                </span>
                <span aria-hidden="true" className="material-symbols-outlined !text-[18px] text-muted-foreground">expand_more</span>
              </button>
              {levelMenuOpen && (
                <ul
                  role="listbox"
                  aria-label={isEn ? 'Level options' : 'Opciones de nivel'}
                  onKeyDown={(e) => {
                    const btns = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button'));
                    const idx = btns.indexOf(document.activeElement as HTMLButtonElement);
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      btns[(idx + 1) % btns.length]?.focus();
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      btns[(idx - 1 + btns.length) % btns.length]?.focus();
                    } else if (e.key === 'Home') {
                      e.preventDefault();
                      btns[0]?.focus();
                    } else if (e.key === 'End') {
                      e.preventDefault();
                      btns[btns.length - 1]?.focus();
                    }
                  }}
                  className="absolute right-0 lg:left-0 lg:right-auto top-full mt-1.5 z-30 min-w-full w-44 rounded-2xl border border-border bg-card p-1 flex flex-col gap-0.5"
                >
                  {['all', 'principiante', 'intermedio', 'avanzado'].map((d) => {
                    const label = d === 'all' ? (isEn ? 'All' : 'Todos') : formatDifficulty(d, isEn);
                    const capLabel = label.charAt(0).toUpperCase() + label.slice(1);
                    const selected = selectedDifficulty === d;
                    return (
                      <li key={d} role="option" aria-selected={selected}>
                        <button
                          type="button"
                          onClick={() => { setSelectedDifficulty(d); setLevelMenuOpen(false); }}
                          className={`w-full min-h-9 px-3 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            selected ? 'bg-rosa-soft text-vino' : 'text-foreground hover:bg-secondary'
                          }`}
                        >
                          <span>{capLabel}</span>
                          {selected && <span aria-hidden="true" className="material-symbols-outlined !text-[16px]">check</span>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
        {filteredPrograms.length === 0 ? (
          <div className="bg-card rounded-card p-6 text-center text-muted-foreground text-sm border border-border flex flex-col items-center gap-3">
            <p>{isEn ? 'No programs found matching criteria.' : 'No se encontraron programas con ese criterio.'}</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
              >
                {isEn ? 'Reset filters' : 'Restablecer filtros'}
              </button>
            )}
          </div>
        ) : (
          <div aria-label={isEn ? 'Programs' : 'Programas'} className="flex flex-col gap-4 lg:max-h-[40rem] overflow-y-auto -m-1 p-1">
            {programGroups.map((group) => (
              <div key={group.id} className="flex flex-col gap-2">
                {group.title && (
                  <div className="px-1 flex flex-col gap-0.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.title}
                    </h2>
                    {group.subtitle && (
                      <p className="text-xs text-muted-foreground/90">{group.subtitle}</p>
                    )}
                  </div>
                )}
                <ol className="flex flex-col gap-2 lg:gap-2.5">
                  {group.items.map((program) => {
                    const isSelected = activeProgram?.id === program.id;
                    const diff = difficultyStyle(program.difficulty);
                    return (
                      <li key={program.id}>
                        <button
                          type="button"
                          onClick={() => { handleSelectProgram(program.id); setMobileDetail(true); }}
                          aria-pressed={isSelected}
                          className={`w-full text-left p-3 lg:p-3.5 rounded-2xl border transition-colors flex items-center gap-3 lg:gap-3.5 cursor-pointer ${
                            isSelected ? 'bg-card border-border lg:border-primary lg:ring-1 lg:ring-primary' : 'bg-card hover:bg-secondary/60 border-border'
                          }`}
                        >
                          <span aria-hidden="true" className={`size-10 rounded-full flex items-center justify-center shrink-0 ${diff.tile}`}>
                            <span aria-hidden="true" className="material-symbols-outlined !text-xl">{programIcon(program.id)}</span>
                          </span>
                          <span className="min-w-0 flex-1 flex flex-col gap-1">
                            <span className="font-bold text-sm text-foreground leading-snug line-clamp-2">{programDisplayName(program, language)}</span>
                            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                              <span className="capitalize">{formatDifficulty(program.difficulty, isEn)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">{programDurationLabel(program)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">{programEquipmentLabel(program, isEn)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">{program.durationWeeks} {isEn ? 'wks' : 'sem'}</span>
                            </span>
                          </span>
                          <span aria-hidden="true" className="material-symbols-outlined !text-xl text-muted-foreground lg:hidden">chevron_right</span>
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
                                    title={routineDisplayName(rot, language)}
                                    onClick={() => { setSelectedRoutineIndex(idx); setCurrentIdx(0); }}
                                    className={`w-full min-h-10 py-1.5 px-3 rounded-2xl flex items-center gap-2 text-left text-sm transition-colors cursor-pointer ${
                                      active ? 'bg-rosa-soft text-vino font-bold' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60 font-medium'
                                    }`}
                                  >
                                    <span className="min-w-0 flex-1 line-clamp-2 leading-snug">{isEn ? 'Day' : 'Día'} {idx + 1} · {routineLabel(rot, program.routines, language)}</span>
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
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── RIGHT: selected program and routine ── */}
      <section aria-label={isEn ? 'Selected program' : 'Programa seleccionado'} className={`bg-card rounded-card border border-border overflow-hidden min-w-0 lg:rounded-none lg:border-0 ${mobileDetail ? '' : 'max-lg:hidden'}`}>
        {!activeProgram ? (
          <div className="p-8 xl:p-12 flex flex-col items-center justify-center text-center gap-3 min-h-[18rem]">
            <span aria-hidden="true" className="size-12 rounded-full bg-rosa-soft/60 text-vino flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined !text-2xl">search_off</span>
            </span>
            <h2 className="text-base font-bold text-foreground">
              {isEn ? 'No matching program selected' : 'Ningún programa coincide con tu búsqueda'}
            </h2>
            <p className="text-sm text-muted-foreground max-w-sm">
              {isEn ? 'Adjust or reset the active filters to explore available routines.' : 'Ajusta o restablece los filtros activos para volver a ver las rutinas disponibles.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
              >
                {isEn ? 'Reset filters' : 'Restablecer filtros'}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col">
            <header className="flex flex-col gap-1.5 px-4 py-3 sm:px-6 xl:px-8 xl:py-6 border-b border-border">
              <button
                type="button"
                onClick={() => setMobileDetail(false)}
                className="lg:hidden self-start -ml-2 mb-1 min-h-10 px-2 inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined !text-xl">arrow_back</span>
                {isEn ? 'All programs' : 'Todos los programas'}
              </button>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span aria-hidden="true" className={`size-9 xl:size-11 rounded-full flex items-center justify-center shrink-0 ${difficultyStyle(activeProgram.difficulty).tile}`}>
                  <span aria-hidden="true" className="material-symbols-outlined !text-xl">{programIcon(activeProgram.id)}</span>
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-foreground text-balance leading-tight">{programDisplayName(activeProgram, language)}</h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${difficultyStyle(activeProgram.difficulty).chip}`}>{formatDifficulty(activeProgram.difficulty, isEn)}</span>
                <span className="text-xs sm:text-sm text-muted-foreground tabular-nums">{activeProgram.durationWeeks} {isEn ? 'wks' : 'sem'} · {activeProgram.routines.length} {activeProgram.routines.length === 1 ? (isEn ? 'routine' : 'rutina') : (isEn ? 'routines' : 'rutinas')}</span>
              </div>
              <div className="flex flex-col items-start gap-1">
                <p title={programDisplayDescription(activeProgram, language)} className={`text-sm text-muted-foreground ${descExpanded ? '' : 'line-clamp-2 sm:line-clamp-3'}`}>
                  {programDisplayDescription(activeProgram, language)}
                </p>
                {programDisplayDescription(activeProgram, language).length > 110 && (
                  <button
                    type="button"
                    onClick={() => setDescExpanded((v) => !v)}
                    className="sm:hidden inline-flex items-center text-xs font-semibold text-vino hover:underline cursor-pointer min-h-10"
                  >
                    {descExpanded ? (isEn ? 'Show less' : 'Ver menos') : (isEn ? 'Show more' : 'Ver más')}
                  </button>
                )}
              </div>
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
                        title={routineDisplayName(rot, language)}
                        onClick={() => { setSelectedRoutineIndex(idx); setCurrentIdx(0); }}
                        className={`shrink-0 min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                          active ? 'bg-rosa-soft text-vino border-vino/40 font-bold' : 'bg-card border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {isEn ? 'Day' : 'Día'} {idx + 1} · {routineLabel(rot, activeProgram.routines, language)}
                      </button>
                    );
                  })}
                </div>
              )}
              {activeRoutine && (
                <div className="flex flex-col gap-5 xl:gap-7 min-w-0">
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 xl:gap-6">
                    <div className="min-w-0">
                      <h3 className="font-bold text-foreground text-base sm:text-lg leading-snug text-balance">{routineDisplayName(activeRoutine, language).replace(/ - /g, '\u00A0– ')}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] font-semibold text-muted-foreground tabular-nums">
                        <span>~{activeRoutine.estimatedMinutes || 30} min · {activeRoutine.exercises.length} {isEn ? 'exercises' : 'ejercicios'}</span>
                        {musclesI18n(activeRoutine.targetMuscles, isEn).map((m) => (
                          <span key={m} className="px-2.5 py-0.5 rounded-full bg-verde-soft text-verde-ink text-xs">{m}</span>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-row items-center gap-2 shrink-0 max-md:sticky max-md:bottom-20 max-md:z-10 max-md:-mx-1 max-md:p-1.5 max-md:rounded-full max-md:bg-background/95 max-md:border max-md:border-border">
                      {onAddToRoutine && (
                        <button
                          type="button"
                          onClick={() => {
                            onAddToRoutine({
                              label: routineDisplayName(activeRoutine, language),
                              suggestedName: `${programDisplayName(activeProgram, language)}: ${routineLabel(activeRoutine, activeProgram.routines, language)}`,
                              exercises: activeRoutine.exercises.map((e) => toSavedExercise(e, language)),
                            });
                          }}
                          className="min-h-11 px-4 rounded-full border border-border bg-card text-foreground text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 hover:border-primary/50 transition-colors cursor-pointer shrink-0"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined !text-lg">event_upcoming</span>
                          <span>{isEn ? 'Assign to day' : 'Asignar a un día'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={isCurrentSessionRoutine ? resumeSession : startSession}
                        title={isEn ? 'Step-by-step guide' : 'Guía paso a paso'}
                        className="max-md:flex-1 max-md:min-w-0 min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors cursor-pointer"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined !text-xl">{isCurrentSessionRoutine ? 'resume' : 'play_arrow'}</span>
                        <span className="whitespace-nowrap truncate">{isCurrentSessionRoutine ? (isEn ? 'Back to session' : 'Volver a la sesión') : (isEn ? 'Start routine' : 'Empezar rutina')}</span>
                      </button>
                    </div>
                  </div>
                  <h3 className="-mb-2 xl:-mb-3 text-base font-bold text-foreground">{isEn ? 'Routine exercises' : 'Ejercicios de la rutina'}</h3>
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
          onDiscard={exitWithoutCredit}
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
          aria-labelledby="program-video-modal-title"
        >
          <div
            className="bg-card border border-border rounded-card overflow-hidden max-w-2xl w-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 flex items-center justify-between gap-3 border-b border-border">
              <div className="min-w-0">
                <h3 id="program-video-modal-title" className="font-bold text-foreground text-base truncate">
                  {programExerciseDisplayName(videoModalExercise, language)}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {videoModalExercise.sets} {isEn ? 'sets' : 'series'} × {videoModalExercise.reps} · {videoModalExercise.restSeconds}s {isEn ? 'rest' : 'descanso'}
                </span>
              </div>
              <button
                type="button"
                aria-label={isEn ? 'Close' : 'Cerrar'}
                onClick={() => setVideoModalExercise(null)}
                className="size-11 rounded-full bg-secondary text-foreground hover:bg-muted flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined !text-[20px]">close</span>
              </button>
            </div>

            <div className="aspect-video bg-secondary/60 flex items-center justify-center">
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
                <span aria-hidden="true" className="material-symbols-outlined !text-base align-text-bottom mr-1">lightbulb</span><strong>{isEn ? 'Form tip:' : 'Consejo de postura:'}</strong> {videoModalExercise.formTip}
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
                  className="min-h-11 px-4 rounded-full border border-border bg-card text-sm font-semibold flex items-center gap-2 hover:border-primary/50 cursor-pointer"
                >
                  <span aria-hidden="true" className="material-symbols-outlined !text-lg">event_upcoming</span>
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
