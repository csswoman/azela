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
  /** Removes a log saved from this screen (used by "Editar"). */
  onUndoLog?: (id: string) => Promise<boolean>;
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
          <Icon name="barbell" size={22} weight="duotone" />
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
          <span className="material-symbols-outlined text-[16px]">fullscreen</span>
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
      <span className="relative block overflow-hidden aspect-[2/1] max-sm:aspect-square max-sm:w-28 max-sm:shrink-0 bg-black">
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
            <Icon name="barbell" size={28} weight="duotone" />
          </span>
        )}
        <span className="absolute top-2 left-2 size-7 rounded-full bg-background/90 text-foreground text-xs font-bold flex items-center justify-center tabular-nums shadow-sm">{index + 1}</span>
        <span aria-hidden className="absolute bottom-2 right-2 size-7 rounded-full max-sm:hidden bg-black/60 text-white flex items-center justify-center">
          <span className="material-symbols-outlined text-lg">open_in_full</span>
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

interface SetRow { reps: string; weight: string }
interface ParsedSet { reps: number | null; weight: number | null }
const toNum = (v: string): number | null => {
  const t = v.trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const fmtClock = (total: number) => {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
const logInputClass = 'w-full min-h-11 rounded-lg border border-border bg-card px-2.5 text-sm text-foreground tabular-nums placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary';
interface ExerciseLogPanelProps {
  exercise: ExerciseItem;
  sessionActive: boolean;
  saved: boolean;
  canLog: boolean;
  lastSets: { reps: number | null; weight: number | null }[] | null;
  onSave: (rows: ParsedSet[]) => Promise<boolean>;
  onUndo: () => Promise<boolean>;
}
const ExerciseLogPanel: React.FC<ExerciseLogPanelProps> = ({ exercise, sessionActive, saved, canLog, lastSets, onSave, onUndo }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [expanded, setExpanded] = useState(false);
  const [rows, setRows] = useState<SetRow[]>(() =>
    Array.from({ length: Math.min(Math.max(exercise.sets || 3, 1), 10) }, () => ({ reps: '', weight: '' })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = canLog && (expanded || (sessionActive && !saved));
  // Typing in the first set carries over to the empty (or still copied) sets below it.
  const update = (i: number, key: keyof SetRow, value: string) =>
    setRows((r) => {
      const prevFirst = r[0]?.[key] ?? '';
      return r.map((row, idx) => {
        if (idx === i) return { ...row, [key]: value };
        if (i === 0 && idx > 0 && (row[key] === '' || row[key] === prevFirst)) return { ...row, [key]: value };
        return row;
      });
    });
  // "Editar" removes the saved log and reopens the same numbers, so editing never leaves a duplicate.
  const edit = async () => {
    setError(null);
    const ok = await onUndo();
    if (ok) setExpanded(true);
    else setError(isEn ? 'Could not undo log. Try again.' : 'No se pudo deshacer el registro. Inténtalo de nuevo.');
  };
  const useLast = () => {
    if (!lastSets) return;
    setRows(lastSets.slice(0, 10).map((l) => ({ reps: l.reps != null ? String(l.reps) : '', weight: l.weight != null ? String(l.weight) : '' })));
  };
  const lastLabel = lastSets
    ? lastSets.map((l) => `${l.reps ?? '–'}${l.weight != null ? ` × ${l.weight} kg` : ''}`).join(' · ')
    : null;
  const submit = async () => {
    const parsed = rows
      .map((r) => ({ reps: toNum(r.reps), weight: toNum(r.weight) }))
      .filter((r) => r.reps != null || r.weight != null);
    if (parsed.length === 0) return setError(isEn ? 'Enter reps or weight for at least one set.' : 'Anota las repeticiones o el peso de al menos una serie.');
    setError(null);
    setSaving(true);
    const ok = await onSave(parsed);
    setSaving(false);
    if (ok) {
      setExpanded(false);
    } else {
      setError(isEn ? 'Could not save. Sign in and try again.' : 'No se pudo guardar. Inicia sesión e inténtalo de nuevo.');
    }
  };
  return (
    <div className="flex flex-col gap-3 pt-3 border-t border-border/50 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground flex items-center gap-1.5 text-sm font-semibold">
          <span aria-hidden className="material-symbols-outlined text-base text-sun">hourglass_empty</span>
          {isEn ? 'Rest' : 'Descanso'} {exercise.restSeconds}s
        </span>
        {canLog && (
          <div className="flex items-center gap-2">
            {saved ? (
              <>
                <span className="inline-flex items-center gap-1 text-sm font-semibold text-leaf">
                  <span aria-hidden className="material-symbols-outlined text-lg">check_circle</span>
                  {isEn ? 'Saved' : 'Guardado'}
                </span>
                <button
                  type="button"
                  onClick={edit}
                  className="min-h-11 px-3.5 rounded-xl bg-secondary hover:bg-accent text-foreground text-sm font-semibold flex items-center gap-1.5 transition-colors border border-border cursor-pointer"
                >
                  <span aria-hidden className="material-symbols-outlined text-lg">edit</span>
                  {isEn ? 'Edit' : 'Editar'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={open}
                className="min-h-11 px-3.5 rounded-xl bg-secondary hover:bg-accent text-foreground text-sm font-semibold flex items-center gap-1.5 transition-colors border border-border cursor-pointer"
              >
                <span aria-hidden className="material-symbols-outlined text-lg">{open ? 'expand_less' : 'edit_note'}</span>
                {open ? (isEn ? 'Close' : 'Cerrar') : (isEn ? 'Log sets' : 'Registrar series')}
              </button>
            )}
          </div>
        )}
      </div>
      {!open && error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {open && (
        <div className="flex flex-col gap-2.5 rounded-xl bg-secondary/40 border border-border/60 p-3">
          {lastLabel && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-muted-foreground tabular-nums">{isEn ? 'Last time:' : 'Última vez:'} <span className="font-semibold text-foreground">{lastLabel}</span></p>
              <button type="button" onClick={useLast} className="min-h-9 px-2.5 font-semibold text-primary hover:underline cursor-pointer">{isEn ? 'Use these values' : 'Usar estos valores'}</button>
            </div>
          )}
          <div className="grid grid-cols-[3.5rem_1fr_1fr] gap-2 text-xs font-semibold text-muted-foreground px-0.5">
            <span>{isEn ? 'Set' : 'Serie'}</span>
            <span>{isEn ? 'Reps' : 'Repeticiones'}</span>
            <span>{isEn ? 'Weight (kg)' : 'Peso (kg)'}</span>
          </div>
          {rows.map((row, i) => (
            <div key={i} className="grid grid-cols-[3.5rem_1fr_1fr] gap-2 items-center">
              <span className="text-sm font-bold text-foreground tabular-nums px-0.5">{i + 1}</span>
              <input
                className={logInputClass}
                inputMode="numeric"
                aria-label={isEn ? `Reps for set ${i + 1}` : `Repeticiones de la serie ${i + 1}`}
                placeholder={exercise.reps}
                value={row.reps}
                onChange={(e) => update(i, 'reps', e.target.value)}
              />
              <input
                className={logInputClass}
                inputMode="decimal"
                aria-label={isEn ? `Weight for set ${i + 1} in kg` : `Peso de la serie ${i + 1} en kilos`}
                placeholder="0"
                value={row.weight}
                onChange={(e) => update(i, 'weight', e.target.value)}
              />
            </div>
          ))}
          {error && <p role="alert" className="text-xs font-semibold text-destructive">{error}</p>}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setRows((r) => (r.length < 10 ? [...r, { reps: '', weight: '' }] : r))}
              disabled={rows.length >= 10}
              className="min-h-11 px-3 rounded-lg text-sm font-semibold text-primary hover:underline disabled:opacity-40 flex items-center gap-1 cursor-pointer"
            >
              <span aria-hidden className="material-symbols-outlined text-lg">add</span>
              {isEn ? 'Add set' : 'Añadir serie'}
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="min-h-11 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save exercise' : 'Guardar ejercicio')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const ProgramsExplorerInner: React.FC<ProgramsExplorerProps & { userId: string | null }> = ({ onLogWorkout, onUndoLog, onFinishSession, getLastSets, phaseKey, onAddToRoutine, userId }) => {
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
  const [session, setSession] = useState<{ label: string; startedAt: number; sessionId: string } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(() => new Set());
  const [confirmFinish, setConfirmFinish] = useState<null | 'empty' | 'partial' | 'ready'>(null);
  const [finishMinutes, setFinishMinutes] = useState('');
  const [finishNote, setFinishNote] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});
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
          setSavedKeys(new Set(Array.isArray(d.savedKeys) ? d.savedKeys : []));
          setSavedIds(d.savedIds && typeof d.savedIds === 'object' ? d.savedIds : {});
          setCurrentIdx(Number(d.currentIdx) || 0);
          setSession({ label: String(d.label ?? ''), startedAt: d.startedAt, sessionId: typeof d.sessionId === 'string' ? d.sessionId : crypto.randomUUID() });
          setElapsed(Math.floor((Date.now() - d.startedAt) / 1000));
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
        savedKeys: Array.from(savedKeys),
        savedIds,
      }));
    } catch {
      /* ignore */
    }
  }, [hydrated, session, activeCategory, selectedProgramId, selectedRoutineIndex, currentIdx, savedKeys, savedIds]);
  React.useEffect(() => {
    if (!session) return;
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
  const exerciseKey = (ex: ExerciseItem, idx: number) => `${activeProgram?.id}:${activeRoutine?.id}:${ex.id || idx}`;
  const handleSaveExercise = async (ex: ExerciseItem, idx: number, rows: ParsedSet[]): Promise<boolean> => {
    if (!onLogWorkout || !activeProgram || !activeRoutine || !session) return false;
    const name = programExerciseDisplayName(ex, language);
    const weights = rows.map((r) => r.weight).filter((w): w is number => w != null);
    const detail = rows
      .map((r) => `${r.reps ?? '–'}${r.weight != null ? ` × ${r.weight} kg` : ''}`)
      .join(' · ');
    const programName = programDisplayName(activeProgram, language);
    const label = routineLabel(activeRoutine, activeProgram.routines, language);
    const id = await onLogWorkout({
      exercise: name.slice(0, 80),
      sets: rows.length,
      weightKg: weights.length ? Math.max(...weights) : null,
      durationMinutes: null,
      notes: `${detail} — ${programName}, ${label}`.slice(0, 300),
      source: 'program',
      refId: activeRoutine.id,
      refName: `${programName} · ${label}`,
      sessionId: session.sessionId,
      setDetails: rows,
    });
    if (!id) return false;
    const key = exerciseKey(ex, idx);
    setSavedKeys((prev) => new Set(prev).add(key));
    setSavedIds((prev) => ({ ...prev, [key]: id }));
    setCurrentIdx((cur) => (cur === idx ? Math.min(idx + 1, activeRoutine.exercises.length - 1) : cur));
    flash(isEn ? `"${name}" saved to your journal.` : `"${name}" guardado en tu diario.`);
    return true;
  };
  const handleUndoExercise = async (ex: ExerciseItem, idx: number): Promise<boolean> => {
    const key = exerciseKey(ex, idx);
    const id = savedIds[key];
    if (!id || !onUndoLog) return false;
    const ok = await onUndoLog(id);
    if (!ok) return false;
    setSavedKeys((prev) => { const n = new Set(prev); n.delete(key); return n; });
    setSavedIds((prev) => { const n = { ...prev }; delete n[key]; return n; });
    setCurrentIdx(idx);
    flash(isEn ? 'Log removed. Correct numbers and save again.' : 'Registro eliminado. Corrige los números y guarda de nuevo.');
    return true;
  };
  const startSession = () => {
    if (!activeProgram || !activeRoutine) return;
    setSavedKeys(new Set());
    setElapsed(0);
    setCurrentIdx(0);
    const pName = programDisplayName(activeProgram, language);
    const rName = routineLabel(activeRoutine, activeProgram.routines, language);
    setSession({ label: `${pName}: ${rName}`, startedAt: Date.now(), sessionId: crypto.randomUUID() });
    setPlayerOpen(true);
  };
  const savedInRoutine = activeRoutine ? activeRoutine.exercises.filter((ex, i) => savedKeys.has(exerciseKey(ex, i))).length : 0;
  const endSession = () => {
    setSession(null);
    setPlayerOpen(false);
    setSavedKeys(new Set());
    setSavedIds({});
    setConfirmFinish(null);
    setFinishNote(null);
    setCurrentIdx(0);
  };
  const commitFinish = () => {
    if (!session) return;
    const typed = Math.round(Number(finishMinutes.replace(',', '.')));
    const minutes = Number.isFinite(typed) && typed >= 1 ? Math.min(typed, 300) : 1;
    onFinishSession?.({ sessionId: session.sessionId, refId: activeRoutine?.id ?? '', label: session.label, durationMinutes: minutes, exercisesLogged: savedKeys.size });
    flash(isEn ? `Session saved: ${minutes} min.` : `Sesión guardada: ${minutes} min.`);
    endSession();
  };
  const exitWithoutCredit = () => {
    if (onLogWorkout) flash(isEn ? 'Session closed without saving: does not count toward your streak or minutes.' : 'Sesión cerrada sin registrar: no suma a tu racha ni a tus minutos.');
    endSession();
  };
  // A session only counts when something was logged, and its length is confirmed (and capped) before saving.
  const requestFinish = () => {
    if (!session || !activeRoutine) return;
    if (!onLogWorkout) return endSession();
    const raw = Math.max(1, Math.round((Date.now() - session.startedAt) / 60000));
    const cap = Math.ceil((activeRoutine.estimatedMinutes || 30) * 1.5);
    setFinishMinutes(String(Math.min(raw, cap)));
    setFinishNote(raw > cap ? (isEn ? `Timer marked ${raw} min. Capped to ${cap}: adjust if needed.` : `El cronómetro marcó ${raw} min. Lo ajustamos a ${cap}: corrígelo si hace falta.`) : null);
    if (savedInRoutine === 0) return setConfirmFinish('empty');
    setConfirmFinish(savedInRoutine * 2 < activeRoutine.exercises.length ? 'partial' : 'ready');
  };
  const renderExerciseDetail = (ex: ExerciseItem, idx: number) => (
                    <div
                      key={ex.id || idx}
                      className="bg-background rounded-2xl border border-border overflow-hidden shadow-xs hover:border-primary/40 transition-all flex flex-col md:flex-row"
                    >
                      {/* Video Player Box */}
                      <div className="w-full md:w-56 h-48 md:h-auto bg-black relative shrink-0 flex items-center justify-center overflow-hidden">
                        <ExerciseVideoPlayer
                          exercise={ex}
                          onExpand={ex.videoUrl ? () => setVideoModalExercise(ex) : undefined}
                        />
                      </div>

                      {/* Exercise Details */}
                      <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-base sm:text-lg font-bold text-foreground leading-snug">
                                {programExerciseDisplayName(ex, language)}
                              </h4>
                            </div>

                            {/* Sets x Reps Pill */}
                            <div className="bg-primary/10 border border-primary/20 text-primary px-4 py-2 rounded-xl text-base font-bold text-center shrink-0 tabular-nums">
                              {ex.sets} {isEn ? 'sets' : 'series'} × {ex.reps}
                            </div>
                          </div>

                          {/* Notes & Form Tips */}
                          <div className="mt-2.5 flex flex-col gap-1.5 text-sm">
                            {ex.notes && (
                              <p className="text-muted-foreground leading-relaxed">
                                <strong>{isEn ? 'Execution:' : 'Ejecución:'}</strong> {ex.notes}
                              </p>
                            )}
                            {ex.formTip && (
                              <p className="text-leaf leading-relaxed bg-leaf/5 p-2 rounded-lg border border-leaf/15">
                                <span aria-hidden className="material-symbols-outlined text-base align-text-bottom mr-1">lightbulb</span><strong>{isEn ? 'Form tip:' : 'Consejo de postura:'}</strong> {ex.formTip}
                              </p>
                            )}
                          </div>
                        </div>

                        <ExerciseLogPanel
                          key={exerciseKey(ex, idx)}
                          exercise={ex}
                          sessionActive={!!session}
                          saved={savedKeys.has(exerciseKey(ex, idx))}
                          canLog={!!onLogWorkout}
                          lastSets={getLastSets ? getLastSets(programExerciseDisplayName(ex, language).slice(0, 80)) : null}
                          onSave={(rows) => handleSaveExercise(ex, idx, rows)}
                          onUndo={() => handleUndoExercise(ex, idx)}
                        />
                      </div>
                    </div>
  );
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
            className={`min-h-11 px-3 bg-card border border-border rounded-xl text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary ${currentProgramList.length > 8 ? 'w-[8.5rem] shrink-0' : 'w-full'}`}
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
                      <span className="material-symbols-outlined text-xl">{programIcon(program.id)}</span>
                    </span>
                    <span className="min-w-0 flex-1 flex flex-col gap-1">
                      <span className="font-bold text-sm text-foreground leading-snug line-clamp-2">{programDisplayName(program, language)}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">
                        <span className="capitalize">{formatDifficulty(program.difficulty, isEn)}</span>
                        <span aria-hidden>·</span>
                        <span className="whitespace-nowrap">{program.durationWeeks} {isEn ? 'wks' : 'sem'}</span>
                      </span>
                    </span>
                    <span aria-hidden className="material-symbols-outlined text-xl text-muted-foreground lg:hidden">chevron_right</span>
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
                <span aria-hidden className="material-symbols-outlined text-xl">arrow_back</span>
                {isEn ? 'All programs' : 'Todos los programas'}
              </button>
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
                <span aria-hidden className={`size-9 xl:size-11 rounded-lg flex items-center justify-center shrink-0 ${difficultyStyle(activeProgram.difficulty).tile}`}>
                  <span className="material-symbols-outlined text-xl">{programIcon(activeProgram.id)}</span>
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
                            aria-label={isEn ? 'Save to my routines' : 'Guardar en mis rutinas'}
                            aria-expanded={isGuest ? savePanelOpen : undefined}
                            title={isEn ? 'Save' : 'Guardar'}
                            className="size-11 rounded-xl border border-border bg-card text-foreground flex items-center justify-center hover:border-primary/50 transition-colors cursor-pointer"
                          >
                            <span aria-hidden className="material-symbols-outlined text-xl">bookmark_add</span>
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
                        <span aria-hidden className="material-symbols-outlined text-xl">{session ? 'resume' : 'play_arrow'}</span>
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
        <div role="dialog" aria-modal="true" aria-label={isEn ? `Session: ${session.label}` : `Sesión: ${session.label}`} className="fixed inset-0 z-50 bg-background overflow-y-auto">
          <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border">
            <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPlayerOpen(false)}
                aria-label={isEn ? 'Back to catalog (session stays in progress)' : 'Volver al catálogo (la sesión sigue en curso)'}
                className="size-11 rounded-full bg-secondary text-foreground flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span aria-hidden className="material-symbols-outlined text-xl">arrow_back</span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-muted-foreground truncate">{activeProgram.name}</p>
                <h2 className="text-base font-bold text-foreground truncate">{routineLabel(activeRoutine, activeProgram.routines)}</h2>
              </div>
              <span aria-hidden className="text-xl font-bold text-phase tabular-nums">{fmtClock(elapsed)}</span>
            </div>
          </div>
          <div className="max-w-3xl mx-auto px-4 py-5 flex flex-col gap-5 pb-16">
                  {(
                    <div className="rounded-xl border border-phase/30 bg-phase-soft p-4 flex flex-col gap-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-4">
                          {/* The clock is decorative: a live region ticking every second would flood screen readers. */}
                          <span aria-hidden className="text-2xl font-bold text-phase tabular-nums">{fmtClock(elapsed)}</span>
                          <div className="text-sm">
                            <p className="font-semibold text-foreground">{isEn ? `Exercise ${currentIdx + 1} of ${activeRoutine.exercises.length}` : `Ejercicio ${currentIdx + 1} de ${activeRoutine.exercises.length}`}</p>
                            <p role="status" className="text-xs text-muted-foreground tabular-nums">
                              {onLogWorkout
                                ? (isEn ? `${savedInRoutine} of ${activeRoutine.exercises.length} exercises saved` : `${savedInRoutine} de ${activeRoutine.exercises.length} ejercicios guardados`)
                                : (isEn ? 'Create an account to log sets.' : 'Crea una cuenta para registrar tus series.')}
                            </p>
                          </div>
                        </div>
                        {!confirmFinish && (
                          <button
                            type="button"
                            onClick={requestFinish}
                            className="min-h-11 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-bold flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors cursor-pointer"
                          >
                            <span aria-hidden className="material-symbols-outlined text-lg">flag</span>
                            {onLogWorkout ? (isEn ? 'Finish session' : 'Finalizar sesión') : (isEn ? 'Exit guide' : 'Salir de la guía')}
                          </button>
                        )}
                      </div>
                      {confirmFinish && (
                        <div role="alert" className="flex flex-col gap-3 border-t border-phase/20 pt-3">
                          <p className="text-sm text-foreground text-pretty">
                            {confirmFinish === 'empty'
                              ? (isEn ? 'You haven’t saved any exercises. If you exit now, this session won’t count toward your streak or minutes.' : 'No has guardado ningún ejercicio. Si sales ahora, la sesión no suma a tu racha ni a tus minutos.')
                              : confirmFinish === 'partial'
                                ? (isEn ? `You saved ${savedInRoutine} of ${activeRoutine.exercises.length} exercises. The session will be recorded with the ones you saved.` : `Guardaste ${savedInRoutine} de ${activeRoutine.exercises.length} ejercicios. Se registrará la sesión con los que guardaste.`)
                                : (isEn ? 'Confirm how long the session lasted before saving.' : 'Confirma cuánto duró la sesión antes de guardarla.')}
                          </p>
                          {confirmFinish !== 'empty' && (
                            <div className="flex flex-col gap-1.5">
                              <label className="flex items-center gap-3 text-sm font-semibold text-foreground">
                                {isEn ? 'Minutes' : 'Minutos'}
                                <input
                                  inputMode="numeric"
                                  value={finishMinutes}
                                  onChange={(e) => setFinishMinutes(e.target.value)}
                                  className="w-24 min-h-11 rounded-xl border border-border bg-card px-3 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-primary"
                                />
                              </label>
                              {finishNote && <p className="text-xs text-muted-foreground">{finishNote}</p>}
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmFinish(null)}
                              className="min-h-11 px-4 rounded-xl border border-border bg-card text-sm font-semibold hover:border-primary/50 cursor-pointer"
                            >
                              {isEn ? 'Keep training' : 'Seguir entrenando'}
                            </button>
                            <button
                              type="button"
                              onClick={confirmFinish === 'empty' ? exitWithoutCredit : commitFinish}
                              className="min-h-11 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 cursor-pointer"
                            >
                              {confirmFinish === 'empty' ? (isEn ? 'Exit without saving' : 'Salir sin registrar') : (isEn ? 'Save session' : 'Guardar sesión')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
              {activeRoutine.exercises[currentIdx] && (
                <div className="flex flex-col gap-4">
                  <ol className="flex gap-2 overflow-x-auto pb-1" aria-label={isEn ? 'Routine progress' : 'Progreso de la rutina'}>
                    {activeRoutine.exercises.map((ex, idx) => {
                      const done = savedKeys.has(exerciseKey(ex, idx));
                      const current = idx === currentIdx;
                      return (
                        <li key={ex.id || idx} className="shrink-0">
                          <button
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            aria-current={current ? 'step' : undefined}
                            aria-label={`${isEn ? 'Exercise' : 'Ejercicio'} ${idx + 1}: ${programExerciseDisplayName(ex, language)}${done ? (isEn ? ', saved' : ', guardado') : ''}`}
                            className={`size-11 rounded-full text-sm font-bold flex items-center justify-center border transition-all cursor-pointer tabular-nums ${
                              current
                                ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                                : done
                                  ? 'bg-leaf-soft text-leaf border-leaf/30'
                                  : 'bg-secondary text-muted-foreground border-border hover:text-foreground'
                            }`}
                          >
                            {done && !current ? <span aria-hidden className="material-symbols-outlined text-lg">check</span> : idx + 1}
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                  {renderExerciseDetail(activeRoutine.exercises[currentIdx], currentIdx)}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      disabled={currentIdx === 0}
                      className="min-h-11 px-4 rounded-xl border border-border bg-card text-sm font-semibold flex items-center gap-1.5 disabled:opacity-40 hover:border-primary/50 transition-colors cursor-pointer"
                    >
                      <span aria-hidden className="material-symbols-outlined text-lg">arrow_back</span>
                      {isEn ? 'Previous' : 'Anterior'}
                    </button>
                    {currentIdx < activeRoutine.exercises.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentIdx((i) => Math.min(activeRoutine.exercises.length - 1, i + 1))}
                        className="min-h-11 px-4 rounded-xl border border-border bg-card text-sm font-semibold flex items-center gap-1.5 hover:border-primary/50 transition-colors cursor-pointer"
                      >
                        {isEn ? 'Next' : 'Siguiente'}
                        <span aria-hidden className="material-symbols-outlined text-lg">arrow_forward</span>
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{isEn ? 'Last exercise: finish the session.' : 'Último ejercicio: finaliza la sesión.'}</span>
                    )}
                  </div>
                </div>
              )}
          </div>
        </div>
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
                <span className="material-symbols-outlined text-[20px]">close</span>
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
                <span aria-hidden className="material-symbols-outlined text-base align-text-bottom mr-1">lightbulb</span><strong>{isEn ? 'Form tip:' : 'Consejo biomecánico:'}</strong> {videoModalExercise.formTip}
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
                  <span aria-hidden className="material-symbols-outlined text-lg">playlist_add</span>
                  {isEn ? 'Add to my routine' : 'Agregar a mi rutina'}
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
