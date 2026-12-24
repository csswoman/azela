'use client';

import React, { useState, useMemo } from 'react';
import programsData from '@/data/programsDataset.json';
import type { Exercise } from '@/types/exercises';
import type { AddToRoutineRequest } from './AddToRoutineDialog';
import { Dialog } from '@/components/ui/Dialog';
import { useLanguage } from '@/i18n/LanguageContext';
import { programExerciseDisplayName } from '@/data/exerciseNamesEs';
import {
  programDisplayName,
  programDisplayDescription,
  routineDisplayName,
} from '@/data/programTranslations';
import { AccountScope } from '@/components/AccountScope';
import { userKey } from '@/lib/privacy/userStorage';
import { zonesOfMuscles, BODY_ZONES } from '@/lib/exercise/bodyParts';
import { WorkoutPlayer, type SetState } from './WorkoutPlayer';
import { Glyph, ZonePicture, card, linkBtn, pill, primaryBtn, selectCls, slideRow, softBtn, stage } from './movement/ui';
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
  if (energyLevel != null) return isEn ? 'Balanced picks for your energy today' : 'Selección equilibrada para tu energía de hoy';
  return isEn ? 'Balanced picks. Log today’s energy to tailor them.' : 'Selección equilibrada. Registra tu energía de hoy para adaptarla.';
};

const programDurationLabel = (program: { routines: { estimatedMinutes?: number }[] }, isEn: boolean): string => {
  const mins = program.routines.map((r) => r.estimatedMinutes || 30);
  if (mins.length === 0) return '30 min';
  const min = Math.min(...mins);
  const max = Math.max(...mins);
  return min === max ? `${min} min` : isEn ? `${min} to ${max} min` : `${min} a ${max} min`;
};

const programEquipmentLabel = (program: { category: string; name: string; description: string }, isEn: boolean): string => {
  if (program.category === 'gym') return isEn ? 'Gym' : 'Gimnasio';
  const text = `${program.name} ${program.description}`.toLowerCase();
  const hasWeights = /mancuerna|pesa|barra|dumbbell/.test(text);
  const hasBands = /banda|elástic/.test(text);
  if (hasWeights && hasBands) return isEn ? 'Dumbbells and band' : 'Mancuernas y banda';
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
  /** Catalog animation, for exercises without a video. */
  imageUrl?: string | null;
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
      className="group block w-full text-left cursor-pointer"
    >
      <span className={`relative block aspect-square rounded-card overflow-hidden text-[#4A1B30] ${stage}`}>
        {(!src || !near || !loaded) && (
          <span className="absolute inset-0 grid place-items-center"><Glyph name="fitness_center" className="!text-3xl" /></span>
        )}
        {src && near && (
          isImage ? (
            <img
              src={src}
              alt=""
              onLoad={() => setLoaded(true)}
              onError={onError}
              className={`relative block size-full object-contain mix-blend-multiply transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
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
              className={`relative block size-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
          )
        )}
        <span className="absolute top-2.5 left-2.5 size-8 rounded-full bg-white text-sm font-semibold grid place-items-center tabular-nums">{index + 1}</span>
      </span>
      <span className="block mt-2.5 text-[15px] font-semibold text-foreground leading-snug">{displayName}</span>
      <span className="block mt-0.5 text-[15px] font-semibold text-vino tabular-nums">{exercise.sets} × {exercise.reps}</span>
      <span className="block mt-0.5 text-sm text-muted-foreground tabular-nums">{isEn ? 'Rest' : 'Descanso'} {exercise.restSeconds} s</span>
    </button>
  );
};

/** Video that stands for each program: the first one no other program shows yet. */
const PROGRAM_COVERS: Record<string, ExerciseItem> = (() => {
  const used = new Set<string>();
  const covers: Record<string, ExerciseItem> = {};
  for (const p of [...programsData.homePrograms, ...programsData.gymPrograms] as ProgramItem[]) {
    const withVideo = p.routines.flatMap((r) => r.exercises).filter((e) => e.videoUrl);
    const cover = withVideo.find((e) => !used.has(e.videoUrl!)) ?? withVideo[0];
    if (!cover) continue;
    used.add(cover.videoUrl!);
    covers[p.id] = cover;
  }
  return covers;
})();

/** Still frame of a program's own video, requested when it is about to be seen. */
const ProgramThumb: React.FC<{ programId: string }> = ({ programId }) => {
  const cover = PROGRAM_COVERS[programId];
  const ref = React.useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);
  const [src, setSrc] = useState<string | null>(cover?.videoUrl ?? null);
  const [loaded, setLoaded] = useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: '150px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const isImage = !!src && /\.(gif|webp)/.test(src);
  const media = `absolute inset-0 size-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`;
  const onError = () => { setLoaded(false); setSrc((c) => (c && c === cover?.videoUrl ? cover.fallbackVideoUrl ?? null : null)); };
  return (
    <span ref={ref} aria-hidden className={`relative grid place-items-center w-[5.25rem] h-24 shrink-0 rounded-[20px] overflow-hidden text-[#4A1B30] ${stage}`}>
      <Glyph name={programIcon(programId)} className="!text-3xl" />
      {near && src && (isImage
        ? <img src={src} alt="" onLoad={() => setLoaded(true)} onError={onError} className={`${media} mix-blend-multiply`} />
        : <video src={`${src}#t=0.1`} muted playsInline preload="metadata" onLoadedData={() => setLoaded(true)} onError={onError} className={media} />)}
    </span>
  );
};

/** Difficulty as one to three dots, with its name. */
const Level: React.FC<{ difficulty: string; isEn: boolean }> = ({ difficulty, isEn }) => {
  const n = { principiante: 1, intermedio: 2, avanzado: 3 }[difficulty.toLowerCase()] ?? 0;
  const name = formatDifficulty(difficulty, isEn);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {n > 0 && <span aria-hidden className="inline-flex gap-[3px]">{[1, 2, 3].map((i) => <span key={i} className={`size-2 rounded-full ${i <= n ? 'bg-rosa' : 'bg-rosa/25'}`} />)}</span>}
      {name.charAt(0).toUpperCase() + name.slice(1)}
    </span>
  );
};

const COVER_COLORS = ['bg-[#FFC9A8]', 'bg-[#DDEBA9]', 'bg-[#DCCBF3]'];
const COVER_PHOTOS = { active: ['model-coral', 'model-lilac', 'model-sport'], gentle: ['final-yoga', 'model-mint', 'model-rose'] };
/** One photo per recommended program: calm poses for the gentle ones. */
const coverPhotos = (items: ProgramItem[]) => {
  const next = { active: 0, gentle: 0 };
  return items.map((p) => {
    const kind = HOME_GENTLE_IDS.has(p.id) ? 'gentle' : 'active';
    return `/landing/${COVER_PHOTOS[kind][next[kind]++ % 3]}.webp`;
  });
};

const ProgramsExplorerInner: React.FC<ProgramsExplorerProps & { userId: string | null }> = ({ onLogWorkout, onFinishSession, getLastSets, phaseKey, energyLevel, onNotify, onAddToRoutine, userId }) => {
  const SESSION_KEY = userKey(userId, SESSION_NAME);
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [activeCategory, setActiveCategory] = useState<'home' | 'gym'>('home');
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all');
  const [gentleOnly, setGentleOnly] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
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
          setDetailOpen(true);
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

  // The open program does not depend on the filters, so a session can always be resumed.
  const activeProgram = useMemo(
    () => currentProgramList.find((p) => p.id === selectedProgramId) ?? currentProgramList[0] ?? null,
    [currentProgramList, selectedProgramId],
  );

  // Active routine
  const activeRoutine = useMemo(() => {
    if (!activeProgram || !activeProgram.routines || activeProgram.routines.length === 0) return null;
    return activeProgram.routines[selectedRoutineIndex] || activeProgram.routines[0];
  }, [activeProgram, selectedRoutineIndex]);

  const topRef = React.useRef<HTMLDivElement>(null);
  const toTop = () => topRef.current?.scrollIntoView({ block: 'start' });
  const openProgram = (id: string) => {
    setSelectedProgramId(id);
    setSelectedRoutineIndex(0);
    setCurrentIdx(0);
    setDetailOpen(true);
    requestAnimationFrame(toTop);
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
    setDetailOpen(true);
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
  const text = (es: string, en: string) => (isEn ? en : es);
  const countRoutines = (n: number) => `${n} ${n === 1 ? text('rutina', 'routine') : text('rutinas', 'routines')}`;
  const weeks = (n: number) => `${n} ${n === 1 ? text('semana', 'week') : text('semanas', 'weeks')}`;

  const renderCatalog = () => (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={text('Lugar de entrenamiento', 'Training location')} className="flex gap-2">
          {([['home', text('En casa', 'At home'), 'home'], ['gym', text('Gimnasio', 'Gym'), 'fitness_center']] as const).map(([id, label, icon]) => (
            <button key={id} type="button" aria-pressed={activeCategory === id} onClick={() => setActiveCategory(id)} className={pill(activeCategory === id)}><Glyph name={icon} className="!text-lg" />{label}</button>
          ))}
        </div>
        <button type="button" aria-pressed={gentleOnly} onClick={() => setGentleOnly((v) => !v)} className={pill(gentleOnly)}><Glyph name="bedtime" className="!text-lg" />{text('Para fatiga', 'Low fatigue')}</button>
        <select aria-label={text('Nivel', 'Level')} value={selectedDifficulty} onChange={(e) => setSelectedDifficulty(e.target.value)} className={`${selectCls} max-sm:flex-1`}>
          <option value="all">{text('Cualquier nivel', 'Any level')}</option>
          {['principiante', 'intermedio', 'avanzado'].map((d) => { const l = formatDifficulty(d, isEn); return <option key={d} value={d}>{l.charAt(0).toUpperCase() + l.slice(1)}</option>; })}
        </select>
        <label className="relative flex-1 basis-48">
          <Glyph name="search" className="!text-xl absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input type="search" aria-label={text('Buscar programas', 'Search programs')} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={text('Buscar programa', 'Search program')} className="w-full min-h-11 pl-11 pr-4 rounded-full bg-card text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary" />
        </label>
      </div>

      {filteredPrograms.length === 0 ? (
        <div className="bg-card rounded-card py-12 px-6 flex flex-col items-center gap-3 text-center">
          <p className="text-base font-semibold text-foreground">{text('No se encontraron programas con ese criterio.', 'No programs found matching criteria.')}</p>
          <button type="button" onClick={resetFilters} className={primaryBtn}>{text('Restablecer filtros', 'Reset filters')}</button>
        </div>
      ) : programGroups.map((group) => (
        <section key={group.id} aria-label={group.title ?? text('Programas', 'Programs')} className="flex flex-col gap-3 mt-1 min-w-0">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-foreground">{group.title ?? `${group.items.length} ${group.items.length === 1 ? text('programa', 'program') : text('programas', 'programs')}`}</h2>
            {group.subtitle && <p className="text-sm text-muted-foreground mt-0.5">{group.subtitle}</p>}
          </div>
          {group.id === 'rec' ? renderCovers(group.items) : (
            <ul className={`sm:grid sm:grid-cols-2 xl:grid-cols-3 sm:gap-3 ${slideRow}`}>
              {group.items.map((program) => (
                <li key={program.id}>
                  <button type="button" onClick={() => openProgram(program.id)} className="w-full h-full flex items-center gap-3.5 rounded-card bg-card p-2.5 pr-4 text-left cursor-pointer hover:bg-segmented transition-colors">
                    <ProgramThumb programId={program.id} />
                    <span className="min-w-0">
                      <span className="block text-base font-semibold text-foreground leading-snug">{programDisplayName(program, language)}</span>
                      <span className="block text-sm text-muted-foreground mt-1"><Level difficulty={program.difficulty} isEn={isEn} /></span>
                      <span className="block text-sm text-muted-foreground tabular-nums">{programDurationLabel(program, isEn)}, {programEquipmentLabel(program, isEn).toLowerCase()}, {weeks(program.durationWeeks)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </>
  );

  const renderCovers = (items: ProgramItem[]) => {
    const photos = coverPhotos(items);
    return (
      <ul className={`sm:grid sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr] sm:gap-4 ${slideRow}`}>
        {items.map((program, i) => (
          <li key={program.id} className={i === 0 ? 'sm:max-lg:col-span-2' : ''}>
            <button type="button" onClick={() => openProgram(program.id)} className={`group relative w-full min-h-60 sm:min-h-72 rounded-[32px] overflow-hidden p-5 flex items-end text-left text-[#33141F] cursor-pointer ${COVER_COLORS[i % COVER_COLORS.length]}`}>
              <img src={photos[i]} alt="" loading="lazy" className="absolute right-0 bottom-0 h-full w-[52%] object-contain object-right-bottom transition-transform duration-300 group-hover:scale-[1.03] origin-bottom-right" />
              <span className="relative block max-w-[46%]">
                <span className="block text-xl font-semibold tracking-tight leading-[1.12] [overflow-wrap:anywhere]">{programDisplayName(program, language)}</span>
                <span className="block text-sm mt-2 leading-snug tabular-nums">
                  {formatDifficulty(program.difficulty, isEn).replace(/^./, (c) => c.toUpperCase())}, {programDurationLabel(program, isEn)}<br />
                  {countRoutines(program.routines.length)}, {weeks(program.durationWeeks)}<br />
                  {programEquipmentLabel(program, isEn)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  };

  const renderDetail = (program: ProgramItem) => {
    const zones = zonesOfMuscles(activeRoutine?.targetMuscles);
    const muscles = musclesI18n(activeRoutine?.targetMuscles, isEn).map((m) => m.toLowerCase()).join(', ');
    return (
      <>
        <button type="button" onClick={() => { setDetailOpen(false); requestAnimationFrame(toTop); }} className={`${linkBtn} self-start`}><Glyph name="arrow_back" className="!text-lg" />{text('Todos los programas', 'All programs')}</button>
        <section aria-label={text('Programa seleccionado', 'Selected program')} className="rounded-[32px] bg-rosa-soft p-5 sm:p-8 grid lg:grid-cols-[minmax(0,1fr)_20rem] gap-6 items-center">
          <div className="flex flex-col gap-4 min-w-0">
            <h2 className="text-3xl font-semibold tracking-tight leading-tight text-foreground text-balance">{programDisplayName(program, language)}</h2>
            <p className="text-[15px] text-foreground max-w-prose">{programDisplayDescription(program, language)}</p>
            <p className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-4"><Level difficulty={program.difficulty} isEn={isEn} /><span className="tabular-nums">{weeks(program.durationWeeks)}, {countRoutines(program.routines.length)}, {programEquipmentLabel(program, isEn).toLowerCase()}</span></p>
            {program.routines.length > 1 && (
              <div role="group" aria-label={text('Días del programa', 'Program days')} className="flex flex-wrap gap-2">
                {program.routines.map((rot, idx) => {
                  const active = selectedRoutineIndex === idx;
                  return (
                    <button key={rot.id} type="button" aria-pressed={active} title={routineDisplayName(rot, language)} onClick={() => { setSelectedRoutineIndex(idx); setCurrentIdx(0); }} className={`flex-1 basis-36 rounded-3xl px-4 py-3 text-left text-[15px] font-semibold leading-snug cursor-pointer transition-colors ${active ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-segmented'}`}>
                      {routineLabel(rot, program.routines, language)}
                      <span className={`block text-sm font-normal tabular-nums ${active ? '' : 'text-muted-foreground'}`}>{text('Día', 'Day')} {idx + 1}, {rot.estimatedMinutes || 30} min</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          {zones.length > 0 && (
            <ul aria-label={text('Partes del cuerpo que trabaja', 'Body parts it works')} className="grid grid-cols-3 sm:max-lg:grid-cols-6 gap-2.5 text-center text-xs font-semibold text-foreground">
              {zones.slice(0, 6).map((z) => (
                <li key={z}><span className="block aspect-square rounded-[20px] mb-1.5"><ZonePicture zone={z} /></span>{BODY_ZONES.find((b) => b.id === z)![isEn ? 'en' : 'es']}</li>
              ))}
            </ul>
          )}
        </section>

        {activeRoutine && (
          <section aria-labelledby="program-routine" className={card}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1 basis-64">
                <h3 id="program-routine" className="text-xl font-semibold tracking-tight text-foreground text-balance">{routineDisplayName(activeRoutine, language).replace(/ - /g, ', ')}</h3>
                <p className="text-sm text-muted-foreground mt-1 tabular-nums">{activeRoutine.estimatedMinutes || 30} min, {activeRoutine.exercises.length} {text('ejercicios', 'exercises')}.{muscles && ` ${text('Trabajas', 'You work')} ${muscles}.`}</p>
              </div>
              <div className="flex flex-wrap gap-2 max-sm:w-full">
                <button type="button" onClick={isCurrentSessionRoutine ? resumeSession : startSession} className={`${primaryBtn} max-sm:flex-1`}>
                  <Glyph name={isCurrentSessionRoutine ? 'resume' : 'play_arrow'} />{isCurrentSessionRoutine ? text('Volver a la sesión', 'Back to session') : text('Empezar rutina', 'Start routine')}
                </button>
                {onAddToRoutine && (
                  <button
                    type="button"
                    onClick={() => onAddToRoutine({
                      label: routineDisplayName(activeRoutine, language),
                      suggestedName: `${programDisplayName(program, language)}: ${routineLabel(activeRoutine, program.routines, language)}`,
                      exercises: activeRoutine.exercises.map((e) => toSavedExercise(e, language)),
                    })}
                    className={`${softBtn} max-sm:flex-1`}
                  >
                    <Glyph name="event_upcoming" className="!text-lg" />{text('Asignar a un día', 'Assign to day')}
                  </button>
                )}
              </div>
            </div>
            <ol aria-label={text('Ejercicios de la rutina', 'Routine exercises')} className="mt-5 grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
              {activeRoutine.exercises.map((ex, idx) => (
                <li key={ex.id || idx} className="min-w-0"><ExercisePreviewCard exercise={ex} index={idx} onOpen={() => setVideoModalExercise(ex)} /></li>
              ))}
            </ol>
          </section>
        )}
      </>
    );
  };

  return (
    <div ref={topRef} data-phase={phaseKey} className="w-full min-w-0 flex flex-col gap-4 scroll-mt-4">
      {localMsg && (
        <div role="status" className="p-3 bg-verde-soft border border-verde/30 text-verde-ink text-xs font-bold rounded-full text-center">
          {localMsg}
        </div>
      )}
      {session && !playerOpen && (
        <div
          role="region"
          aria-label={isEn ? 'Active workout session' : 'Sesión de entrenamiento en curso'}
          className="bg-foreground text-background rounded-card p-2.5 pl-5 flex flex-wrap items-center justify-between gap-2"
        >
          <p className="flex items-center gap-2.5 min-w-0 text-[15px] font-semibold">
            <span aria-hidden className="size-2.5 rounded-full bg-rosa shrink-0 animate-pulse" />
            <span>{text('Sesión en curso:', 'In progress:')} {session.label}</span>
          </p>
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={exitWithoutCredit} className="min-h-11 px-4 rounded-full text-sm font-semibold hover:bg-background/15 cursor-pointer">{text('Descartar', 'Discard')}</button>
            <button type="button" onClick={resumeSession} className={primaryBtn}>{text('Reanudar', 'Resume')}</button>
          </div>
        </div>
      )}
      {detailOpen && activeProgram ? renderDetail(activeProgram) : renderCatalog()}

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
        <Dialog
          title={programExerciseDisplayName(videoModalExercise, language)}
          description={
            <span className="tabular-nums">
              {videoModalExercise.sets} {isEn ? 'sets' : 'series'} × {videoModalExercise.reps} · {videoModalExercise.restSeconds}s {isEn ? 'rest' : 'descanso'}
            </span>
          }
          onClose={() => setVideoModalExercise(null)}
          size="lg"
          bodyClassName="!p-0"
          footer={onAddToRoutine && (
            <div className="flex justify-end">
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
        >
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
        </Dialog>
      )}
    </div>
  );
};
/** A workout in progress is remembered per account (the tab may outlive a session). */
export const ProgramsExplorer: React.FC<ProgramsExplorerProps> = (props) => (
  <AccountScope>{(userId) => <ProgramsExplorerInner {...props} userId={userId} />}</AccountScope>
);
