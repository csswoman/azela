'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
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

/** Ring, number and chip colors for a 1-10 score. */
export function scoreTone(value: number) {
  if (value >= 7) return { text: 'text-leaf', ring: 'var(--leaf)', chip: 'bg-leaf-soft text-leaf' };
  if (value >= 6) return { text: 'text-sun-ink', ring: 'var(--sun)', chip: 'bg-peach text-sun-ink' };
  return { text: 'text-blossom', ring: 'var(--blossom)', chip: 'bg-blossom-soft text-blossom' };
}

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
  const tone = score ? scoreTone(score.value) : null;
  const scoreLabel = pmos ? (isEs ? 'Puntaje SOMP' : 'PMOS score') : (isEs ? 'Equilibrio' : 'Balance score');

  // Share of calories from each macro (4/4/9 kcal per gram), for the split bar.
  const displayedMacros = hideNumbers ? null : macros;
  const macroItems = displayedMacros ? [
    { key: 'protein', label: isEs ? 'Proteína' : 'Protein', range: displayedMacros.protein, kcal: mid(displayedMacros.protein) * 4, bg: 'bg-blossom', border: 'border-t-blossom' },
    { key: 'carbs', label: isEs ? 'Carbohidratos' : 'Carbs', range: displayedMacros.carbs, kcal: mid(displayedMacros.carbs) * 4, bg: 'bg-sun', border: 'border-t-sun' },
    { key: 'fat', label: isEs ? 'Grasas' : 'Fat', range: displayedMacros.fat, kcal: mid(displayedMacros.fat) * 9, bg: 'bg-leaf', border: 'border-t-leaf' },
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
    <article aria-labelledby="meal-analysis-title" aria-live="polite" className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-7 flex flex-col gap-6 min-w-0">
      {/* Header: dish, when and delete */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="meal-analysis-title" className="text-foreground text-xl sm:text-2xl font-semibold text-balance">{title}</h3>
          {when && <p className="text-sm text-muted-foreground">{when}</p>}
        </div>
        {onDelete && (confirmDelete ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-sm text-foreground">{isEs ? '¿Borrar este análisis?' : 'Delete this analysis?'}</span>
            <button type="button" onClick={onDelete} className="min-h-10 px-4 rounded-full bg-destructive text-destructive-foreground text-sm font-semibold hover:bg-destructive/90">
              {isEs ? 'Sí, borrar' : 'Yes, delete'}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="min-h-10 px-4 rounded-full bg-secondary text-foreground text-sm font-medium hover:bg-accent">
              {isEs ? 'Cancelar' : 'Cancel'}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} aria-label={isEs ? 'Borrar análisis' : 'Delete analysis'}
            className="shrink-0 size-12 inline-flex items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors">
            <Icon name="delete" size={20} />
          </button>
        ))}
      </header>

      {image && (
        <img src={image} alt={isEs ? `Foto de ${title}` : `Photo of ${title}`} className="w-full aspect-[16/9] max-h-80 rounded-2xl object-cover bg-secondary" />
      )}

      {/* Overview: score, verdict and calories */}
      {(summary || calories || (!hideNumbers && score)) && (
        <section className="rounded-2xl bg-secondary p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-7">
          {!hideNumbers && score && tone && (
            <div className="flex flex-col items-center gap-2 shrink-0 self-center">
              <div
                role="img"
                aria-label={`${scoreLabel}: ${score.value}/10`}
                className="size-32 rounded-full grid place-items-center"
                style={{ background: `conic-gradient(${tone.ring} ${score.value * 10}%, var(--border) 0)` }}
              >
                <div className="size-[108px] rounded-full bg-secondary grid place-items-center">
                  <span className={`text-5xl font-semibold tabular-nums ${tone.text}`}>
                    {score.value}<span className="text-base text-muted-foreground font-medium">/10</span>
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
                {scoreLabel}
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
              </span>
            </div>
          )}
          <div className="flex flex-col gap-3 min-w-0">
            {summary && <p className="text-foreground text-base leading-relaxed text-pretty">{summary}</p>}
            {calories && (
              <span className="self-start inline-flex items-center gap-2 rounded-full bg-card pl-4 pr-2 py-2 text-base font-medium text-foreground tabular-nums">
                <Icon name="local_fire_department" size={18} className="text-coral" />
                ~{fmt(calories)} kcal
                <InfoTooltip label={isEs ? 'Cómo se estiman las calorías' : 'How calories are estimated'}>
                  <p>{isEs ? 'Rango aproximado basado en los datos disponibles del alimento y la porción.' : 'An approximate range based on the available food and serving data.'}</p>
                </InfoTooltip>
              </span>
            )}
          </div>
        </section>
      )}

      {pmos && (
        <PmosImpactPills variant="cards" isEs={isEs} ingredients={[...foods.map((food) => food.name), ...(result.ingredients ?? [])]}
          carbs={balance ? mid(balance.carbs) : null} fiber={fiber ? mid(fiber) : null} sugars={sugars ? mid(sugars) : null} />
      )}

      {/* Macros: split bar and one card each */}
      {displayedMacros && (
        <section className="flex flex-col gap-3">
          <h4 className={sectionTitle}>
            {isEs ? 'Macronutrientes' : 'Macronutrients'}
            {!hideNumbers && (
              <InfoTooltip label={isEs ? 'Cómo leer los macros' : 'How to read macros'}>
                <p>{isEs ? 'Gramos estimados de cada macronutriente. El porcentaje es la parte de la energía del plato que aporta cada uno (proteína y carbohidratos 4 kcal/g, grasas 9 kcal/g).' : 'Estimated grams of each macronutrient. The percentage is the share of the plate’s energy each one provides (protein and carbs 4 kcal/g, fat 9 kcal/g).'}</p>
              </InfoTooltip>
            )}
          </h4>
          <div className="flex gap-1 h-2.5" aria-hidden="true">
            {macroItems.map((m) => (
              <div key={m.key} className={`${m.bg} rounded-full`} style={{ width: `${(m.kcal / macroTotal) * 100}%` }} />
            ))}
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:gap-3">
            {macroItems.map((m) => (
              <li key={m.key} className="rounded-2xl bg-secondary px-3 sm:px-5 py-3 sm:py-4 flex flex-col gap-1 min-w-0">
                <span className={`h-1 w-8 rounded-full ${m.bg} mb-1`} aria-hidden="true" />
                <span className="text-xs sm:text-sm text-muted-foreground truncate">{m.label}</span>
                {!hideNumbers && <span className="text-xl sm:text-3xl font-semibold text-foreground tabular-nums">{fmt(m.range)} g</span>}
                <span className="text-xs sm:text-sm text-muted-foreground tabular-nums">
                  {hideNumbers ? `${pct(m.kcal)} %` : isEs ? `${pct(m.kcal)} % de la energía` : `${pct(m.kcal)}% of energy`}
                </span>
              </li>
            ))}
          </ul>
          {protein && (
            <p className="flex gap-2 text-sm text-muted-foreground text-pretty">
              <Icon name={protein.status === 'ok' ? 'check_circle' : 'info'} size={18} className={`shrink-0 mt-px ${protein.status === 'ok' ? 'text-leaf' : 'text-sun-ink'}`} />
              <span><span className="font-semibold text-foreground">{isEs ? 'Proteína por comida: ' : 'Protein per meal: '}</span>{protein.message}</span>
            </p>
          )}
        </section>
      )}

      {hideNumbers && fiber && (
        <p className="text-sm text-muted-foreground">{mid(fiber) > 0 ? (isEs ? 'Este plato aporta fibra.' : 'This plate contains fiber.') : (isEs ? 'Sin fibra estimada.' : 'No estimated fiber.')}</p>
      )}

      {/* What adds up and what to try next time */}
      {(strengths.length > 0 || nextTime.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {strengths.length > 0 && (
            <section className="rounded-2xl bg-leaf-soft p-5 flex flex-col gap-4">
              <h4 className="flex items-center gap-2 text-base font-semibold text-leaf">
                <Icon name="thumb_up" size={22} />{isEs ? 'Lo que suma' : 'What adds up'}
              </h4>
              <PointList points={strengths} />
            </section>
          )}
          {nextTime.length > 0 && (
            <section className="rounded-2xl bg-peach p-5 flex flex-col gap-4">
              <h4 className="flex items-center gap-2 text-base font-semibold text-sun-ink">
                <Icon name="lightbulb" size={22} />{isEs ? 'Para la próxima' : 'Next time'}
              </h4>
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
              <h4 className={sectionTitle}>{isEs ? 'En tu plato' : 'On your plate'}</h4>
              <ul className="flex flex-col divide-y divide-border border-b border-border">
                {foods.map((f, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 py-3">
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
              <h4 className={sectionTitle}>{isEs ? 'Micronutrientes destacados' : 'Micronutrient highlights'}</h4>
              <ul className="flex flex-col divide-y divide-border border-b border-border">
                {micronutrients.map((m, i) => (
                  <li key={i} className="flex flex-col gap-1 py-3">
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

      {(onAddToDay || inToday || onSaveRecipe) && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-col sm:flex-row gap-3">
            {inToday ? (
              <p role="status" className="flex-1 min-h-14 px-6 rounded-full bg-leaf-soft text-leaf font-semibold inline-flex items-center justify-center gap-2">
                <Icon name="check_circle" size={22} />{isEs ? 'Ya cuenta en tu día' : 'Already counts toward today'}
              </p>
            ) : onAddToDay && (
              <button type="button" onClick={addToDay} disabled={dayState === 'busy'}
                className="flex-1 min-h-14 px-6 rounded-full bg-bud text-primary-foreground font-semibold inline-flex items-center justify-center gap-2 hover:bg-bud/90 transition-colors disabled:opacity-60">
                <Icon name={dayState === 'busy' ? 'progress_activity' : 'edit_calendar'} size={22} className={dayState === 'busy' ? 'animate-spin' : ''} />
                {isEs ? 'Añadir a mi día' : 'Add to my day'}
              </button>
            )}
            {onSaveRecipe && (
              <button type="button" onClick={saveRecipe} disabled={recipeState === 'busy' || recipeState === 'done'}
                className="min-h-14 px-6 rounded-full bg-secondary text-foreground font-semibold inline-flex items-center justify-center gap-2 hover:bg-accent transition-colors disabled:opacity-80">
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

      <p className="text-xs text-muted-foreground text-center text-pretty">
        {isEs ? 'Los valores pueden variar según el alimento, la preparación y la porción.' : 'Values can vary with the food, preparation, and serving size.'}
      </p>
    </article>
  );
};
