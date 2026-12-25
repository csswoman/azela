'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { card, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { mealTitle, type MealAnalysis, type MealPoint, type Range } from '@/lib/nutrition/mealAnalysis';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { ingredientSwaps } from '@/lib/nutrition/glycemicImpact';
import { GlucoseCurveChart } from './GlucoseCurveChart';
import { PmosImpactPills } from './PmosImpactPills';
import { useAppStore } from '@/stores/appStore';
import {
  DISCOMFORT_OPTIONS,
  hasAnyFeedback,
  SATIETY_OPTIONS,
  SATISFACTION_OPTIONS,
  saveMealFeedbackEntry,
  toggleDiscomfort,
  type DigestiveDiscomfort,
  type SatietyLevel,
  type SatisfactionLevel,
} from '@/lib/nutrition/mealFeedback';

interface MealAnalysisResultProps {
  result: MealAnalysis;
  isEs: boolean;
  /** Names the score after PMOS; otherwise it is a blood-sugar balance score. */
  pmos: boolean;
  /** Photo of the plate, when there is one. */
  image?: string | null;
  /** When it was analyzed, already formatted. */
  when?: string | null;
  onDelete?: () => void;
  /** Logs the meal on today; resolves false if it could not be saved. */
  onAddToDay?: () => Promise<boolean>;
  /** The meal already counts toward today. */
  inToday?: boolean;
  onSaveRecipe?: () => Promise<void>;
}

const scoreStroke = (value: number) => (value >= 7 ? 'stroke-verde' : value >= 6 ? 'stroke-durazno' : 'stroke-rosa');

/** A 1-10 score inside its ring. */
export const ScoreRing: React.FC<{ value: number; label: string; className?: string; width?: number }> = ({ value, label, className = 'size-[52px] text-lg', width = 10 }) => (
  <span role="img" aria-label={`${label}: ${value}/10`} className="shrink-0">
    <ProgressRing value={value} goal={10} stroke={scoreStroke(value)} width={width} className={className}>
      <b className="font-semibold text-foreground tabular-nums">{value}</b>
    </ProgressRing>
  </span>
);

const mid = (r: Range) => (r.min + r.max) / 2;
const hasNumbers = (p: MealPoint) => /\d|\bkcal\b/i.test(p.title + p.detail);

const PointList: React.FC<{ points: MealPoint[] }> = ({ points }) => (
  <ul className="flex flex-col gap-3">
    {points.map((p, i) => (
      <li key={i} className="flex flex-col gap-0.5">
        {p.title && <span className="text-sm font-semibold text-foreground">{p.title}</span>}
        {p.detail && <p className="text-sm text-foreground/80 text-pretty">{p.detail}</p>}
      </li>
    ))}
  </ul>
);

/** Full analysis of one plate: photo, score, PMOS profile, macros, highlights, foods and actions. */
export const MealAnalysisResult: React.FC<MealAnalysisResultProps> = ({
  result, isEs, pmos, image, when, onDelete, onAddToDay, inToday = false, onSaveRecipe,
}) => {
  const { hideNumbers } = useDisplayPrefs();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dayState, setDayState] = useState<'idle' | 'busy' | 'error'>('idle');
  const [recipeState, setRecipeState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [satiety, setSatiety] = useState<SatietyLevel | null>(null);
  const [satisfaction, setSatisfaction] = useState<SatisfactionLevel | null>(null);
  const [discomforts, setDiscomforts] = useState<DigestiveDiscomfort[]>([]);
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  const { foods, score, fiber, sugars } = result;
  const { calories, macros, protein } = hideNumbers ? { calories: null, macros: null, protein: null } : result;
  const summary = hideNumbers ? '' : result.summary;
  const micronutrients = hideNumbers ? [] : result.micronutrients;
  const title = mealTitle(result) || (isEs ? 'Tu plato' : 'Your meal');
  const fmt = (r: Range) => (r.min === r.max ? `${r.min}` : isEs ? `${r.min} a ${r.max}` : `${r.min}–${r.max}`);

  const unique = (points: MealPoint[]) => points.filter((p, i, all) => all.findIndex((o) => o.title === p.title) === i);
  const strengths = (score?.reasons ?? []).filter((r) => r.positive && (!hideNumbers || !hasNumbers(r)));
  const suggestions = unique([
    ...ingredientSwaps(foods.map((food) => food.name), isEs),
    ...result.suggestions.filter((p) => !hideNumbers || !hasNumbers(p)),
  ]);
  // Without swaps, what lowered the score is still worth knowing for next time.
  const nextTime = suggestions.length ? suggestions : (score?.reasons ?? []).filter((r) => !r.positive && (!hideNumbers || !hasNumbers(r)));

  const balance = result.macroBalance ?? result.macros;
  const scoreLabel = pmos ? (isEs ? 'Puntaje SOMP' : 'PMOS score') : (isEs ? 'Equilibrio' : 'Balance score');

  // Share of calories from each macro (4/4/9 kcal per gram), for the rings.
  const displayedMacros = hideNumbers ? null : macros;
  const macroItems = displayedMacros ? [
    { key: 'protein', label: isEs ? 'Proteína' : 'Protein', range: displayedMacros.protein, kcal: mid(displayedMacros.protein) * 4, stroke: 'stroke-rosa' },
    { key: 'carbs', label: isEs ? 'Carbohidratos' : 'Carbs', range: displayedMacros.carbs, kcal: mid(displayedMacros.carbs) * 4, stroke: 'stroke-durazno' },
    { key: 'fat', label: isEs ? 'Grasas' : 'Fat', range: displayedMacros.fat, kcal: mid(displayedMacros.fat) * 9, stroke: 'stroke-verde' },
  ] : [];
  const macroTotal = macroItems.reduce((sum, m) => sum + m.kcal, 0) || 1;
  const pct = (kcal: number) => Math.round((kcal / macroTotal) * 100);

  const addToDay = async () => {
    if (!onAddToDay || dayState === 'busy') return;
    setDayState('busy');
    setDayState((await onAddToDay()) ? 'idle' : 'error');
  };
  const saveRecipe = async () => {
    if (!onSaveRecipe || recipeState === 'busy' || recipeState === 'done') return;
    setRecipeState('busy');
    try { await onSaveRecipe(); setRecipeState('done'); } catch { setRecipeState('error'); }
  };

  const sectionTitle = 'flex items-center gap-1.5 text-base font-semibold text-foreground text-balance';

  return (
    <article aria-labelledby="meal-analysis-title" aria-live="polite" className={`${card} flex flex-col gap-5 min-w-0`}>
      {/* Header: dish, verdict, when and delete */}
      <header className="flex flex-wrap items-start gap-x-4 gap-y-3">
        {image && <RoundPhoto src={image} className="size-20 sm:size-[120px]" iconSize={34} />}
        <div className="flex-1 min-w-40 self-center">
          <h2 id="meal-analysis-title" className="text-xl sm:text-[26px] font-semibold leading-tight tracking-tight text-foreground text-balance">{title}</h2>
          {summary && <p className="mt-1.5 text-sm text-muted-foreground text-pretty">{summary}</p>}
          {when && <p className="mt-0.5 text-sm text-muted-foreground">{when}</p>}
        </div>
        {onDelete && !confirmDelete && (
          <button type="button" onClick={() => setConfirmDelete(true)} aria-label={isEs ? 'Borrar análisis' : 'Delete analysis'} className={roundBtn}>
            <Icon name="delete" size={19} />
          </button>
        )}
        {onDelete && confirmDelete && (
          <div className="w-full flex flex-wrap items-center gap-2 rounded-[26px] bg-secondary p-3 pl-4">
            <span className="flex-1 min-w-40 text-sm font-medium text-foreground">{isEs ? '¿Borrar este análisis?' : 'Delete this analysis?'}</span>
            <button type="button" onClick={onDelete} className="min-h-11 px-4 rounded-full bg-destructive text-destructive-foreground text-sm font-semibold hover:bg-destructive/90 cursor-pointer">
              {isEs ? 'Sí, borrar' : 'Yes, delete'}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className={`${softBtn} !bg-card`}>{isEs ? 'Cancelar' : 'Cancel'}</button>
          </div>
        )}
      </header>

      {/* Score and calories */}
      {(calories || (!hideNumbers && score)) && (
        <div className="flex items-center gap-4">
          {!hideNumbers && score && <ScoreRing value={score.value} label={scoreLabel} className="size-[88px] text-3xl" />}
          <div className="min-w-0 text-foreground">
            {!hideNumbers && score && (
              <p className="flex items-center gap-1 font-semibold">
                {isEs ? `${scoreLabel}: ${score.value} de 10` : `${scoreLabel}: ${score.value} of 10`}
                <InfoTooltip label={isEs ? 'Qué significa el puntaje' : 'What the score means'}>
                  <p>
                    {pmos
                      ? (isEs
                          ? 'De 0 a 10, qué tan bien ayuda este plato a mantener estable la glucosa y la insulina, algo clave con SOMP. 7 o más es bueno, 4 a 6 es regular y menos de 4 conviene mejorarlo.'
                          : 'From 0 to 10, how well this plate keeps blood sugar and insulin steady, which matters with PCOS. 7 or more is good, 4 to 6 is fair, below 4 is worth improving.')
                      : (isEs
                          ? 'De 0 a 10, qué tan equilibrado es este plato para mantener estable la glucosa. 7 o más es bueno, 4 a 6 es regular y menos de 4 conviene mejorarlo.'
                          : 'From 0 to 10, how well balanced this plate is for steady blood sugar. 7 or more is good, 4 to 6 is fair, below 4 is worth improving.')}
                  </p>
                </InfoTooltip>
              </p>
            )}
            {calories && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
                {isEs ? `Unas ${fmt(calories)} kcal en total` : `About ${fmt(calories)} kcal in total`}
                <InfoTooltip label={isEs ? 'Cómo se estiman las calorías' : 'How calories are estimated'}>
                  <p>{isEs ? 'Rango aproximado basado en los datos disponibles del alimento y la porción.' : 'An approximate range based on the available food and serving data.'}</p>
                </InfoTooltip>
              </p>
            )}
          </div>
        </div>
      )}

      {(onAddToDay || inToday || onSaveRecipe) && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {inToday ? (
              <p role="status" className="flex-1 min-h-12 px-5 rounded-full bg-verde-soft text-verde-ink text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap">
                <Icon name="check_circle" size={20} />{isEs ? 'Ya cuenta en tu día' : 'Already counts toward today'}
              </p>
            ) : onAddToDay && (
              <button type="button" onClick={addToDay} disabled={dayState === 'busy'} className={`${primaryBtn} flex-1 min-h-12`}>
                <Icon name={dayState === 'busy' ? 'progress_activity' : 'edit_calendar'} size={20} className={dayState === 'busy' ? 'animate-spin' : ''} />
                {isEs ? 'Añadir a mi día' : 'Add to my day'}
              </button>
            )}
            {onSaveRecipe && (
              <button type="button" onClick={saveRecipe} disabled={recipeState === 'busy' || recipeState === 'done'} className={`${softBtn} flex-1 min-h-12`}>
                <Icon name={recipeState === 'done' ? 'check' : 'bookmark_add'} size={20} />
                {recipeState === 'done' ? (isEs ? 'Guardada en recetas' : 'Saved to recipes') : (isEs ? 'Guardar como receta' : 'Save as recipe')}
              </button>
            )}
          </div>
          {(dayState === 'error' || recipeState === 'error') && (
            <p role="alert" className="text-sm text-destructive">
              {dayState === 'error'
                ? (isEs ? 'No se pudo añadir a tu día. Inténtalo de nuevo.' : 'Could not add it to your day. Try again.')
                : (isEs ? 'No se pudo guardar la receta. Inténtalo de nuevo.' : 'Could not save the recipe. Try again.')}
            </p>
          )}
        </div>
      )}

      {/* Macros: one ring each, filled by their share of the energy */}
      {displayedMacros && (
        <section className="flex flex-col gap-3">
          <h3 className={sectionTitle}>
            {isEs ? 'Macronutrientes' : 'Macronutrients'}
            <InfoTooltip label={isEs ? 'Cómo leer los macros' : 'How to read macros'}>
              <p>{isEs ? 'Gramos estimados de cada macronutriente. El porcentaje es la parte de la energía del plato que aporta cada uno (proteína y carbohidratos 4 kcal/g, grasas 9 kcal/g).' : 'Estimated grams of each macronutrient. The percentage is the share of the plate’s energy each one provides (protein and carbs 4 kcal/g, fat 9 kcal/g).'}</p>
            </InfoTooltip>
          </h3>
          <ul className="grid grid-cols-3 gap-2 text-center">
            {macroItems.map((m) => (
              <li key={m.key} className="flex flex-col items-center min-w-0">
                <ProgressRing value={pct(m.kcal)} goal={100} stroke={m.stroke} className="size-[84px]">
                  <span className="font-semibold text-foreground tabular-nums">{pct(m.kcal)} %</span>
                  <span className="sr-only">{isEs ? 'de la energía' : 'of energy'}</span>
                </ProgressRing>
                <span className="mt-1.5 text-[17px] font-semibold tracking-tight text-foreground tabular-nums">{fmt(m.range)} g</span>
                <span className="text-[13px] text-muted-foreground">{m.label}</span>
              </li>
            ))}
          </ul>
          {protein && (
            <p className="flex gap-2 text-sm text-muted-foreground text-pretty">
              <Icon name={protein.status === 'ok' ? 'check_circle' : 'info'} size={18} className={`shrink-0 mt-px ${protein.status === 'ok' ? 'text-verde-ink' : 'text-durazno-ink'}`} />
              <span><span className="font-semibold text-foreground">{isEs ? 'Proteína por comida: ' : 'Protein per meal: '}</span>{protein.message}</span>
            </p>
          )}
        </section>
      )}

      {pmos && (
        <PmosImpactPills variant="cards" isEs={isEs} ingredients={[...foods.map((food) => food.name), ...(result.ingredients ?? [])]}
          carbs={balance ? mid(balance.carbs) : null} fiber={fiber ? mid(fiber) : null} sugars={sugars ? mid(sugars) : null} />
      )}

      {hideNumbers && fiber && (
        <p className="text-sm text-muted-foreground">{mid(fiber) > 0 ? (isEs ? 'Este plato aporta fibra.' : 'This plate contains fiber.') : (isEs ? 'Sin fibra estimada.' : 'No estimated fiber.')}</p>
      )}

      {/* What adds up and what to try next time */}
      {(strengths.length > 0 || nextTime.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {strengths.length > 0 && (
            <section className="rounded-2xl bg-leaf-soft p-5 flex flex-col gap-4">
              <h3 className="flex items-center gap-2 text-base font-semibold text-leaf">
                <Icon name="thumb_up" size={22} />{isEs ? 'Lo que suma' : 'What adds up'}
              </h3>
              <PointList points={strengths} />
            </section>
          )}
          {nextTime.length > 0 && (
            <section className="rounded-2xl bg-peach p-5 flex flex-col gap-4">
              <h3 className="flex items-center gap-2 text-base font-semibold text-sun-ink">
                <Icon name="lightbulb" size={22} />{isEs ? 'Para la próxima' : 'Next time'}
              </h3>
              <PointList points={nextTime} />
            </section>
          )}
        </div>
      )}

      {/* Foods on the plate and micronutrients */}
      {(foods.length > 0 || micronutrients.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-4">
          {foods.length > 0 && (
            <section className="flex flex-col gap-2 min-w-0">
              <h3 className={sectionTitle}>{isEs ? 'En tu plato' : 'On your plate'}</h3>
              <ul className="flex flex-col">
                {foods.map((f, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 py-2">
                    <div className="flex flex-col min-w-0">
                      <span className="text-sm font-semibold text-foreground">{f.name}</span>
                      {f.portion && <span className="text-sm text-muted-foreground">{f.portion}</span>}
                    </div>
                    {!hideNumbers && f.kcal && <span className="text-sm text-muted-foreground tabular-nums whitespace-nowrap">~{fmt(f.kcal)} kcal</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {micronutrients.length > 0 && (
            <section className="flex flex-col gap-2 min-w-0">
              <h3 className={sectionTitle}>{isEs ? 'Micronutrientes destacados' : 'Micronutrient highlights'}</h3>
              <ul className="flex flex-col">
                {micronutrients.map((m, i) => (
                  <li key={i} className="flex flex-col gap-1 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-foreground">{m.nutrient}</span>
                      {m.sources && <span className="text-xs rounded-full bg-secondary px-2.5 py-1 text-muted-foreground">{m.sources}</span>}
                    </div>
                    {m.benefit && <p className="text-sm text-muted-foreground text-pretty">{m.benefit}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Optional qualitative post-meal feedback (compatible with number-free mode) */}
      <details className="group rounded-2xl bg-secondary">
        <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-12 px-5 flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
          <span>
            {isEs ? '¿Cómo te sentó esta comida? (opcional)' : 'How did this meal feel? (optional)'}
            {feedbackSaved && (
              <span className="ml-2 text-xs font-semibold text-leaf">
                {isEs ? '· Guardado' : '· Saved'}
              </span>
            )}
          </span>
          <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-5 pb-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">{isEs ? 'Saciedad' : 'Satiety'}</span>
            <div className="flex flex-wrap gap-1.5">
              {SATIETY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={satiety === opt.id}
                  onClick={() => { setSatiety((prev) => (prev === opt.id ? null : opt.id)); setFeedbackSaved(false); }}
                  className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                    satiety === opt.id
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-foreground border-border hover:bg-accent'
                  }`}
                >
                  {isEs ? opt.es : opt.en}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">{isEs ? 'Satisfacción' : 'Satisfaction'}</span>
            <div className="flex flex-wrap gap-1.5">
              {SATISFACTION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={satisfaction === opt.id}
                  onClick={() => { setSatisfaction((prev) => (prev === opt.id ? null : opt.id)); setFeedbackSaved(false); }}
                  className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                    satisfaction === opt.id
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-foreground border-border hover:bg-accent'
                  }`}
                >
                  {isEs ? opt.es : opt.en}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">{isEs ? 'Molestias digestivas' : 'Digestive discomfort'}</span>
            <div className="flex flex-wrap gap-1.5">
              {DISCOMFORT_OPTIONS.map((opt) => {
                const active = discomforts.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => { setDiscomforts((prev) => toggleDiscomfort(prev, opt.id)); setFeedbackSaved(false); }}
                    className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-card text-foreground border-border hover:bg-accent'
                    }`}
                  >
                    {isEs ? opt.es : opt.en}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-muted-foreground">
              {isEs ? 'Se guarda en este dispositivo, sin números.' : 'Saved on this device, without numbers.'}
            </span>
            <button
              type="button"
              disabled={!hasAnyFeedback({ satiety, satisfaction, discomforts })}
              onClick={() => {
                const saved = saveMealFeedbackEntry(userId, { mealTitle: title, satiety, satisfaction, discomforts });
                if (saved) setFeedbackSaved(true);
              }}
              className="min-h-9 px-4 rounded-full bg-card border border-border text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
            >
              {feedbackSaved ? (isEs ? 'Guardado' : 'Saved') : (isEs ? 'Guardar sensación' : 'Save feeling')}
            </button>
          </div>
        </div>
      </details>

      {/* Estimated glucose curve, on demand */}
      {!hideNumbers && macros && fiber && sugars && (
        <details className="group rounded-2xl bg-secondary">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden min-h-12 px-5 flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
            {isEs ? 'Ver curva de glucosa estimada' : 'See estimated glucose curve'}
            <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-2 pb-2">
            <GlucoseCurveChart carbs={mid(macros.carbs)} fiber={mid(fiber)} sugars={mid(sugars)} protein={mid(macros.protein)} fat={mid(macros.fat)} isEs={isEs} />
          </div>
        </details>
      )}

      <p className="text-xs text-muted-foreground text-center text-pretty">
        {isEs ? 'Los valores pueden variar según el alimento, la preparación y la porción.' : 'Values can vary with the food, preparation, and serving size.'}
      </p>
    </article>
  );
};
