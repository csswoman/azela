'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { readRoutineDraft, writeRoutineDraft } from './routineDraft';
import { removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';
import type { Exercise, Routine } from '@/types/exercises';
import { daysPatch, routineDays } from '@/lib/exercise/routineDays';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import {
  GOAL_PLANS,
  loadUnitNote,
  prescribe,
  type Prescription,
  type TrainingGoal,
} from '@/lib/exercise/prescription';
import {
  formatBodyPartLocalized,
  formatEquipmentLocalized,
  getExercisesByIds,
  listBodyParts,
  listEquipment,
  loadExercisesDataset,
  queryExercises,
} from '@/services/exercisesService';
import phaseData from '@/data/phaseExercises.json';
import { effortPhaseFallback, type Effort } from '@/lib/exercise/weeklyActivity';
import { resolvePhaseTabWhy } from '../phaseTabCopy';
import { useLanguage } from '@/i18n/LanguageContext';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';

export const WEEKDAYS_ES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const WEEKDAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAY_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const WEEKDAY_SHORT_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PAGE = 24;

type TestSet = { weight: number; reps: number };

const GOAL_COPY_ES: Record<TrainingGoal, { label: string; short: string; progression: string }> = {
  start: {
    label: 'Empezar suave',
    short: 'Aprende técnica con peso ligero y progresa a tu propio ritmo.',
    progression: 'Al completar todas las series con 15 reps y buena técnica, sube un poco de peso y vuelve a 12 reps.',
  },
  maintain: {
    label: 'Fuerza y tono',
    short: 'Conserva fuerza y masa muscular con esfuerzo moderado.',
    progression: 'Mantén el peso; si 12 reps se sienten fáciles en 2 sesiones consecutivas, sube un escalón.',
  },
  hypertrophy: {
    label: 'Desarrollo muscular',
    short: 'Mayor volumen y carga para ganar fuerza y definición.',
    progression: 'Al alcanzar 12 reps en todas las series, aumenta el peso y vuelve a 8 reps.',
  },
};

const GOAL_COPY_EN: Record<TrainingGoal, { label: string; short: string; progression: string }> = {
  start: {
    label: 'Start gentle',
    short: 'Learn technique with light weight and build up gradually.',
    progression: 'When you complete all sets with 15 reps with good form, increase weight slightly and drop back to 12 reps.',
  },
  maintain: {
    label: 'Strength & tone',
    short: 'Preserve strength and muscle tone with moderate effort.',
    progression: 'Keep the weight steady; if 12 reps feel easy across 2 sessions, bump up by one step.',
  },
  hypertrophy: {
    label: 'Muscle building',
    short: 'Higher volume and load to build muscle definition and strength.',
    progression: 'When you hit 12 reps across all sets, increase weight and drop back to 8 reps.',
  },
};

const MACRO_ZONES = [
  { id: 'all', labelEs: 'Todos', labelEn: 'All', icon: 'grid_view' },
  { id: 'upper', labelEs: 'Tren superior', labelEn: 'Upper body', icon: 'fitness_center', parts: ['back', 'chest', 'shoulders', 'upper arms', 'lower arms', 'neck'] },
  { id: 'lower', labelEs: 'Tren inferior', labelEn: 'Lower body', icon: 'directions_walk', parts: ['upper legs', 'lower legs'] },
  { id: 'core', labelEs: 'Core y cardio', labelEn: 'Core & cardio', icon: 'self_improvement', parts: ['waist', 'cardio'] },
] as const;

/** The fields of a prescription that live on the saved exercise. */
const toFields = (p: Prescription): Partial<Exercise> => ({
  sets: p.sets,
  reps: p.reps,
  restSeconds: p.restSeconds,
  weight: p.weight,
});

const formatRest = (s: number, isEn = false) => (s < 60 ? `${s} s` : `${(s / 60).toLocaleString(isEn ? 'en-US' : 'es')} min`);

/**
 * 44×44 exercise thumbnail that enlarges into a fixed floating preview on hover/focus
 * so scroll containers (`overflow-y-auto`) never clip it and row layout never shifts.
 */
const ExerciseHoverThumb: React.FC<{ gifUrl?: string; name: string }> = ({ gifUrl, name }) => {
  const [failed, setFailed] = useState(false);
  const [previewPos, setPreviewPos] = useState<{ top: number; left: number } | null>(null);

  const showPreview = (el: HTMLElement) => {
    if (!gifUrl || failed || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const boxW = 192;
    const boxH = 220;
    const gap = 10;
    const preferRight = rect.right + gap + boxW <= window.innerWidth - 12;
    const left = preferRight
      ? rect.right + gap
      : Math.max(12, rect.left - boxW - gap);
    const top = Math.min(
      Math.max(12, rect.top - 24),
      window.innerHeight - boxH - 12,
    );
    setPreviewPos({ top, left });
  };

  return (
    <div
      tabIndex={gifUrl && !failed ? 0 : undefined}
      onMouseEnter={(ev) => showPreview(ev.currentTarget)}
      onMouseLeave={() => setPreviewPos(null)}
      onFocus={(ev) => showPreview(ev.currentTarget)}
      onBlur={() => setPreviewPos(null)}
      className="size-11 rounded-xl border border-border bg-white overflow-hidden shrink-0 flex items-center justify-center cursor-zoom-in focus-visible:outline-2 focus-visible:outline-primary"
    >
      {gifUrl && !failed ? (
        <img
          src={gifUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-full object-contain dark:brightness-90"
        />
      ) : (
        <span aria-hidden className="material-symbols-outlined text-muted-foreground !text-xl">fitness_center</span>
      )}
      {previewPos && gifUrl && !failed && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          style={{ top: previewPos.top, left: previewPos.left }}
          className="fixed z-[80] w-48 rounded-2xl border border-border-separator bg-card p-2 pointer-events-none"
        >
          <div className="aspect-square w-full rounded-xl bg-white overflow-hidden flex items-center justify-center">
            <img src={gifUrl} alt="" referrerPolicy="no-referrer" className="size-full object-contain dark:brightness-90" />
          </div>
          <p className="mt-1.5 text-xs font-semibold text-foreground leading-snug line-clamp-2 text-center">{name}</p>
        </div>,
        document.body,
      )}
    </div>
  );
};

interface Props {
  phaseKey: string;
  effort?: Effort;
  hasEnergy?: boolean;
  onSaved: () => void;
  onOpenCalculator?: () => void;
  /** A saved routine being edited; saving updates it instead of creating a new one. */
  editing?: Routine | null;
  onCancelEdit?: () => void;
}

const RoutineBuilderInner: React.FC<Props & { userId: string | null }> = ({ phaseKey, effort = 'moderate', hasEnergy = false, onSaved, onOpenCalculator, editing, onCancelEdit, userId }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const bodyPartLabel = (bp: string) => formatBodyPartLocalized(bp, language);
  const equipmentLabel = (eq: string) => formatEquipmentLocalized(eq, language);

  const [datasetReady, setDatasetReady] = useState(false);
  useEffect(() => {
    let active = true;
    loadExercisesDataset().then(() => { if (active) setDatasetReady(true); });
    return () => { active = false; };
  }, []);

  const bodyParts = useMemo(() => listBodyParts(), [datasetReady]);
  const equipments = useMemo(() => listEquipment(), [datasetReady]);

  const [macroZone, setMacroZone] = useState<string>('all');
  const [bodyPart, setBodyPart] = useState('');
  const [equipment, setEquipment] = useState('body weight');
  const [text, setText] = useState('');
  const [shown, setShown] = useState(PAGE);

  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [goal, setGoal] = useState<TrainingGoal>('start');
  const [testSets, setTestSets] = useState<Record<string, TestSet>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);

  // Keep the draft across reloads. Restore after mount (SSR-safe) and only then start saving.
  const [draftLoaded, setDraftLoaded] = useState(false);
  useEffect(() => {
    try {
      removeLegacyGlobalKeys();
      const d = readRoutineDraft(userId);
      if (d) {
        if (Array.isArray(d.selected)) setSelected(d.selected);
        if (typeof d.name === 'string') setName(d.name);
        if (typeof d.goal === 'string' && d.goal in GOAL_PLANS) setGoal(d.goal as TrainingGoal);
        if (Array.isArray(d.weekdays)) setWeekdays(d.weekdays.filter((x): x is number => Number.isInteger(x) && x >= 0 && x <= 6));
        else if (typeof d.weekday === 'number') setWeekdays([d.weekday]);
        if (d.testSets && typeof d.testSets === 'object') setTestSets(d.testSets as Record<string, TestSet>);
      }
    } catch { /* corrupt draft: start empty */ }
    setDraftLoaded(true);
  }, []);

  // Load the routine to edit (after the draft effect, so it wins); leaving edit mode clears the form.
  const editingId0 = editing?.id ?? null;
  const wasEditing = React.useRef(false);
  useEffect(() => {
    if (editing) {
      wasEditing.current = true;
      setName(editing.name);
      setSelected(editing.exercises);
      setWeekdays(routineDays(editing));
      setTestSets({});
      setEditingId(null);
      setMessage(null);
    } else if (wasEditing.current) {
      wasEditing.current = false;
      setName(''); setSelected([]); setWeekdays([]); setTestSets({});
    }
  }, [editingId0]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!draftLoaded || editing) return;
    const timer = setTimeout(() => {
      try {
        writeRoutineDraft(userId, selected.length === 0 && !name ? null : { selected, name, goal, testSets, weekdays });
      } catch { /* storage full or blocked */ }
    }, 300);
    return () => clearTimeout(timer);
  }, [draftLoaded, selected, name, goal, testSets, weekdays, userId]);

  const effectiveBodyPart = useMemo(() => {
    if (bodyPart) return bodyPart;
    if (macroZone === 'all') return undefined;
    const zone = MACRO_ZONES.find((z) => z.id === macroZone);
    return zone && 'parts' in zone ? (zone.parts as unknown as string[]) : undefined;
  }, [bodyPart, macroZone]);

  const { items, total } = useMemo(
    () => queryExercises({ bodyPart: effectiveBodyPart, equipment, text, limit: shown, lang: language }),
    [effectiveBodyPart, equipment, text, shown, language, datasetReady],
  );

  const selectedIds = new Set(selected.map((e) => e.id));
  const groups = Array.from(new Set(selected.map((e) => e.bodyPart)));

  const resetPaging = () => setShown(PAGE);
  const patch = (id: string, change: Partial<Exercise>) =>
    setSelected((prev) => prev.map((e) => (e.id === id ? { ...e, ...change } : e)));
  const suggest = (ex: Exercise, g: TrainingGoal = goal, testSet: TestSet | null = testSets[ex.id] ?? null) =>
    prescribe({ exercise: ex, goal: g, phaseKey, testSet });
  const toggle = (ex: Exercise) =>
    setSelected((prev) =>
      prev.some((e) => e.id === ex.id)
        ? prev.filter((e) => e.id !== ex.id)
        : [...prev, { ...ex, ...toFields(suggest(ex)) }],
    );

  // Switching goal re-plans every exercise; logged sets carry over.
  const changeGoal = (g: TrainingGoal) => {
    setGoal(g);
    setSelected((prev) => prev.map((e) => ({ ...e, ...toFields(suggest(e, g)) })));
  };

  const applyTestSet = (ex: Exercise, testSet: TestSet | null) => {
    setTestSets((prev) => {
      const next = { ...prev };
      if (testSet) next[ex.id] = testSet;
      else delete next[ex.id];
      return next;
    });
    patch(ex.id, toFields(suggest(ex, goal, testSet)));
  };

  const effectivePhaseKey = phaseKey || effortPhaseFallback(effort);
  const loadPhaseTemplate = () => {
    if (selected.length > 0 && !window.confirm(isEn ? 'Replace your current exercises with this template?' : '¿Reemplazar tus ejercicios actuales con esta plantilla?')) {
      return;
    }
    try {
      const pData = (phaseData as any)[effectivePhaseKey];
      if (pData?.exerciseIds) {
        const exList = getExercisesByIds(pData.exerciseIds.slice(0, 3));
        if (exList.length > 0) {
          const withSug = exList.map((ex) => ({ ...ex, ...toFields(suggest(ex, goal)) }));
          setSelected(withSug);
          if (!name) {
            setName(
              phaseKey
                ? (isEn ? `${pData.label} Routine` : `Rutina ${pData.label}`)
                : hasEnergy
                  ? (isEn ? 'Energy-based routine' : 'Rutina según tu energía')
                  : (isEn ? 'Suggested routine' : 'Rutina sugerida')
            );
          }
          setMessage(isEn ? 'Template loaded! You can adjust sets, reps, or add more exercises.' : '¡Plantilla cargada! Puedes ajustar series, repeticiones o añadir más ejercicios.');
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const canSave = selected.length > 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setMessage(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setMessage(isEn ? 'Sign in to save your routine.' : 'Inicia sesión para guardar tu rutina.');
        return;
      }
      if (user.id !== userId) return;
      const label = groups.map(bodyPartLabel).join(' + ');
      const row = {
        name: name.trim() || label,
        description: isEn ? `${selected.length} exercises: ${label}.` : `${selected.length} ejercicios: ${label}.`,
        exercises: selected,
        ...daysPatch(weekdays),
        muscle_groups: groups,
      };
      const { error } = editing
        ? await supabase.from('routines').update(row).eq('id', editing.id).eq('user_id', user.id)
        : await supabase.from('routines').insert([{ ...row, user_id: user.id, phase: phaseKey || null }]);
      if (error) throw error;
      setSelected([]);
      setName('');
      setWeekdays([]);
      setTestSets({});
      const dayName = weekdays.length ? dayList(weekdays) : null;
      setMessage(
        editing
          ? (isEn ? 'Routine updated.' : 'Rutina actualizada.')
          : dayName
          ? (isEn ? `Routine saved for ${dayName}! Ready in your weekly plan.` : `¡Rutina guardada para el ${dayName}! Ya está lista en tu plan semanal.`)
          : (isEn ? 'Routine saved! You can assign a day of the week in "My routines".' : '¡Rutina guardada! Puedes asignarle un día de la semana en "Mis rutinas".')
      );
      onSaved();
    } catch (err: any) {
      setMessage((isEn ? 'Could not save: ' : 'No se pudo guardar: ') + (err?.message ?? (isEn ? 'unknown error' : 'error desconocido')));
    } finally {
      setSaving(false);
    }
  };

  const dayList = (days: number[]) => days.map((d) => (isEn ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT_ES)[d].toLowerCase()).join(', ');
  const phaseCopy = resolvePhaseTabWhy({ phaseKey, effort, hasEnergy, lang: language });
  const chip = (active: boolean) => `min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${active ? 'bg-rosa-soft text-vino border-primary/40' : 'bg-secondary text-foreground border-transparent hover:border-border'}`;
  const label = 'text-xs font-bold tracking-wider uppercase text-verde-ink';
  const goalCopy = (isEn ? GOAL_COPY_EN : GOAL_COPY_ES)[goal];
  const weekdayLetters = isEn ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const showSuggested = !text && macroZone === 'all' && !bodyPart;
  const suggested = useMemo(() => {
    const ids = (phaseData as any)[effectivePhaseKey]?.exerciseIds as string[] | undefined;
    return showSuggested && ids ? getExercisesByIds(ids.slice(0, 4)) : [];
  }, [effectivePhaseKey, showSuggested, datasetReady]);
  const move = (i: number, dir: -1 | 1) => setSelected((prev) => {
    const j = i + dir;
    if (j < 0 || j >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const prescription = (e: Exercise) => [e.sets && e.reps ? `${e.sets} × ${e.reps}` : null, e.weight ? `${e.weight} kg` : null, e.restSeconds ? formatRest(e.restSeconds, isEn) : null].filter(Boolean).join(' · ');
  const pickerRow = (ex: Exercise) => {
    const added = selectedIds.has(ex.id);
    const displayName = exerciseDisplayName(ex, language);
    return (
      <li key={ex.id} className="flex items-center gap-3">
        <ExerciseHoverThumb gifUrl={ex.gifUrl} name={displayName} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold truncate">{displayName}</span>
          <span className="block text-xs text-muted-foreground truncate">{bodyPartLabel(ex.bodyPart)} · {equipmentLabel(ex.equipment)}</span>
        </span>
        <button type="button" aria-pressed={added} aria-label={`${added ? (isEn ? 'Remove' : 'Quitar') : (isEn ? 'Add' : 'Añadir')} ${displayName}`} onClick={() => toggle(ex)} className={`size-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors ${added ? 'bg-verde-soft text-verde-ink' : 'bg-primary text-primary-foreground hover:bg-primary-hover'}`}>
          <span aria-hidden className="material-symbols-outlined text-xl">{added ? 'check' : 'add'}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{editing ? (isEn ? 'Edit routine' : 'Editar rutina') : (isEn ? 'New routine' : 'Nueva rutina')}</h2>
        <label className="relative block flex-1 min-w-48">
          <span className="sr-only">{isEn ? 'Routine name' : 'Nombre de la rutina'}</span>
          <span aria-hidden className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground pointer-events-none">edit</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={isEn ? 'Name, e.g. Morning tone' : 'Nombre, por ejemplo Mañana tonificante'} className="w-full min-h-11 rounded-full bg-secondary pl-11 pr-4 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary" />
        </label>
        {editing && (
          <button type="button" onClick={onCancelEdit} className="min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold hover:bg-segmented cursor-pointer">{isEn ? 'Cancel edit' : 'Cancelar edición'}</button>
        )}
        {!editing && (
          <button type="button" onClick={loadPhaseTemplate} title={phaseCopy || undefined} className="min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold hover:bg-segmented cursor-pointer">{isEn ? 'Use template' : 'Usar plantilla'}</button>
        )}
        {onOpenCalculator && (
          <button type="button" onClick={onOpenCalculator} className="inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold hover:bg-segmented cursor-pointer">
            <span aria-hidden className="material-symbols-outlined text-lg text-rosa">calculate</span>
            {isEn ? '1RM Calculator' : 'Calculadora 1RM'}
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-[2fr_3fr] border-t border-border-separator -mx-5 sm:-mx-6">
        {/* Goal, days and summary */}
        <div className="p-5 sm:p-6 flex flex-col gap-6 lg:border-r border-border-separator">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-1">
              <span id="rb-goal-label" className={label}>{isEn ? 'Goal' : 'Objetivo'}</span>
              <InfoTooltip label={isEn ? 'How suggestions are calculated' : 'Cómo se calculan las sugerencias'}>
                {isEn ? (
                  <>
                    <p>Based on your goal, we suggest sets, reps, rest, and weight for each exercise using progressive overload.</p>
                    <p>Starting weight is a conservative estimate. To make it exact, edit an exercise and tap <strong>&ldquo;Calibrate with my set&rdquo;</strong>.</p>
                    <p className="text-muted-foreground">We always leave 2–3 reps in reserve.</p>
                  </>
                ) : (
                  <>
                    <p>Según tu objetivo sugerimos series, repeticiones, descanso y peso para cada ejercicio.</p>
                    <p>El peso inicial es una estimación prudente. Para afinarlo, edita un ejercicio y toca <strong>&ldquo;Ajustar con mi serie&rdquo;</strong>.</p>
                    <p className="text-muted-foreground">Siempre dejamos 2 o 3 repeticiones en reserva.</p>
                  </>
                )}
              </InfoTooltip>
            </div>
            <div role="radiogroup" aria-labelledby="rb-goal-label" className="grid grid-cols-3 gap-2">
              {Object.values(GOAL_PLANS).map((plan) => {
                const active = goal === plan.id;
                return (
                  <button key={plan.id} type="button" role="radio" aria-checked={active} onClick={() => changeGoal(plan.id)} className={`flex flex-col items-center gap-1 rounded-2xl border px-1.5 py-3 text-center transition-colors cursor-pointer ${active ? 'border-primary/40 bg-rosa-soft text-vino' : 'border-transparent bg-secondary text-foreground hover:border-border-separator'}`}>
                    <span aria-hidden className="material-symbols-outlined text-xl">{plan.icon}</span>
                    <span className="text-xs font-semibold leading-tight">{(isEn ? GOAL_COPY_EN : GOAL_COPY_ES)[plan.id].label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{plan.sets} × {plan.reps}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground leading-snug text-pretty">{goalCopy.short} {goalCopy.progression}</p>
          </div>

          <div className="flex flex-col gap-2.5">
            <span id="rb-weekday-label" className={label}>{isEn ? 'Days (optional)' : 'Días (opcional)'}</span>
            <div role="group" aria-labelledby="rb-weekday-label" className="flex flex-wrap gap-2">
              {weekdayLetters.map((letter, idx) => {
                const active = weekdays.includes(idx);
                return (
                  <button key={idx} type="button" aria-pressed={active} aria-label={isEn ? WEEKDAYS_EN[idx] : WEEKDAYS_ES[idx]} onClick={() => setWeekdays((d) => (active ? d.filter((x) => x !== idx) : [...d, idx].sort((a, b) => a - b)))} className={`size-10 rounded-full text-sm font-semibold transition-colors cursor-pointer ${active ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}>
                    {letter}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto rounded-2xl bg-secondary p-4 flex flex-col gap-3">
            <div>
              <p className="text-sm font-semibold tabular-nums">
                {selected.length} {selected.length === 1 ? (isEn ? 'exercise' : 'ejercicio') : (isEn ? 'exercises' : 'ejercicios')} · ~{selected.length * 5} min · {(isEn ? GOAL_COPY_EN : GOAL_COPY_ES)[goal].label}
              </p>
              <p className="text-xs text-muted-foreground">
                {weekdays.length ? (isEn ? `Assigned to ${dayList(weekdays)}` : `Asignada a ${dayList(weekdays)}`) : (isEn ? 'No day assigned' : 'Sin día asignado')}
              </p>
            </div>
            <button type="button" onClick={save} disabled={!canSave} className="min-h-11 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
              {saving ? (isEn ? 'Saving…' : 'Guardando…') : (editing ? (isEn ? 'Save changes' : 'Guardar cambios') : (isEn ? 'Save routine' : 'Guardar rutina'))}
            </button>
            {message && <p role="status" className="text-xs text-muted-foreground text-pretty">{message}</p>}
          </div>
        </div>

        {/* Exercises */}
        <div className="p-5 sm:p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className={label}>{isEn ? 'Exercises' : 'Ejercicios'} ({selected.length})</span>
            <button type="button" aria-expanded={library} onClick={() => setLibrary((v) => !v)} className="inline-flex items-center gap-1 min-h-10 px-3 rounded-full text-sm font-semibold text-vino hover:bg-secondary cursor-pointer transition-colors">
              <span aria-hidden className="material-symbols-outlined text-base">tune</span>
              {library ? (isEn ? 'Hide filters' : 'Ocultar filtros') : (isEn ? 'More filters' : 'Más filtros')}
            </button>
          </div>

          {selected.length === 0 ? (
            <p className="rounded-2xl bg-secondary px-4 py-3 text-xs text-muted-foreground">
              {isEn ? 'Pick exercises below or tap "Use template" to start.' : 'Elige ejercicios abajo o toca "Usar plantilla" para empezar.'}
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {selected.map((e, i) => {
                const displayName = exerciseDisplayName(e, language);
                const isEditing = editingId === e.id;
                return (
                  <li key={e.id} className="rounded-2xl bg-secondary p-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex items-center gap-0.5 shrink-0">
                        <button type="button" aria-label={isEn ? 'Move up' : 'Subir'} disabled={i === 0} onClick={() => move(i, -1)} className="size-10 rounded-full flex items-center justify-center hover:bg-card disabled:opacity-30 cursor-pointer"><span aria-hidden className="material-symbols-outlined text-lg">keyboard_arrow_up</span></button>
                        <button type="button" aria-label={isEn ? 'Move down' : 'Bajar'} disabled={i === selected.length - 1} onClick={() => move(i, 1)} className="size-10 rounded-full flex items-center justify-center hover:bg-card disabled:opacity-30 cursor-pointer"><span aria-hidden className="material-symbols-outlined text-lg">keyboard_arrow_down</span></button>
                      </span>
                      <ExerciseHoverThumb gifUrl={e.gifUrl} name={displayName} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold truncate">{displayName}</span>
                        <span className="block text-xs font-semibold text-vino tabular-nums">{prescription(e)}</span>
                      </span>
                      <button
                        type="button"
                        aria-expanded={isEditing}
                        onClick={() => setEditingId(isEditing ? null : e.id)}
                        className={`inline-flex items-center gap-1 min-h-10 px-3.5 rounded-full text-sm font-semibold cursor-pointer transition-colors ${isEditing ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-segmented'}`}
                      >
                        <span aria-hidden className="material-symbols-outlined text-base">{isEditing ? 'check' : 'edit'}</span>
                        {isEditing ? (isEn ? 'Done' : 'Listo') : (isEn ? 'Edit' : 'Editar')}
                      </button>
                      <button type="button" aria-label={`${isEn ? 'Remove' : 'Quitar'} ${displayName}`} onClick={() => toggle(e)} className="size-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive cursor-pointer shrink-0">
                        <span aria-hidden className="material-symbols-outlined text-lg">close</span>
                      </button>
                    </div>
                    {isEditing && (
                      <div className="mt-2.5">
                        <SelectedExercise exercise={e} suggestion={suggest(e)} testSet={testSets[e.id] ?? null} onPatch={(change) => patch(e.id, change)} onTestSet={(t) => applyTestSet(e, t)} onDone={() => setEditingId(null)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="rounded-2xl border border-border-separator p-3 flex flex-col gap-3">
            <div className="relative">
              <span aria-hidden className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-lg text-muted-foreground pointer-events-none">search</span>
              <input value={text} onChange={(e) => { setText(e.target.value); resetPaging(); }} placeholder={isEn ? 'Search exercise or muscle' : 'Buscar ejercicio o músculo'} className="w-full min-h-11 rounded-full bg-secondary pl-11 pr-4 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary" />
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={isEn ? 'Muscle zone' : 'Zona muscular'}>
              {MACRO_ZONES.map((zone) => (
                <button key={zone.id} type="button" aria-pressed={macroZone === zone.id && !bodyPart} className={chip(macroZone === zone.id && !bodyPart)} onClick={() => { setMacroZone(zone.id); setBodyPart(''); resetPaging(); }}>
                  {isEn ? zone.labelEn : zone.labelEs}
                </button>
              ))}
            </div>
            {library && (
              <div className="flex flex-wrap gap-2">
                <select value={bodyPart} onChange={(e) => { setBodyPart(e.target.value); resetPaging(); }} aria-label={isEn ? 'Specific muscle' : 'Músculo específico'} className="min-h-10 rounded-full bg-secondary px-3 text-sm cursor-pointer">
                  <option value="">{isEn ? 'Any muscle' : 'Cualquier músculo'}</option>
                  {bodyParts.map((bp) => <option key={bp} value={bp}>{bodyPartLabel(bp)}</option>)}
                </select>
                <select value={equipment} onChange={(e) => { setEquipment(e.target.value); resetPaging(); }} aria-label={isEn ? 'Equipment' : 'Equipo'} className="min-h-10 rounded-full bg-secondary px-3 text-sm cursor-pointer">
                  <option value="">{isEn ? 'Any equipment' : 'Cualquier equipo'}</option>
                  {equipments.map((eq) => <option key={eq} value={eq}>{equipmentLabel(eq)}</option>)}
                </select>
              </div>
            )}

            <div className="max-h-96 overflow-y-auto overscroll-contain flex flex-col gap-3 pr-1">
              {suggested.length > 0 && (
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold text-verde-ink">
                    {phaseKey
                      ? (isEn ? 'Suggested for your phase' : 'Sugeridos para tu fase')
                      : hasEnergy
                        ? (isEn ? 'Suggested for today’s energy' : 'Sugeridos según tu energía de hoy')
                        : (isEn ? 'Suggested for today' : 'Sugeridos para hoy')}
                  </p>
                  <ul className="flex flex-col gap-2">{suggested.map(pickerRow)}</ul>
                </div>
              )}
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{isEn ? 'No exercises found with current filters' : 'No encontramos ejercicios con estos filtros'}</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {suggested.length > 0 && <p className="text-xs font-semibold text-muted-foreground">{isEn ? 'All exercises' : 'Todos los ejercicios'} · {total}</p>}
                  <ul className="flex flex-col gap-2">{items.map(pickerRow)}</ul>
                  {items.length < total && (
                    <button type="button" onClick={() => setShown((n) => n + PAGE)} className="self-center min-h-10 px-5 rounded-full bg-secondary text-sm font-semibold cursor-pointer">{isEn ? 'Load more exercises' : 'Cargar más ejercicios'}</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SelectedExerciseProps {
  exercise: Exercise;
  suggestion: Prescription;
  testSet: TestSet | null;
  onPatch: (change: Partial<Exercise>) => void;
  onTestSet: (testSet: TestSet | null) => void;
  onDone?: () => void;
}

const REST_OPTIONS = [30, 60, 90, 120] as const;
const REPS_PRESETS = ['8-10', '10-12', '12-15'] as const;

/** One exercise in the routine: stepper-friendly sets/reps/weight/rest plus the goal-based suggestion. */
const SelectedExercise: React.FC<SelectedExerciseProps> = ({
  exercise: e,
  suggestion,
  testSet,
  onPatch,
  onTestSet,
  onDone,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [calibrating, setCalibrating] = useState(false);
  const [draftWeight, setDraftWeight] = useState(testSet ? String(testSet.weight) : '');
  const [draftReps, setDraftReps] = useState(testSet ? String(testSet.reps) : '');
  const unitNote = loadUnitNote(e);
  const loadable = suggestion.source !== 'none';
  const matchesSuggestion =
    e.sets === suggestion.sets &&
    e.reps === suggestion.reps &&
    e.weight === suggestion.weight &&
    e.restSeconds === suggestion.restSeconds;
  const draftValid = Number(draftWeight) > 0 && Number(draftReps) > 0;
  const setsCount = e.sets ?? suggestion.sets ?? 2;
  const weightStep = loadable ? 1 : 0.5;

  const submitTestSet = () => {
    if (!draftValid) return;
    onTestSet({ weight: Number(draftWeight), reps: Math.min(30, Math.round(Number(draftReps))) });
    setCalibrating(false);
  };

  return (
    <div className="flex flex-col gap-3.5 text-sm text-foreground rounded-xl border border-border-separator bg-card p-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Sets stepper */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{isEn ? 'Sets' : 'Series'}</span>
          <div className="flex items-center justify-between gap-1 rounded-xl bg-secondary p-1 min-h-10">
            <button
              type="button"
              aria-label={isEn ? 'Fewer sets' : 'Menos series'}
              onClick={() => onPatch({ sets: Math.max(1, setsCount - 1) })}
              className="size-8 rounded-lg bg-card flex items-center justify-center cursor-pointer hover:bg-segmented"
            >
              <span aria-hidden className="material-symbols-outlined !text-lg">remove</span>
            </button>
            <span className="text-sm font-semibold tabular-nums">{setsCount}</span>
            <button
              type="button"
              aria-label={isEn ? 'More sets' : 'Más series'}
              onClick={() => onPatch({ sets: Math.min(10, setsCount + 1) })}
              className="size-8 rounded-lg bg-card flex items-center justify-center cursor-pointer hover:bg-segmented"
            >
              <span aria-hidden className="material-symbols-outlined !text-lg">add</span>
            </button>
          </div>
        </div>

        {/* Reps input + quick presets */}
        <div className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            Reps
            <input
              value={e.reps ?? ''}
              onChange={(ev) => onPatch({ reps: ev.target.value })}
              inputMode="text"
              type="text"
              placeholder={isEn ? '10 or 8-12' : '10 o 8-12'}
              className="rounded-xl border border-border bg-secondary px-3 min-h-10 text-sm font-semibold text-foreground tabular-nums w-full focus-visible:outline-2 focus-visible:outline-primary"
            />
          </label>
          <div className="flex gap-1">
            {REPS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onPatch({ reps: preset })}
                className={`flex-1 min-h-7 rounded-lg text-xs font-semibold tabular-nums cursor-pointer transition-colors ${e.reps === preset ? 'bg-rosa-soft text-vino' : 'bg-secondary text-muted-foreground hover:text-foreground'}`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Weight stepper / input */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{isEn ? 'Weight (kg)' : 'Peso (kg)'}</span>
            {e.weight != null && e.weight > 0 && (
              <button
                type="button"
                onClick={() => onPatch({ weight: undefined })}
                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
              >
                {isEn ? 'No weight' : 'Sin peso'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-secondary p-1 min-h-10">
            <button
              type="button"
              aria-label={isEn ? 'Decrease weight' : 'Bajar peso'}
              onClick={() => {
                const next = Math.max(0, (e.weight ?? 0) - weightStep);
                onPatch({ weight: next === 0 ? undefined : next });
              }}
              className="size-8 rounded-lg bg-card flex items-center justify-center shrink-0 cursor-pointer hover:bg-segmented"
            >
              <span aria-hidden className="material-symbols-outlined !text-lg">remove</span>
            </button>
            <input
              aria-label={isEn ? 'Weight in kg' : 'Peso en kg'}
              value={e.weight ?? ''}
              onChange={(ev) => onPatch({ weight: ev.target.value === '' ? undefined : Math.max(0, Number(ev.target.value)) })}
              inputMode="decimal"
              type="number"
              min={0}
              step={0.5}
              placeholder={loadable ? '0' : (isEn ? 'Bodyweight' : 'Sin peso')}
              className="w-full min-w-0 bg-transparent text-center text-sm font-semibold text-foreground tabular-nums focus:outline-none"
            />
            <button
              type="button"
              aria-label={isEn ? 'Increase weight' : 'Subir peso'}
              onClick={() => onPatch({ weight: (e.weight ?? 0) + weightStep })}
              className="size-8 rounded-lg bg-card flex items-center justify-center shrink-0 cursor-pointer hover:bg-segmented"
            >
              <span aria-hidden className="material-symbols-outlined !text-lg">add</span>
            </button>
          </div>
        </div>
      </div>

      {/* Rest selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{isEn ? 'Rest between sets' : 'Descanso entre series'}</span>
        <div role="group" aria-label={isEn ? 'Rest between sets' : 'Descanso entre series'} className="flex flex-wrap gap-1.5">
          {REST_OPTIONS.map((sec) => {
            const active = (e.restSeconds ?? suggestion.restSeconds) === sec;
            return (
              <button
                key={sec}
                type="button"
                aria-pressed={active}
                onClick={() => onPatch({ restSeconds: sec })}
                className={`min-h-8 px-3 rounded-full text-xs font-semibold tabular-nums cursor-pointer transition-colors ${active ? 'bg-rosa-soft text-vino border border-primary/40' : 'bg-secondary text-muted-foreground hover:text-foreground border border-transparent'}`}
              >
                {formatRest(sec, isEn)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Goal-based suggestion */}
      <div className="flex flex-col gap-1 rounded-xl bg-secondary px-3 py-2.5 text-xs text-muted-foreground leading-snug">
        <div className="flex items-start justify-between gap-2">
          <span className="flex items-start gap-1.5">
            <span aria-hidden className="material-symbols-outlined text-base text-primary shrink-0">lightbulb</span>
            <span>
              {isEn ? 'Suggested:' : 'Sugerido:'} <strong className="text-foreground tabular-nums">{suggestion.sets} × {suggestion.reps}</strong>
              {suggestion.weight != null && (
                <>
                  {isEn ? ' with ' : ' con '}
                  <strong className="text-foreground tabular-nums">{suggestion.weight.toLocaleString(isEn ? 'en-US' : 'es')} kg</strong>
                  {unitNote && ` ${unitNote}`}
                </>
              )}
              {` · ${isEn ? 'rest' : 'descanso'} ${formatRest(suggestion.restSeconds, isEn)}`}
            </span>
          </span>
          {!matchesSuggestion && (
            <button
              type="button"
              onClick={() => onPatch(toFields(suggestion))}
              className="shrink-0 font-bold text-primary hover:underline cursor-pointer min-h-8 px-1.5"
            >
              {isEn ? 'Apply' : 'Usar'}
            </button>
          )}
        </div>
        {suggestion.notes.map((n) => {
          const noteText = isEn
            ? n.includes('Fase menstrual')
              ? 'Menstrual phase: −10% load and 1 less set.'
              : n.includes('Fase lútea')
                ? 'Luteal phase: −5% load, prioritize form.'
                : n
            : n;
          return <span key={n}>{noteText}</span>;
        })}

        {/* Personalise the load from a real set */}
        {loadable && !calibrating && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
            {suggestion.source === 'set' && testSet ? (
              <>
                <span>
                  {isEn
                    ? `Calculated from your set of ${testSet.weight} kg × ${testSet.reps} (1RM ≈ ${suggestion.oneRepMax} kg).`
                    : `Calculado con tu serie de ${testSet.weight} kg × ${testSet.reps} (1RM ≈ ${suggestion.oneRepMax} kg).`}
                </span>
                <button type="button" onClick={() => setCalibrating(true)} className="font-bold text-primary hover:underline cursor-pointer">
                  {isEn ? 'Change' : 'Cambiar'}
                </button>
                <button type="button" onClick={() => onTestSet(null)} className="hover:text-foreground underline cursor-pointer">
                  {isEn ? 'Remove' : 'Quitar'}
                </button>
              </>
            ) : (
              <>
                <span>{isEn ? 'Estimated baseline weight.' : 'Peso estimado de partida.'}</span>
                <button
                  type="button"
                  onClick={() => setCalibrating(true)}
                  className="inline-flex items-center gap-0.5 font-bold text-primary hover:underline cursor-pointer"
                >
                  <span aria-hidden className="material-symbols-outlined text-base">calculate</span>
                  {isEn ? 'Calibrate with my set' : 'Ajustar con mi serie'}
                </button>
              </>
            )}
          </div>
        )}

        {loadable && calibrating && (
          <div className="flex flex-col gap-1.5 pt-1 border-t border-border/70 mt-0.5">
            <span>{isEn ? 'What weight did you lift for this exercise and how many reps with solid form?' : '¿Qué peso ya levantaste en este ejercicio y cuántas reps lograste con buena técnica?'}</span>
            <div className="flex items-center gap-1.5">
              <input
                aria-label={isEn ? "Weight lifted in kg" : "Peso levantado en kg"}
                type="number"
                inputMode="decimal"
                min={0}
                step={0.5}
                value={draftWeight}
                onChange={(ev) => setDraftWeight(ev.target.value)}
                onKeyDown={(ev) => ev.key === 'Enter' && submitTestSet()}
                placeholder="kg"
                autoFocus
                className="w-16 rounded-lg border border-border bg-background px-2 min-h-10 text-sm text-foreground tabular-nums"
              />
              <span>kg ×</span>
              <input
                aria-label={isEn ? "Reps completed" : "Repeticiones logradas"}
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={draftReps}
                onChange={(ev) => setDraftReps(ev.target.value)}
                onKeyDown={(ev) => ev.key === 'Enter' && submitTestSet()}
                placeholder="reps"
                className="w-16 rounded-lg border border-border bg-background px-2 min-h-10 text-sm text-foreground tabular-nums"
              />
              <button
                type="button"
                onClick={submitTestSet}
                disabled={!draftValid}
                className="ml-auto rounded-full bg-primary text-primary-foreground px-4 min-h-10 text-xs font-bold disabled:opacity-40 cursor-pointer"
              >
                {isEn ? 'Calculate' : 'Calcular'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCalibrating(false)}
              className="self-start text-xs hover:text-foreground underline cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Cancelar'}
            </button>
          </div>
        )}
      </div>
      {onDone && (
        <div className="flex justify-end">
          <button type="button" onClick={onDone} className="min-h-10 px-5 rounded-full bg-foreground text-background text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity">
            {isEn ? 'Done editing' : 'Listo'}
          </button>
        </div>
      )}
    </div>
  );
};

/** Remounts per account so one account's draft and form state never carry over to the next; waits for auth. */
const RoutineBuilder: React.FC<Props> = (props) => {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  return authReady ? <RoutineBuilderInner key={userId ?? 'guest'} userId={userId} {...props} /> : null;
};

export default RoutineBuilder;
