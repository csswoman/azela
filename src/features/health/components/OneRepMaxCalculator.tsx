'use client';

import React, { useMemo, useState } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useLanguage } from '@/i18n/LanguageContext';
import { Glyph, TINT, card, onSolid, roundBtn, softPill, type Tint } from './movement/ui';
import { LoadDrawing, platesFor } from './movement/LoadDrawing';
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
    reps: isEn ? '12 to 15+' : '12 a 15+',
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

type GoalKey = 'strength' | 'hypertrophy' | 'endurance';
/** What the big number answers: today's phase, a rep count or a goal. */
type Target = 'today' | number | GoalKey;
const GOAL_TINT: Record<GoalKey, Tint> = { strength: 'rosa', hypertrophy: 'lila', endurance: 'verde' };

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
  const [showScienceInfo, setShowScienceInfo] = useState<boolean>(false);
  const [target, setTarget] = useState<Target>(currentPhaseKey ? 'today' : 'strength');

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

  const weightStep = unit === 'kg' ? 2.5 : 5;
  const stepWeight = (dir: 1 | -1) => setWeight((w) => Math.min(500, Math.max(0, Math.round((w + dir * weightStep) * 10) / 10)));

  const goal = goals.find((g) => g.key === target);
  const rowFor = typeof target === 'number' ? repTable.find((r) => r.reps === target) : undefined;
  const targetLoad = goal ? calculation.targetLoads[goal.key].load : rowFor ? rowFor.load : phaseRec.load;
  // The set that was typed in is a real load, not an estimate: show it as it is.
  const shownLoad = typeof target === 'number' && target === reps ? weight : plateLoad(targetLoad, unit);
  const headline = goal
    ? (isEn ? `For ${goal.title.toLowerCase()}` : `Para ${goal.title.toLowerCase()}`)
    : typeof target === 'number'
      ? (isEn ? `For ${target} ${target === 1 ? 'rep' : 'reps'}` : `Para ${target} ${target === 1 ? 'repetición' : 'repeticiones'}`)
      : `${isEn ? 'Your load for today' : 'Tu carga para hoy'}: ${phaseLabel.toLowerCase()}`;
  const loadType = selectedExercise?.loadType ?? 'barbell';
  const num = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'es');
  const { bar, plates } = platesFor(shownLoad, unit);
  const howTo = !hasWeight
    ? (isEn ? 'Enter a weight to see what to load.' : 'Escribe un peso para ver qué cargar.')
    : loadType === 'barbell'
      ? !bar
        ? (isEn ? 'Less than a bar: use dumbbells.' : 'Menos que una barra: usa mancuernas.')
        : plates.length
          ? (isEn ? `${num(bar)} ${unit} bar, and on each side ${plates.map(num).join(' + ')}` : `Barra de ${num(bar)} ${unit}, y a cada lado ${plates.map(num).join(' + ')}`)
          : (isEn ? `${num(bar)} ${unit} bar, no plates` : `Barra de ${num(bar)} ${unit}, sin discos`)
      : loadType === 'dumbbell'
        ? (isEn ? `One ${num(shownLoad)} ${unit} dumbbell` : `Una mancuerna de ${num(shownLoad)} ${unit}`)
        : loadType === 'machine'
          ? (isEn ? `Set the pin at ${num(shownLoad)} ${unit}` : `Pon la clavija en ${num(shownLoad)} ${unit}`)
          : (isEn ? `Weight you lift yourself: ${num(shownLoad)} ${unit}` : `Peso que levantas tú: ${num(shownLoad)} ${unit}`);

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

  const field = 'flex items-center gap-1 text-[15px] font-semibold text-foreground';
  const stepInput =
    'min-w-0 bg-transparent text-center text-3xl font-semibold tracking-tight text-foreground tabular-nums rounded-xl focus-visible:outline-2 focus-visible:outline-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

  return (
    <section id="calculadora-1rm" aria-labelledby="rm-calc-heading" className="w-full scroll-mt-4 bg-card flex flex-col gap-6 p-5 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="rm-calc-heading" className="text-foreground text-2xl font-semibold tracking-tight text-balance">
            {isEn ? '1RM calculator' : 'Calculadora 1RM'}
          </h3>
          <p className="text-muted-foreground text-sm text-pretty mt-1 max-w-prose">
            {isEn
              ? 'Tell us how much weight you lifted and how many times: we calculate your load for every set without testing your true max.'
              : 'Dinos qué peso levantaste y cuántas veces: calculamos cuánto cargar en cada serie, sin tener que probar tu máximo.'}
          </p>
        </div>
        {onClose && <button type="button" onClick={onClose} aria-label={isEn ? 'Close' : 'Cerrar'} className={roundBtn}><Glyph name="close" /></button>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">
        <div className="flex flex-col gap-6 min-w-0">
          <div className="flex flex-col gap-2">
            <div className="flex items-end gap-2.5">
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <span className={field}>
                  <label htmlFor="rm-exercise-select">{isEn ? 'Exercise' : 'Ejercicio'}</label>
                  {selectedExercise && (
                    <InfoTooltip label={isEn ? 'About this exercise' : 'Sobre este ejercicio'}>
                    <p>
                      <strong>{selectedExercise.musclesEs}.</strong> {selectedExercise.tipEs}
                    </p>
                  </InfoTooltip>
                  )}
                </span>
                <select id="rm-exercise-select" value={selectedExerciseId} onChange={(e) => handleExerciseChange(e.target.value)} className="w-full min-h-12 rounded-full bg-secondary px-5 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-primary cursor-pointer">
                  {GROUPS.map(([cat, label]) => (
                    <optgroup key={cat} label={isEn ? (cat === 'lower' ? 'Lower body' : cat === 'posterior' ? 'Posterior chain' : 'Upper body') : label}>
                      {ESSENTIAL_EXERCISES.filter((ex) => ex.category === cat).map((ex) => <option key={ex.id} value={ex.id}>{isEn ? ex.nameEn : ex.nameEs}</option>)}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div role="group" aria-label={isEn ? 'Weight unit' : 'Unidad de peso'} className="inline-flex items-center p-1 bg-secondary rounded-full">
                {(['kg', 'lb'] as const).map((u) => (
                  <button key={u} type="button" onClick={() => handleUnitChange(u)} aria-pressed={unit === u} className={`min-h-10 px-3.5 rounded-full text-sm font-semibold cursor-pointer ${unit === u ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>{u}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <span className={field}>
              <label htmlFor="rm-weight-input">{isEn ? 'Weight you lifted' : 'Peso que levantaste'}</label>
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
            </span>
            <div className="flex items-center justify-between gap-2 rounded-full bg-secondary p-1.5">
              <button type="button" onClick={() => stepWeight(-1)} aria-label={isEn ? 'Decrease weight' : 'Disminuir peso'} className={`${roundBtn} !bg-card`}><Glyph name="remove" /></button>
              <span className="flex items-baseline justify-center gap-1 min-w-0">
                <input id="rm-weight-input" type="number" min="0" max="500" step="0.5" inputMode="decimal" value={weight || ''} placeholder="0" onChange={(e) => setWeight(Math.min(500, Math.max(0, parseFloat(e.target.value) || 0)))} style={{ width: `${Math.max(2, String(weight || 0).length) + 0.6}ch` }} className={stepInput} />
                <span className="text-sm font-semibold text-muted-foreground">{unit}</span>
              </span>
              <button type="button" onClick={() => stepWeight(1)} aria-label={isEn ? 'Increase weight' : 'Aumentar peso'} className={`${roundBtn} !bg-card`}><Glyph name="add" /></button>
            </div>
            {suggestedWeights.length > 0 && (
              <>
                <span id="rm-suggested-label" className="text-sm text-muted-foreground text-pretty">{isEn ? 'Common weights: if it’s your first time, start with the lightest.' : 'Pesos comunes: si es tu primera vez, empieza por los más ligeros.'}</span>
                <div role="group" aria-labelledby="rm-suggested-label" className="flex flex-wrap gap-2">
                  {suggestedWeights.map((w) => <button key={w} type="button" onClick={() => setWeight(w)} aria-pressed={w === weight} aria-label={`${num(w)} ${unit}`} className={`${softPill(w === weight)} tabular-nums`}>{num(w)}</button>)}
                </div>
              </>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <span className={field}>
              <label htmlFor="rm-reps-input">{isEn ? 'Reps you completed' : 'Repeticiones que hiciste'}</label>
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
            </span>
            <div className="flex items-center justify-between gap-2 rounded-full bg-secondary p-1.5">
              <button type="button" onClick={() => setReps((r) => Math.max(1, r - 1))} aria-label={isEn ? 'Decrease reps' : 'Disminuir repeticiones'} className={`${roundBtn} !bg-card`}><Glyph name="remove" /></button>
              <span className="flex items-baseline justify-center gap-1 min-w-0">
                <input id="rm-reps-input" type="number" min="1" max="30" step="1" inputMode="numeric" value={reps || ''} onChange={(e) => setReps(Math.min(30, Math.max(1, parseInt(e.target.value, 10) || 1)))} style={{ width: `${String(reps).length + 0.6}ch` }} className={stepInput} />
                <span className="text-sm font-semibold text-muted-foreground">reps</span>
              </span>
              <button type="button" onClick={() => setReps((r) => Math.min(30, r + 1))} aria-label={isEn ? 'Increase reps' : 'Aumentar repeticiones'} className={`${roundBtn} !bg-card`}><Glyph name="add" /></button>
            </div>
            <span className={`text-sm leading-snug flex items-center gap-1.5 ${calculation.isHighRepWarning ? 'text-durazno-ink font-semibold' : 'text-muted-foreground'}`}>
              <Glyph name={calculation.isHighRepWarning ? 'warning' : 'check_circle'} className="!text-lg" />
              {calculation.isHighRepWarning
                ? (isEn ? 'Over 7 reps: estimate is less accurate.' : 'Más de 7 reps: el resultado es menos preciso.')
                : (isEn ? 'Ideal: between 3 and 7 reps.' : 'Lo ideal: entre 3 y 7 repeticiones.')}
            </span>
          </div>
        </div>

        <div className="rounded-[32px] bg-rosa-soft p-5 sm:p-7 flex flex-col gap-5 min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div aria-live="polite">
              <p className="flex items-center gap-1 text-[15px] font-semibold text-foreground">
                {headline}
                {target === 'today' && (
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
                )}
              </p>
              <p className="text-6xl sm:text-7xl font-semibold tracking-tighter tabular-nums text-foreground leading-none mt-2">{hasWeight ? num(shownLoad) : '—'}<span className="ml-1.5 text-xl tracking-normal text-muted-foreground">{unit}</span></p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                {isEn ? 'Your estimated 1RM' : 'Tu 1RM estimado'}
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
              </p>
              <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">{hasWeight ? `≈ ${fmt(calculation.oneRepMax)}` : '—'} {unit}</p>
              {hasWeight && <p className="text-sm text-muted-foreground tabular-nums">{isEn ? 'from your set of' : 'con tu serie de'} {fmt(weight)} {unit} × {reps}</p>}
            </div>
          </div>

          <div className="text-center">
            <LoadDrawing equipment={loadType} kg={hasWeight ? shownLoad : 0} unit={unit} className="w-full max-h-40" />
            <p className="text-sm font-semibold text-foreground mt-2">{howTo}</p>
          </div>

          <p className="text-sm text-foreground text-pretty">
            {goal
              ? `${goal.reps} reps, ${isEn ? 'rest' : 'descanso'} ${calculation.targetLoads[goal.key].restMinutes}. ${goal.hint}`
              : target === 'today'
                ? `${phaseRec.reps}, ${phaseRec.percentage}% ${isEn ? 'of your 1RM' : 'de tu 1RM'}. ${isEn ? (PHASE_GUIDANCE_EN[phaseKeyNormalized] || phaseRec.guidance) : phaseRec.guidance}`
                : target === reps
                  ? (isEn ? 'This is the set you entered.' : 'Es la serie que escribiste.')
                  : (isEn ? `${rowFor?.percentage}% of your 1RM: you will reach near your limit.` : `${rowFor?.percentage}% de tu 1RM: llegarás casi al límite.`)}{' '}
            {isEn ? 'Rounded to gym plates.' : 'Redondeado a discos reales.'}
          </p>

          <div>
            <p id="rm-reps-label" className="text-[15px] font-semibold text-foreground mb-2">{isEn ? 'Weight for each number of reps' : 'Peso para cada número de repeticiones'}</p>
            <div role="group" aria-labelledby="rm-reps-label" className="grid grid-cols-4 gap-2">
              {repTable.map((row) => {
                const on = target === row.reps;
                const own = row.reps === reps;
                return (
                  <button key={row.reps} type="button" aria-pressed={on} onClick={() => setTarget(row.reps)} className={`min-h-20 rounded-3xl px-1 flex flex-col items-center justify-center gap-0.5 text-xs cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-card text-muted-foreground'}`}>
                    <span>{row.reps} {row.reps === 1 ? 'rep' : 'reps'}</span>
                    <span className={`text-xl font-semibold tracking-tight tabular-nums ${on ? '' : 'text-foreground'}`}>{own ? fmt(weight) : fmtLoad(row.load)}</span>
                    <span className="tabular-nums">{own ? (isEn ? 'your set' : 'tu serie') : `${row.percentage}%`}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {currentPhaseKey && target !== 'today' && (
            <button type="button" onClick={() => setTarget('today')} className="self-start inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-vino hover:underline underline-offset-4 cursor-pointer"><Glyph name="today" className="!text-lg" />{isEn ? 'See my load for today' : 'Ver mi carga para hoy'}</button>
          )}
        </div>
      </div>

      <div>
        <h4 className="mb-3 text-xl font-semibold tracking-tight text-foreground">{isEn ? 'By goal' : 'Según tu objetivo'}</h4>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {goals.map((g) => {
            const t = calculation.targetLoads[g.key];
            const tint = TINT[GOAL_TINT[g.key]];
            const on = target === g.key;
            return (
              <button key={g.key} type="button" aria-pressed={on} onClick={() => setTarget(g.key)} className={`rounded-card p-5 flex flex-col gap-3 text-left cursor-pointer ${tint.soft} ${on ? `ring-2 ring-inset ${tint.ring}` : ''}`}>
                <span className="flex items-center gap-2.5 text-base font-semibold text-foreground">
                  <span aria-hidden className={`size-10 rounded-full grid place-items-center shrink-0 ${tint.solid} ${onSolid}`}><Glyph name={g.icon} /></span>
                  {g.title}
                </span>
                <span className="text-4xl font-semibold tracking-tight tabular-nums text-foreground leading-none">{fmtLoad(t.load)}<span className="ml-1.5 text-sm tracking-normal text-muted-foreground">{unit}, {t.percentage}%</span></span>
                <span className="text-sm text-foreground text-pretty">{g.reps} reps, {isEn ? 'rest' : 'descanso'} {t.restMinutes}. {g.hint}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={`${card} !bg-secondary !p-4 sm:!p-5`}>
        <button type="button" onClick={() => setShowScienceInfo(!showScienceInfo)} aria-expanded={showScienceInfo} aria-controls="rm-science-panel" className="w-full min-h-11 flex items-center justify-between gap-3 text-[15px] font-semibold text-foreground text-left cursor-pointer">
          <span className="flex items-center gap-3">
            <Glyph name="school" className="!text-2xl text-rosa" />
            {isEn ? 'Why rest 2 to 3 minutes and calculate indirectly?' : '¿Por qué descansar 2 a 3 minutos y calcular de forma indirecta?'}
          </span>
          <Glyph name="expand_more" className={`!text-2xl text-muted-foreground transition-transform ${showScienceInfo ? 'rotate-180' : ''}`} />
        </button>
        {showScienceInfo && (
          <div id="rm-science-panel" className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4">
            {science.map((item) => (
              <div key={item.title} className="flex flex-col gap-1.5">
                <h5 className="flex items-center gap-2 text-[15px] font-semibold text-foreground"><Glyph name={item.icon} className="!text-xl text-rosa" />{item.title}</h5>
                <p className="text-sm text-muted-foreground leading-relaxed text-pretty">{item.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
