'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { readRoutineDraft, writeRoutineDraft } from './routineDraft';
import { removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';
import type { Exercise } from '@/types/exercises';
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
  queryExercises,
} from '@/services/exercisesService';
import phaseData from '@/data/phaseExercises.json';
import { PHASE_WHY, pick } from '../phaseTabCopy';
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
  { id: 'all', labelEs: 'Todo', labelEn: 'All', icon: 'grid_view' },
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

interface Props {
  phaseKey: string;
  onSaved: () => void;
}

const RoutineBuilderInner: React.FC<Props & { userId: string | null }> = ({ phaseKey, onSaved, userId }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const bodyPartLabel = (bp: string) => formatBodyPartLocalized(bp, language);
  const equipmentLabel = (eq: string) => formatEquipmentLocalized(eq, language);

  const bodyParts = useMemo(() => listBodyParts(), []);
  const equipments = useMemo(() => listEquipment(), []);

  const [macroZone, setMacroZone] = useState<string>('all');
  const [bodyPart, setBodyPart] = useState('');
  const [equipment, setEquipment] = useState('body weight');
  const [text, setText] = useState('');
  const [shown, setShown] = useState(PAGE);

  const [name, setName] = useState('');
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [weekday, setWeekday] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [goal, setGoal] = useState<TrainingGoal>('start');
  const [testSets, setTestSets] = useState<Record<string, TestSet>>({});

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
        if (typeof d.weekday === 'number') setWeekday(d.weekday);
        if (d.testSets && typeof d.testSets === 'object') setTestSets(d.testSets as Record<string, TestSet>);
      }
    } catch { /* corrupt draft: start empty */ }
    setDraftLoaded(true);
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      writeRoutineDraft(userId, selected.length === 0 && !name ? null : { selected, name, goal, testSets, weekday });
    } catch { /* storage full or blocked */ }
  }, [draftLoaded, selected, name, goal, testSets, weekday, userId]);

  const effectiveBodyPart = useMemo(() => {
    if (bodyPart) return bodyPart;
    if (macroZone === 'all') return undefined;
    const zone = MACRO_ZONES.find((z) => z.id === macroZone);
    return zone && 'parts' in zone ? (zone.parts as unknown as string[]) : undefined;
  }, [bodyPart, macroZone]);

  const { items, total } = useMemo(
    () => queryExercises({ bodyPart: effectiveBodyPart, equipment, text, limit: shown, lang: language }),
    [effectiveBodyPart, equipment, text, shown, language],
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

  const loadPhaseTemplate = () => {
    try {
      const pData = (phaseData as any)[phaseKey];
      if (pData?.exerciseIds) {
        const exList = getExercisesByIds(pData.exerciseIds.slice(0, 3));
        if (exList.length > 0) {
          const withSug = exList.map((ex) => ({ ...ex, ...toFields(suggest(ex, goal)) }));
          setSelected(withSug);
          if (!name) {
            setName(isEn ? `${pData.label} Routine` : `Rutina ${pData.label}`);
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
      const { error } = await supabase.from('routines').insert([{
        user_id: user.id,
        name: name.trim() || label,
        description: isEn ? `${selected.length} exercises: ${label}.` : `${selected.length} ejercicios: ${label}.`,
        exercises: selected,
        phase: phaseKey || null,
        weekday: weekday,
        muscle_groups: groups,
      }]);
      if (error) throw error;
      setSelected([]);
      setName('');
      setWeekday(null);
      setTestSets({});
      const dayName = weekday != null ? (isEn ? WEEKDAYS_EN[weekday] : WEEKDAYS_ES[weekday]) : null;
      setMessage(
        dayName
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

  const macroChip = (active: boolean) =>
    `flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${active
      ? 'bg-primary text-white border-primary shadow-xs'
      : 'bg-card text-foreground border-border hover:border-primary/50 hover:bg-secondary/50'
    }`;

  const phaseCopy = PHASE_WHY[phaseKey] ? pick(PHASE_WHY[phaseKey], language) : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Catalog browser */}
      <div className="lg:col-span-2 flex flex-col gap-4">
        {/* Macro-zones filter pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={isEn ? "Muscle zone" : "Zona muscular"}>
          {MACRO_ZONES.map((zone) => {
            const active = macroZone === zone.id && !bodyPart;
            return (
              <button
                key={zone.id}
                type="button"
                className={macroChip(active)}
                onClick={() => {
                  setMacroZone(zone.id);
                  setBodyPart('');
                  resetPaging();
                }}
              >
                <span aria-hidden className="material-symbols-outlined text-base">{zone.icon}</span>
                <span>{isEn ? zone.labelEn : zone.labelEs}</span>
              </button>
            );
          })}

          {/* Drill-down specific muscle dropdown */}
          <select
            value={bodyPart}
            onChange={(e) => {
              setBodyPart(e.target.value);
              resetPaging();
            }}
            aria-label={isEn ? "Specific muscle" : "Músculo específico"}
            className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs text-foreground cursor-pointer hover:border-primary/50 ml-auto"
          >
            <option value="">{isEn ? 'More muscles…' : 'Músculo específico…'}</option>
            {bodyParts.map((bp) => (
              <option key={bp} value={bp}>{bodyPartLabel(bp)}</option>
            ))}
          </select>
        </div>

        {/* Search and equipment controls */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <span aria-hidden className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-lg text-muted-foreground pointer-events-none">search</span>
            <input
              value={text}
              onChange={(e) => { setText(e.target.value); resetPaging(); }}
              placeholder={isEn ? "Search exercise by name…" : "Buscar ejercicio por nombre…"}
              className="w-full rounded-xl border border-border bg-card pl-10 pr-4 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            />
            {text && (
              <button
                type="button"
                onClick={() => { setText(''); resetPaging(); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 size-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span aria-hidden className="material-symbols-outlined text-base">close</span>
              </button>
            )}
          </div>

          <select
            value={equipment}
            onChange={(e) => { setEquipment(e.target.value); resetPaging(); }}
            className="rounded-xl border border-border bg-card px-4 py-2 text-sm text-foreground cursor-pointer hover:border-primary/50"
          >
            <option value="">{isEn ? 'Any equipment' : 'Cualquier equipo'}</option>
            {equipments.map((eq) => (
              <option key={eq} value={eq}>{equipmentLabel(eq)}</option>
            ))}
          </select>
        </div>

        {/* Quick starter template if routine is empty */}
        {selected.length === 0 && phaseKey && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-primary/5 border border-primary/20">
            <div className="flex items-center gap-2.5">
              <span aria-hidden className="material-symbols-outlined text-primary text-2xl shrink-0">spa</span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">
                  {isEn ? `Suggested starter for your active phase` : `Plantilla sugerida para tu fase actual`}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {phaseCopy || (isEn ? '3 balanced exercises adapted to your cycle.' : '3 ejercicios equilibrados adaptados a tu ciclo.')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadPhaseTemplate}
              className="shrink-0 px-4 py-2 rounded-full bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <span aria-hidden className="material-symbols-outlined text-base">auto_awesome</span>
              {isEn ? 'Load template' : 'Cargar plantilla'}
            </button>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{total} {isEn ? 'exercises found' : 'ejercicios encontrados'}</span>
          {(macroZone !== 'all' || bodyPart || equipment !== 'body weight' || text) && (
            <button
              type="button"
              onClick={() => {
                setMacroZone('all');
                setBodyPart('');
                setEquipment('body weight');
                setText('');
                resetPaging();
              }}
              className="text-primary font-bold hover:underline cursor-pointer"
            >
              {isEn ? 'Reset filters' : 'Restablecer filtros'}
            </button>
          )}
        </div>

        {/* Exercise cards grid or empty state */}
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center rounded-2xl border border-dashed border-border bg-card">
            <span aria-hidden className="material-symbols-outlined text-4xl text-primary/60 mb-2">spa</span>
            <p className="font-semibold text-foreground text-sm">
              {isEn ? 'No exercises found with current filters' : 'No encontramos ejercicios con estos filtros'}
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs text-pretty">
              {isEn ? 'Try changing the muscle zone, selecting another equipment or clearing the search.' : 'Prueba cambiando la zona muscular, el equipamiento o limpiando la búsqueda.'}
            </p>
            <button
              type="button"
              onClick={() => { setMacroZone('all'); setBodyPart(''); setEquipment('body weight'); setText(''); resetPaging(); }}
              className="mt-4 px-4 py-2 rounded-full bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors cursor-pointer"
            >
              {isEn ? 'Reset filters' : 'Restablecer filtros'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {items.map((ex) => {
              const added = selectedIds.has(ex.id);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => toggle(ex)}
                  className={`text-left rounded-2xl border overflow-hidden bg-card transition-all cursor-pointer ${added ? 'border-primary ring-2 ring-primary/30 shadow-sm' : 'border-border hover:shadow-md hover:border-primary/40'
                    }`}
                >
                  <img src={ex.gifUrl} alt={exerciseDisplayName(ex, language)} loading="lazy" className="w-full aspect-square object-cover bg-muted" />
                  <div className="p-3 flex flex-col gap-1">
                    <span className="text-sm font-semibold text-foreground capitalize leading-tight line-clamp-1">{exerciseDisplayName(ex, language)}</span>
                    <span className="text-xs text-muted-foreground truncate">
                      {bodyPartLabel(ex.bodyPart)} · {equipmentLabel(ex.equipment)}
                    </span>
                    <span className={`inline-flex items-center gap-1 text-xs font-bold mt-1 ${added ? 'text-primary' : 'text-muted-foreground'}`}>
                      <span aria-hidden className="material-symbols-outlined text-base">{added ? 'check_circle' : 'add_circle'}</span>
                      {added ? (isEn ? 'Added' : 'Añadido') : (isEn ? 'Add' : 'Añadir')}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {items.length < total && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="self-center px-6 py-2.5 rounded-full border border-border text-sm font-semibold text-foreground hover:bg-secondary cursor-pointer transition-colors"
          >
            {isEn ? 'Load more exercises' : 'Cargar más ejercicios'}
          </button>
        )}
      </div>

      {/* Routine being built (Sidebar) */}
      <aside className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-5 self-start lg:sticky lg:top-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-foreground font-bold text-xl text-balance">
            <span aria-hidden className="material-symbols-outlined text-primary">fitness_center</span>
            {isEn ? 'Your routine' : 'Tu rutina'}
          </h3>
          {selected.length > 0 && (
            <span className="rounded-full bg-primary/10 text-primary text-xs font-bold px-3 py-1 tabular-nums">
              {selected.length} {selected.length === 1 ? (isEn ? 'exercise' : 'ejercicio') : (isEn ? 'exercises' : 'ejercicios')}
            </span>
          )}
        </div>

        {/* Phase connection reminder */}
        {phaseCopy && (
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-phase-soft text-phase text-xs leading-snug">
            <span aria-hidden className="material-symbols-outlined text-base shrink-0">spa</span>
            <span>{phaseCopy}</span>
          </div>
        )}

        {/* Scrollable routine body */}
        <div className="flex flex-col gap-5 max-h-[50dvh] lg:max-h-[calc(100dvh-18rem)] overflow-y-auto overscroll-contain -mx-5 px-5">
          <label className="relative block">
            <span className="sr-only">{isEn ? 'Routine name' : 'Nombre de la rutina'}</span>
            <span aria-hidden className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-xl text-muted-foreground pointer-events-none">edit</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isEn ? "Name (e.g. Morning Tone)" : "Nombre (ej. Tono Mañanero)"}
              className="w-full min-h-11 rounded-xl border border-border bg-background pl-11 pr-4 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            />
          </label>

          {/* Goal selection */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-1">
              <span id="rb-goal-label" className="text-sm font-semibold text-foreground">{isEn ? 'Goal' : 'Enfoque de entrenamiento'}</span>
              <InfoTooltip label={isEn ? 'How suggestions are calculated' : 'Cómo se calculan las sugerencias'}>
                {isEn ? (
                  <>
                    <p>
                      Based on your goal, we suggest sets, reps, rest, and weight for each exercise using personalized progressive overload formulas.
                    </p>
                    <p>
                      Starting weight is a conservative estimate. To make it exact, tap <strong>&ldquo;Calibrate with my
                        set&rdquo;</strong> and enter a weight you’ve lifted and how many reps you completed.
                    </p>
                    <p className="text-muted-foreground">
                      We always leave 2–3 reps in reserve: each set should feel challenging while maintaining solid form.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Según tu objetivo te sugerimos series, repeticiones, descanso y peso para cada ejercicio de forma personalizada.
                    </p>
                    <p>
                      El peso inicial es una estimación prudente. Para que sea exacto, toca <strong>&ldquo;Ajustar con mi
                        serie&rdquo;</strong> e indica un peso que ya hayas levantado y cuántas repeticiones hiciste.
                    </p>
                    <p className="text-muted-foreground">
                      Siempre dejamos 2 o 3 repeticiones en reserva: deberías terminar cada serie con esfuerzo, pero con técnica impecable.
                    </p>
                  </>
                )}
              </InfoTooltip>
            </div>
            <div role="radiogroup" aria-labelledby="rb-goal-label" className="grid grid-cols-3 gap-2">
              {Object.values(GOAL_PLANS).map((plan) => {
                const active = goal === plan.id;
                const copyObj = isEn ? GOAL_COPY_EN[plan.id] : GOAL_COPY_ES[plan.id];
                return (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => changeGoal(plan.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-3 min-h-11 text-center transition-colors cursor-pointer ${active ? 'border-primary bg-primary/5 text-primary' : 'border-border text-foreground hover:border-primary/50'
                      }`}
                  >
                    <span aria-hidden className="material-symbols-outlined text-xl">{plan.icon}</span>
                    <span className="text-xs font-bold leading-tight">{copyObj.label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{plan.sets} × {plan.reps}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground leading-snug text-pretty">
              {(isEn ? GOAL_COPY_EN[goal] : GOAL_COPY_ES[goal]).short}{' '}
              <span className="text-foreground/80">{(isEn ? GOAL_COPY_EN[goal] : GOAL_COPY_ES[goal]).progression}</span>
            </p>
          </div>

          {/* Exercise list or empty state */}
          {selected.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-6 text-center bg-background/50">
              <span aria-hidden className="material-symbols-outlined text-3xl text-muted-foreground">touch_app</span>
              <p className="text-sm text-muted-foreground text-pretty">
                {isEn ? 'Tap exercises to add them, or load the starter template.' : 'Toca ejercicios del catálogo para añadirlos o carga la plantilla sugerida.'}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {groups.map((g) => (
                <div key={g} className="flex flex-col gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                    <span aria-hidden className="material-symbols-outlined text-base">accessibility_new</span>
                    {bodyPartLabel(g)}
                  </span>
                  {selected.filter((e) => e.bodyPart === g).map((e) => (
                    <SelectedExercise
                      key={e.id}
                      exercise={e}
                      suggestion={suggest(e)}
                      testSet={testSets[e.id] ?? null}
                      onPatch={(change) => patch(e.id, change)}
                      onRemove={() => toggle(e)}
                      onTestSet={(t) => applyTestSet(e, t)}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* Weekday assignment */}
          <div className="flex flex-col gap-2 pt-2 border-t border-border">
            <span id="rb-weekday-label" className="text-xs font-semibold text-foreground">
              {isEn ? 'Assign to a day (optional):' : 'Asignar a un día de la semana:'}
            </span>
            <div role="radiogroup" aria-labelledby="rb-weekday-label" className="flex flex-wrap gap-1.5">
              {(isEn ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT_ES).map((dShort, idx) => {
                const active = weekday === idx;
                const full = isEn ? WEEKDAYS_EN[idx] : WEEKDAYS_ES[idx];
                return (
                  <button
                    key={idx}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={full}
                    title={full}
                    onClick={() => setWeekday(active ? null : idx)}
                    className={`size-8 rounded-full text-xs font-bold transition-all cursor-pointer ${active
                      ? 'bg-primary text-white shadow-xs'
                      : 'bg-background border border-border text-muted-foreground hover:border-primary/50 hover:text-foreground'
                      }`}
                  >
                    {dShort}
                  </button>
                );
              })}
              {weekday != null && (
                <button
                  type="button"
                  onClick={() => setWeekday(null)}
                  className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
                >
                  {isEn ? 'Clear' : 'Sin día'}
                </button>
              )}
            </div>
            {weekday != null && (
              <p className="text-xs text-primary font-semibold">
                {isEn ? `Scheduled for ${WEEKDAYS_EN[weekday]}` : `Programada para el ${WEEKDAYS_ES[weekday]}`}
              </p>
            )}
          </div>
        </div>

        {/* Save button and status message */}
        <div className="shrink-0 flex flex-col gap-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={save}
            disabled={!canSave}
            className="flex items-center justify-center gap-2 rounded-full bg-primary text-white font-bold min-h-11 py-2.5 shadow-md hover:bg-primary/90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-all"
          >
            <span aria-hidden className="material-symbols-outlined text-xl">{saving ? 'progress_activity' : 'bookmark_add'}</span>
            {saving ? (isEn ? 'Saving…' : 'Guardando...') : (isEn ? 'Save routine' : 'Guardar rutina')}
          </button>
          {message && (
            <p role="status" className="flex items-start gap-2 text-xs text-muted-foreground text-pretty">
              <span aria-hidden className="material-symbols-outlined text-base text-primary shrink-0">info</span>
              {message}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
};

interface SelectedExerciseProps {
  exercise: Exercise;
  suggestion: Prescription;
  testSet: TestSet | null;
  onPatch: (change: Partial<Exercise>) => void;
  onRemove: () => void;
  onTestSet: (testSet: TestSet | null) => void;
}

/** One exercise in the routine: editable sets/reps/weight plus the goal-based suggestion. */
const SelectedExercise: React.FC<SelectedExerciseProps> = ({
  exercise: e,
  suggestion,
  testSet,
  onPatch,
  onRemove,
  onTestSet,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const displayName = exerciseDisplayName(e, language);
  const [calibrating, setCalibrating] = useState(false);
  const [draftWeight, setDraftWeight] = useState(testSet ? String(testSet.weight) : '');
  const [draftReps, setDraftReps] = useState(testSet ? String(testSet.reps) : '');
  const unitNote = loadUnitNote(e);
  const loadable = suggestion.source !== 'none';
  const matchesSuggestion =
    e.sets === suggestion.sets && e.reps === suggestion.reps && e.weight === suggestion.weight;
  const draftValid = Number(draftWeight) > 0 && Number(draftReps) > 0;

  const submitTestSet = () => {
    if (!draftValid) return;
    onTestSet({ weight: Number(draftWeight), reps: Math.min(30, Math.round(Number(draftReps))) });
    setCalibrating(false);
  };

  return (
    <div className="flex flex-col gap-3 text-sm text-foreground rounded-xl border border-border/70 p-3 bg-background">
      <div className="flex items-center justify-between gap-2">
        <span className="capitalize truncate font-semibold leading-tight" title={displayName}>{displayName}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`${isEn ? 'Remove' : 'Quitar'} ${displayName}`}
          className="text-muted-foreground hover:text-destructive shrink-0 size-8 flex items-center justify-center rounded-full hover:bg-secondary cursor-pointer"
        >
          <span aria-hidden className="material-symbols-outlined text-base">close</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {([
          [isEn ? 'Sets' : 'Series', 'sets', e.sets ?? '', (v: string) => ({ sets: v === '' ? undefined : Math.max(1, Number(v)) })],
          ['Reps', 'reps', e.reps ?? '', (v: string) => ({ reps: v })],
          [isEn ? 'Weight (kg)' : 'Peso (kg)', 'weight', e.weight ?? '', (v: string) => ({ weight: v === '' ? undefined : Math.max(0, Number(v)) })],
        ] as const).map(([label, key, value, toPatch]) => (
          <label key={key} className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
            {label}
            <input
              value={value}
              onChange={(ev) => onPatch(toPatch(ev.target.value))}
              inputMode={key === 'reps' ? 'text' : 'decimal'}
              type={key === 'reps' ? 'text' : 'number'}
              min={0}
              step={key === 'weight' ? 0.5 : 1}
              placeholder={key === 'reps' ? (isEn ? '10 or 8-12' : '10 o 8-12') : key === 'weight' && !loadable ? (isEn ? 'No weight' : 'Sin peso') : '–'}
              className="rounded-lg border border-border bg-card px-2 min-h-10 text-sm text-foreground tabular-nums w-full focus-visible:outline-2 focus-visible:outline-primary"
            />
          </label>
        ))}
      </div>

      {/* Goal-based suggestion */}
      <div className="flex flex-col gap-1 rounded-lg bg-secondary/50 px-3 py-2.5 text-xs text-muted-foreground leading-snug">
        <div className="flex items-start justify-between gap-2">
          <span className="flex items-start gap-1">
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
              className="shrink-0 font-bold text-primary hover:underline cursor-pointer min-h-8 px-1"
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
