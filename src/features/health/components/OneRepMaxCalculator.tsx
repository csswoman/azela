'use client';

import React, { useState, useMemo } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useLanguage } from '@/i18n/LanguageContext';
import {
  estimate1RM,
  convertLoad,
  loadForReps,
  toGymLoad,
  ESSENTIAL_EXERCISES,
  EssentialExercise,
  LOAD_TYPE_NOTE_ES,
  LoadType,
} from '@/lib/exercise/oneRepMax';

const LOAD_TYPE_NOTE_EN: Record<LoadType, string> = {
  barbell: 'Total weight: bar + plates (Olympic bar 20 kg, lightweight bar 10-15 kg).',
  dumbbell: 'Weight of a single dumbbell.',
  machine: 'Weight marked on the machine or pin stack.',
  assisted: 'Your body weight minus machine assistance.',
};

const PHASE_GUIDANCE_EN: Record<string, string> = {
  follicular: 'Follicular phase: high energy and peak insulin sensitivity. Great time to push weights.',
  luteal: 'Luteal phase: maintain strength and prioritize solid form without grinding to failure.',
  menstrual: 'Menstrual phase: lower intensity, focus on active recovery and comfortable technique.',
};

const GROUPS = [
  ['lower', 'Piernas'],
  ['posterior', 'Cadena posterior y glúteos'],
  ['upper', 'Tren superior'],
] as const;

/** Rep counts shown in the "how much weight for N reps" table. */
const REP_TARGETS = [1, 3, 5, 6, 8, 10, 12, 15] as const;

const DEFAULT_EXERCISE_ID = 'hip-thrust';

const getGoals = (isEn: boolean) => [
  {
    key: 'strength' as const,
    title: isEn ? 'Max Strength' : 'Fuerza máxima',
    icon: 'bolt',
    reps: isEn ? '3 to 6' : '3 a 6',
    hint: isEn
      ? 'Low reps with heavier weight. Helps you get stronger and strengthen bones.'
      : 'Pocas repeticiones con peso alto. Sirve para volverte más fuerte y fortalecer los huesos.',
  },
  {
    key: 'hypertrophy' as const,
    title: isEn ? 'Hypertrophy' : 'Hipertrofia',
    icon: 'open_in_full',
    reps: isEn ? '8 to 12' : '8 a 12',
    hint: isEn
      ? 'Moderate weight and higher reps. The zone to shape and build muscle (e.g. glutes).'
      : 'Peso medio y más repeticiones. Es la zona para dar forma y volumen al músculo (por ejemplo, glúteos).',
  },
  {
    key: 'endurance' as const,
    title: isEn ? 'Endurance & tone' : 'Resistencia y tono',
    icon: 'all_inclusive',
    reps: '12 a 15+',
    hint: isEn
      ? 'Light weight and higher reps. Ideal for learning technique, lower-energy days, or getting started.'
      : 'Peso ligero y muchas repeticiones. Ideal para aprender la técnica, días de poca energía o para empezar.',
  },
];

const startingWeightFor = (exerciseId: string, unit: 'kg' | 'lb') => {
  const ex = ESSENTIAL_EXERCISES.find((e) => e.id === exerciseId);
  return toGymLoad(ex?.startingWeightKg ?? 10, unit);
};

/** Rounds to loadable plates: 2.5 kg or 5 lb steps. */
const plateLoad = (n: number, unit: 'kg' | 'lb') => {
  const step = unit === 'kg' ? 2.5 : 5;
  return Math.round(n / step) * step;
};

const StepBadge: React.FC<{ n: number }> = ({ n }) => (
  <span
    aria-hidden
    className="inline-flex size-5 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-extrabold tabular-nums shrink-0"
  >
    {n}
  </span>
);

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 className="mb-2.5 text-xs font-bold text-muted-foreground uppercase tracking-wider">{children}</h4>
);

interface OneRepMaxCalculatorProps {
  currentPhaseKey?: string;
  defaultUnit?: 'kg' | 'lb';
  /** When set (modal use), a close button is shown in the header. */
  onClose?: () => void;
}

export const OneRepMaxCalculator: React.FC<OneRepMaxCalculatorProps> = ({
  currentPhaseKey = 'follicular',
  defaultUnit = 'kg',
  onClose,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(DEFAULT_EXERCISE_ID);
  const [weight, setWeight] = useState<number>(() => startingWeightFor(DEFAULT_EXERCISE_ID, defaultUnit));
  const [reps, setReps] = useState<number>(5);
  const [unit, setUnit] = useState<'kg' | 'lb'>(defaultUnit);
  const [showScienceInfo, setShowScienceInfo] = useState<boolean>(true);

  const selectedExercise: EssentialExercise | undefined = useMemo(() => {
    return ESSENTIAL_EXERCISES.find((ex) => ex.id === selectedExerciseId);
  }, [selectedExerciseId]);

  const suggestedWeights = useMemo(() => {
    if (!selectedExercise) return [];
    return [...new Set(selectedExercise.suggestedWeightsKg.map((kg) => toGymLoad(kg, unit)))];
  }, [selectedExercise, unit]);

  // A new exercise has a very different typical load (a curl vs. a hip thrust),
  // so reset to that exercise's beginner-friendly starting weight.
  const handleExerciseChange = (id: string) => {
    setSelectedExerciseId(id);
    setWeight(startingWeightFor(id, unit));
  };

  const handleUnitChange = (next: 'kg' | 'lb') => {
    if (next === unit) return;
    setWeight((w) => convertLoad(w, unit, next));
    setUnit(next);
  };

  const calculation = useMemo(() => estimate1RM(weight, reps, unit), [weight, reps, unit]);
  const hasWeight = weight > 0;

  const repTable = useMemo(
    () => REP_TARGETS.map((r) => ({ reps: r, ...loadForReps(calculation.oneRepMax, r) })),
    [calculation.oneRepMax],
  );

  const phaseKeyNormalized =
    currentPhaseKey === 'menstrual' ? 'menstrual' : currentPhaseKey === 'luteal' ? 'luteal' : 'follicular';

  const phaseRec = calculation.phaseRecommendations[phaseKeyNormalized];

  const phaseLabel =
    phaseKeyNormalized === 'menstrual'
      ? (isEn ? 'Menstrual Phase' : 'Fase Menstrual')
      : phaseKeyNormalized === 'luteal'
      ? (isEn ? 'Luteal Phase' : 'Fase Lútea')
      : (isEn ? 'Follicular Phase' : 'Fase Folicular');

  const fmt = (n: number) => (hasWeight ? n.toLocaleString(isEn ? 'en-US' : 'es') : '—');
  const fmtLoad = (n: number) => fmt(plateLoad(n, unit));
  const goals = useMemo(() => getGoals(isEn), [isEn]);

  const inModal = Boolean(onClose);
  const weightStep = unit === 'kg' ? 2.5 : 5;
  const stepWeight = (dir: 1 | -1) => setWeight((w) => Math.min(500, Math.max(0, Math.round((w + dir * weightStep) * 10) / 10)));

  const GOAL_STYLE = {
    strength: { card: 'bg-primary/10', tile: 'bg-primary', text: 'text-primary' },
    hypertrophy: { card: 'bg-lavender', tile: 'bg-lavender-ink', text: 'text-lavender-ink' },
    endurance: { card: 'bg-leaf-soft', tile: 'bg-leaf', text: 'text-leaf' },
  } as const;

  const science = isEn
    ? [
        { icon: 'timer', title: 'Rest Physiology (ATP-PC)', body: 'Research by Eric Helms and Alan Aragon demonstrates that phosphagen and glycolytic pathways take 2 to 3 minutes to fully recover. Resting under 60 seconds drastically cuts mechanical tension on subsequent sets.' },
        { icon: 'female', title: 'Female Recovery', body: 'Women have higher capillary density and lactate clearance in muscular efforts. This allows tolerating slightly higher volume and recovering quickly between working sets.' },
        { icon: 'accessibility_new', title: 'Natural Ceiling', body: 'The female skeleton naturally supports about 5 kg of muscle per kilo of bone. Heavy resistance training stimulates bone and metabolic density without risk of bulky hypertrophy.' },
      ]
    : [
        { icon: 'timer', title: 'Fisiología del descanso (ATP-PC)', body: 'Investigaciones de Eric Helms y Alan Aragon demuestran que las vías fosfagénicas y glucolíticas tardan entre 2 y 3 minutos en recuperarse por completo. Descansar menos de 60 segundos disminuye drásticamente la tensión mecánica de las series posteriores.' },
        { icon: 'female', title: 'Recuperación femenina', body: 'Las mujeres cuentan con mayor densidad capilar y tolerancia al ácido láctico en esfuerzos musculares. Esto les permite tolerar un volumen de trabajo ligeramente mayor y recuperarse con rapidez entre series efectivas.' },
        { icon: 'accessibility_new', title: 'Límite natural', body: 'El esqueleto femenino soporta naturalmente hasta unos 5 kg de músculo por cada kilo de hueso. Entrenar la fuerza con cargas altas estimula la masa ósea y metabólica sin peligro de hipertrofia desmedida.' },
      ];

  const stepBtn =
    'size-11 rounded-full bg-secondary text-foreground flex items-center justify-center hover:bg-secondary/70 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-primary';
  const stepInput =
    'min-w-0 w-full bg-transparent text-center text-3xl font-extrabold text-foreground tabular-nums focus-visible:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

  return (
    <section
      id="calculadora-1rm"
      aria-labelledby="rm-calc-heading"
      className={`w-full scroll-mt-4 bg-card flex flex-col ${inModal ? '' : 'rounded-3xl border border-border shadow-sm'}`}
    >
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="size-12 rounded-2xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground shrink-0 shadow-sm">
            <span aria-hidden className="material-symbols-outlined text-2xl">fitness_center</span>
          </div>
          <div className="min-w-0">
            <h3 id="rm-calc-heading" className="text-foreground text-lg sm:text-xl font-bold tracking-tight text-balance">
              {isEn ? '1RM & Strength Load Calculator' : 'Calculadora de 1RM y cargas de fuerza'}
            </h3>
            <p className="text-muted-foreground text-xs sm:text-sm text-pretty">
              {isEn
                ? 'Tell us how much weight you lifted and how many times: we calculate your load for every set without testing your true max.'
                : 'Dinos qué peso levantaste y cuántas veces: calculamos cuánto cargar en cada serie, sin tener que probar tu máximo.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label={isEn ? 'Weight unit' : 'Unidad de peso'}
            className="inline-flex items-center p-1 bg-secondary rounded-full"
          >
            {(['kg', 'lb'] as const).map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => handleUnitChange(u)}
                aria-pressed={unit === u}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  unit === u ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {u}
              </button>
            ))}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'Cerrar'}
              className="size-10 rounded-full bg-secondary flex items-center justify-center text-foreground hover:bg-secondary/70 cursor-pointer"
            >
              <span aria-hidden className="material-symbols-outlined text-xl">close</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-5 p-4 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-5 items-start">
          {/* ── Inputs: tu serie ── */}
          <div className="rounded-3xl bg-secondary/50 p-4 sm:p-5 flex flex-col gap-5">
            {/* Exercise selector */}
            <div className="flex flex-col gap-2">
              <label htmlFor="rm-exercise-select" className="flex items-center gap-2 text-sm font-bold text-foreground">
                <StepBadge n={1} />
                {isEn ? 'Exercise' : 'Ejercicio'}
                {selectedExercise && (
                  <InfoTooltip label={isEn ? 'About this exercise' : 'Sobre este ejercicio'}>
                    <p>
                      <strong>{selectedExercise.musclesEs}.</strong> {selectedExercise.tipEs}
                    </p>
                  </InfoTooltip>
                )}
              </label>
              <select
                id="rm-exercise-select"
                value={selectedExerciseId}
                onChange={(e) => handleExerciseChange(e.target.value)}
                className="w-full min-h-12 rounded-full border-0 bg-card px-5 text-sm font-semibold text-foreground shadow-xs focus-visible:outline-2 focus-visible:outline-primary cursor-pointer"
              >
                {GROUPS.map(([cat, label]) => (
                  <optgroup key={cat} label={isEn ? (cat === 'lower' ? 'Lower Body' : cat === 'posterior' ? 'Posterior Chain' : 'Upper Body') : label}>
                    {ESSENTIAL_EXERCISES.filter((ex) => ex.category === cat).map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {isEn ? ex.nameEn : ex.nameEs}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Weight lifted */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <label htmlFor="rm-weight-input" className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <StepBadge n={2} />
                  {isEn ? 'Weight you lifted' : 'Peso que levantaste'}
                </label>
                <InfoTooltip label={isEn ? 'What weight to enter' : 'Qué peso poner'}>
                  {isEn ? (
                    <>
                      <p>
                        Use a weight with which you completed a set <strong>with solid form</strong>, finishing fatigued without losing technique.
                      </p>
                      <p className="text-muted-foreground">
                        Not sure how much? Pick one of the common weights below and start with the lightest.
                      </p>
                      {selectedExercise && <p className="text-muted-foreground">{LOAD_TYPE_NOTE_EN[selectedExercise.loadType]}</p>}
                    </>
                  ) : (
                    <>
                      <p>
                        Usa un peso con el que hayas hecho una serie <strong>con buena técnica</strong>, terminando cansada pero sin
                        perder la forma.
                      </p>
                      <p className="text-muted-foreground">
                        ¿No sabes cuánto? Elige uno de los pesos comunes de abajo y empieza por el más ligero.
                      </p>
                      {selectedExercise && <p className="text-muted-foreground">{LOAD_TYPE_NOTE_ES[selectedExercise.loadType]}</p>}
                    </>
                  )}
                </InfoTooltip>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-card p-1.5 shadow-xs">
                <button type="button" onClick={() => stepWeight(-1)} aria-label={isEn ? 'Decrease weight' : 'Disminuir peso'} className={stepBtn}>
                  <span aria-hidden className="material-symbols-outlined text-xl">remove</span>
                </button>
                <div className="relative flex items-baseline justify-center gap-1 min-w-0 flex-1">
                  <input
                    id="rm-weight-input"
                    type="number"
                    min="0"
                    max="500"
                    step="0.5"
                    inputMode="decimal"
                    value={weight || ''}
                    placeholder="0"
                    onChange={(e) => setWeight(Math.max(0, parseFloat(e.target.value) || 0))}
                    className={`${stepInput} max-w-[7ch]`}
                  />
                  <span className="text-sm font-bold text-muted-foreground">{unit}</span>
                </div>
                <button type="button" onClick={() => stepWeight(1)} aria-label={isEn ? 'Increase weight' : 'Aumentar peso'} className={stepBtn}>
                  <span aria-hidden className="material-symbols-outlined text-xl">add</span>
                </button>
              </div>

              {suggestedWeights.length > 0 && (
                <div className="flex flex-col gap-2 pt-1">
                  <span id="rm-suggested-label" className="text-xs text-muted-foreground text-pretty">
                    {isEn ? 'Common weights: if it’s your first time, start with the lightest' : 'Pesos comunes: si es tu primera vez, empieza por los más ligeros'}
                  </span>
                  <div role="group" aria-labelledby="rm-suggested-label" className="flex flex-wrap gap-2">
                    {suggestedWeights.map((w) => {
                      const active = w === weight;
                      return (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setWeight(w)}
                          aria-pressed={active}
                          className={`min-h-10 px-4 rounded-full text-sm font-bold tabular-nums transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                            active ? 'bg-primary text-primary-foreground shadow-xs' : 'bg-card text-foreground hover:bg-card/70'
                          }`}
                        >
                          {w} {unit}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Reps */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1">
                <label htmlFor="rm-reps-input" className="flex items-center gap-2 text-sm font-bold text-foreground">
                  <StepBadge n={3} />
                  {isEn ? 'Reps you completed' : 'Repeticiones que hiciste'}
                </label>
                <InfoTooltip label={isEn ? 'Why between 3 and 7 reps' : 'Por qué entre 3 y 7 repeticiones'}>
                  {isEn ? (
                    <>
                      <p>
                        Count how many full reps you completed with that weight, stopping when you had 1–2 reps in reserve.
                      </p>
                      <p className="text-muted-foreground">
                        Between 3 and 7 the formula is most accurate. Higher reps introduce fatigue, making the estimate less exact.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        Cuenta cuántas repeticiones completas lograste con ese peso, hasta que te quedaran 1 o 2 en reserva.
                      </p>
                      <p className="text-muted-foreground">
                        Entre 3 y 7 el cálculo es más preciso. Con más repeticiones influye el cansancio y el resultado se vuelve
                        menos exacto.
                      </p>
                    </>
                  )}
                </InfoTooltip>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-card p-1.5 shadow-xs">
                <button type="button" onClick={() => setReps((r) => Math.max(1, r - 1))} aria-label={isEn ? 'Decrease reps' : 'Disminuir repeticiones'} className={stepBtn}>
                  <span aria-hidden className="material-symbols-outlined text-xl">remove</span>
                </button>
                <div className="flex items-baseline justify-center gap-1 min-w-0 flex-1">
                  <input
                    id="rm-reps-input"
                    type="number"
                    min="1"
                    max="30"
                    step="1"
                    inputMode="numeric"
                    value={reps || ''}
                    onChange={(e) => setReps(Math.min(30, parseInt(e.target.value, 10) || 1))}
                    className={`${stepInput} max-w-[4ch]`}
                  />
                  <span className="text-sm font-bold text-muted-foreground">reps</span>
                </div>
                <button type="button" onClick={() => setReps((r) => Math.min(30, r + 1))} aria-label={isEn ? 'Increase reps' : 'Aumentar repeticiones'} className={stepBtn}>
                  <span aria-hidden className="material-symbols-outlined text-xl">add</span>
                </button>
              </div>
              <span
                className={`text-xs leading-snug flex items-center gap-1.5 ${
                  calculation.isHighRepWarning ? 'text-amber-700 dark:text-amber-400 font-semibold' : 'text-muted-foreground'
                }`}
              >
                <span aria-hidden className="material-symbols-outlined text-base">
                  {calculation.isHighRepWarning ? 'warning' : 'check_circle'}
                </span>
                {calculation.isHighRepWarning
                  ? (isEn ? 'Over 7 reps: estimate is less accurate.' : 'Más de 7 reps: el resultado es menos preciso.')
                  : (isEn ? 'Ideal: between 3 and 7 reps.' : 'Lo ideal: entre 3 y 7 repeticiones.')}
              </span>
            </div>
          </div>

          {/* ── Results column ── */}
          <div className="flex flex-col gap-4 min-w-0">
            {/* Carga según tu fase actual */}
            {currentPhaseKey && (
              <div className="bg-phase-soft rounded-3xl p-5 sm:p-6 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-phase flex items-center gap-1.5 uppercase tracking-wider">
                    <span aria-hidden className="material-symbols-outlined text-base">auto_awesome</span>
                    {isEn ? 'Your load for today' : 'Tu carga para hoy'} · {phaseLabel}
                  </span>
                  <InfoTooltip label={isEn ? 'Why this load in your phase' : 'Por qué esta carga en tu fase'}>
                    {isEn ? (
                      <>
                        <p>
                          We adjust your 1RM percentage according to your cycle: during the <strong>follicular phase</strong> you usually have more energy and tolerate heavier loads (~85%); during the <strong>luteal</strong> maintain steady effort (~75%); and during <strong>menstruation</strong> ease into comfortable weight (~70%).
                        </p>
                        <p className="text-muted-foreground">This is a guide: if you feel different today, listen to your body.</p>
                      </>
                    ) : (
                      <>
                        <p>
                          Ajustamos el porcentaje de tu 1RM según tu ciclo: en la <strong>fase folicular</strong> sueles tener más
                          energía y tolerar más peso (~85%); en la <strong>lútea</strong> conviene mantener (~75%); y en la{' '}
                          <strong>menstrual</strong> bajar a algo cómodo (~70%).
                        </p>
                        <p className="text-muted-foreground">Es una guía: si hoy te sientes distinta, escucha a tu cuerpo.</p>
                      </>
                    )}
                  </InfoTooltip>
                </div>
                <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                  <div className="flex items-baseline gap-1">
                    <span className="text-5xl font-extrabold text-phase tabular-nums leading-none">{fmtLoad(phaseRec.load)}</span>
                    <span className="text-base font-bold text-phase/80">{unit}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pb-0.5">
                    <span className="text-xs font-semibold text-phase bg-card/70 px-2.5 py-1 rounded-lg">{phaseRec.reps}</span>
                    <span className="text-xs font-semibold text-phase bg-card/70 px-2.5 py-1 rounded-lg tabular-nums">
                      {phaseRec.percentage}% {isEn ? 'of your 1RM' : 'de tu 1RM'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-foreground/80 leading-relaxed text-pretty">
                  {isEn ? (PHASE_GUIDANCE_EN[phaseKeyNormalized] || phaseRec.guidance) : phaseRec.guidance} {isEn ? 'Rounded to gym plates.' : 'Redondeado a discos reales.'}
                </p>
              </div>
            )}

            {/* 1RM Estimado */}
            <div className="rounded-3xl bg-gradient-to-br from-primary/15 to-primary/5 p-5 sm:p-6 flex flex-col gap-3">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-primary uppercase tracking-wider">{isEn ? 'Your estimated 1RM' : 'Tu 1RM estimado'}</span>
                <InfoTooltip label={isEn ? 'What is 1RM' : 'Qué es el 1RM'}>
                  {isEn ? (
                    <>
                      <p>
                        <strong>1RM</strong> (one repetition maximum) is the heaviest weight you could lift <em>a single time</em> with solid technique.
                      </p>
                      <p className="text-muted-foreground">
                        You never need to test it: we calculate it from your working set and use it as reference to decide your loads.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>
                        El <strong>1RM</strong> (una repetición máxima) es el peso más alto que podrías levantar <em>una sola vez</em>{' '}
                        con buena técnica.
                      </p>
                      <p className="text-muted-foreground">
                        No necesitas levantarlo nunca: lo calculamos a partir de tu serie y lo usamos como referencia para decidir
                        cuánto cargar.
                      </p>
                    </>
                  )}
                </InfoTooltip>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-5xl sm:text-6xl font-extrabold text-foreground tabular-nums leading-none">
                    {hasWeight ? `≈ ${fmt(calculation.oneRepMax)}` : '—'}
                  </span>
                  <span className="text-lg font-bold text-muted-foreground">{unit}</span>
                </div>
                {hasWeight && (
                  <div className="rounded-2xl bg-card/80 px-4 py-2.5 flex flex-col gap-0.5">
                    <span className="text-[11px] text-muted-foreground">{isEn ? 'Your set' : 'Con tu serie'}</span>
                    <span className="text-sm font-extrabold text-foreground tabular-nums">{fmt(weight)} {unit} × {reps}</span>
                  </div>
                )}
              </div>
              <span className="text-xs text-muted-foreground leading-snug text-pretty">
                {calculation.isHighRepWarning
                  ? (isEn ? 'Less accurate estimate with more than 7 reps. Use as reference.' : 'Estimación menos precisa con más de 7 reps. Úsala como referencia.')
                  : (isEn ? 'Theoretical 1-rep maximum. No need to test it.' : 'Máximo teórico a 1 repetición. No hace falta probarlo.')}
              </span>
            </div>

            {/* Load per rep count */}
            <details open className="group rounded-3xl border border-border bg-card p-4 sm:p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-foreground [&::-webkit-details-marker]:hidden">
                {isEn ? 'How much weight for each rep count?' : '¿Cuánto peso para cada número de repeticiones?'}
                <span aria-hidden className="size-9 rounded-full bg-secondary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-xl transition-transform group-open:rotate-180">expand_more</span>
                </span>
              </summary>
              <p className="mt-3 mb-3 text-xs text-muted-foreground text-pretty">
                {isEn
                  ? 'Find the reps you want to complete and load that weight: you will reach near-limit. The percentage is of your 1RM.'
                  : 'Busca las repeticiones que quieres hacer y usa ese peso: llegarás casi al límite. El porcentaje es la parte de tu 1RM.'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {repTable.map((row) => {
                  const isCurrent = row.reps === reps;
                  return (
                    <div
                      key={row.reps}
                      className={`rounded-2xl px-3 py-2.5 flex flex-col gap-1 border-2 ${
                        isCurrent ? 'border-primary bg-primary/5' : 'border-transparent bg-secondary/60'
                      }`}
                    >
                      <span className={`text-xs font-bold ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`}>
                        {row.reps} {row.reps === 1 ? 'rep' : 'reps'}
                      </span>
                      <span className="text-xl font-extrabold text-foreground tabular-nums leading-tight">
                        {fmtLoad(row.load)}
                        <span className="text-xs font-bold text-muted-foreground ml-0.5">{unit}</span>
                      </span>
                      <span aria-hidden className="h-1.5 rounded-full bg-primary/15 overflow-hidden">
                        <span className="block h-full rounded-full bg-primary/60" style={{ width: `${Math.min(100, row.percentage)}%` }} />
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {isCurrent ? (isEn ? 'your set' : 'tu serie') : `${row.percentage}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </details>
          </div>
        </div>

        {/* ── Target loads by goal ── */}
        <div>
          <SectionTitle>
            {isEn ? 'Loads based on your goal' : 'Cargas según tu objetivo'}
          </SectionTitle>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {goals.map((goal) => {
              const target = calculation.targetLoads[goal.key];
              const s = GOAL_STYLE[goal.key];
              const matchesPhase = currentPhaseKey && target.percentage === phaseRec.percentage;
              return (
                <div
                  key={goal.key}
                  className={`rounded-3xl p-5 flex flex-col gap-3 ${s.card} ${matchesPhase ? 'ring-2 ring-phase/60' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-base font-bold text-foreground">
                      <span aria-hidden className={`size-9 rounded-xl ${s.tile} text-white flex items-center justify-center shrink-0`}>
                        <span className="material-symbols-outlined text-xl">{goal.icon}</span>
                      </span>
                      {goal.title}
                    </span>
                    <span className={`text-xs font-bold ${s.text} bg-card/80 px-2.5 py-1 rounded-full tabular-nums`}>
                      {target.percentage}%
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-4xl font-extrabold text-foreground tabular-nums leading-none">{fmtLoad(target.load)}</span>
                    <span className="text-sm font-bold text-muted-foreground">{unit}</span>
                  </div>
                  <p className="text-sm text-muted-foreground leading-snug text-pretty">{goal.hint}</p>
                  <div className="mt-auto pt-1 flex flex-wrap gap-2 text-xs">
                    <span className="flex items-center gap-1.5 rounded-xl bg-card/90 px-3 py-2.5 text-foreground">
                      <span aria-hidden className="material-symbols-outlined text-base text-muted-foreground">repeat</span>
                      <strong>{goal.reps}</strong> reps
                    </span>
                    <span className="flex items-center gap-1.5 rounded-xl bg-card/90 px-3 py-2.5 text-foreground">
                      <span aria-hidden className="material-symbols-outlined text-base text-muted-foreground">timer</span>
                      <strong>{target.restMinutes}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Science Info Accordion */}
        <div className="rounded-3xl bg-secondary/50 p-3 sm:p-4">
          <button
            type="button"
            onClick={() => setShowScienceInfo(!showScienceInfo)}
            aria-expanded={showScienceInfo}
            aria-controls="rm-science-panel"
            className="w-full flex items-center justify-between gap-3 text-sm font-bold text-foreground py-1 cursor-pointer"
          >
            <span className="flex items-center gap-3 text-left">
              <span aria-hidden className="size-10 rounded-xl bg-card flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl text-primary">school</span>
              </span>
              {isEn ? 'Why rest 2 to 3 minutes and calculate indirectly?' : '¿Por qué descansar 2 a 3 minutos y calcular de forma indirecta?'}
            </span>
            <span
              aria-hidden
              className={`material-symbols-outlined text-xl text-muted-foreground transition-transform ${showScienceInfo ? 'rotate-180' : ''}`}
            >
              expand_more
            </span>
          </button>

          {showScienceInfo && (
            <div id="rm-science-panel" className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              {science.map((item) => (
                <div key={item.title} className="rounded-2xl bg-card p-4 flex flex-col gap-2">
                  <h4 className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <span aria-hidden className="material-symbols-outlined text-lg text-primary">{item.icon}</span>
                    {item.title}
                  </h4>
                  <p className="text-sm text-muted-foreground leading-relaxed text-pretty">{item.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
