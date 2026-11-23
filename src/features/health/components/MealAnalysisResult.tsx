'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { formatRange, type MealAnalysis, type Range } from '@/lib/nutrition/mealAnalysis';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { ingredientSwaps } from '@/lib/nutrition/glycemicImpact';
import { GlucoseCurveChart } from './GlucoseCurveChart';
import { PmosImpactPills } from './PmosImpactPills';
import { GlycemicScoreBadge } from './GlycemicScoreBadge';

interface MealAnalysisResultProps {
  result: MealAnalysis;
  isEs: boolean;
  /** Names the score after PMOS; otherwise it is a blood-sugar balance score. */
  pmos: boolean;
}

const card = 'bg-card rounded-xl border border-border p-5 sm:p-6 flex flex-col gap-4';

function scoreTone(value: number) {
  if (value >= 7) return { text: 'text-leaf', ring: 'var(--leaf)', soft: 'bg-leaf-soft' };
  if (value >= 4) return { text: 'text-sun-ink', ring: 'var(--sun)', soft: 'bg-sun/15' };
  return { text: 'text-coral', ring: 'var(--coral)', soft: 'bg-coral/15' };
}

const CardTitle: React.FC<{ icon: string; children: React.ReactNode; tip?: { label: string; text: string } }> = ({ icon, children, tip }) => (
  <h4 className="flex items-center gap-2 text-foreground text-base font-semibold text-balance">
    <Icon name={icon} size={20} className="text-primary shrink-0" />
    {children}
    {tip && <InfoTooltip label={tip.label}><p>{tip.text}</p></InfoTooltip>}
  </h4>
);

const mid = (r: Range) => (r.min + r.max) / 2;

/** Meal photo analysis split into cards: score, macros, foods, micronutrients and suggestions. */
export const MealAnalysisResult: React.FC<MealAnalysisResultProps> = ({ result, isEs, pmos }) => {
  const { hideNumbers } = useDisplayPrefs();
  const { foods, score, fiber, sugars, glycemicScore } = result;
  const { calories, macros, protein } = hideNumbers ? { calories: null, macros: null, protein: null } : result;
  const summary = hideNumbers ? '' : result.summary;
  const micronutrients = hideNumbers ? [] : result.micronutrients;
  const suggestions = [
    ...ingredientSwaps(foods.map((food) => food.name), isEs),
    ...result.suggestions.filter((point) => !hideNumbers || !/\d|\bkcal\b/i.test(point.title + point.detail)),
  ].filter((point, index, all) => all.findIndex((other) => other.title === point.title) === index);
  const balance = result.macroBalance ?? result.macros;
  const tone = score ? scoreTone(score.value) : null;
  const scoreLabel = pmos ? (isEs ? 'Puntuación PMOS' : 'PMOS score') : (isEs ? 'Equilibrio' : 'Balance score');

  // Share of calories from each macro (4/4/9 kcal per gram), for the split bar.
  const displayedMacros = hideNumbers ? balance : macros;
  const macroItems = displayedMacros ? [
    { key: 'protein', label: isEs ? 'Proteína' : 'Protein', range: displayedMacros.protein, kcal: mid(displayedMacros.protein) * 4, color: 'bg-blossom' },
    { key: 'carbs', label: isEs ? 'Carbohidratos' : 'Carbs', range: displayedMacros.carbs, kcal: mid(displayedMacros.carbs) * 4, color: 'bg-sun' },
    { key: 'fat', label: isEs ? 'Grasas' : 'Fat', range: displayedMacros.fat, kcal: mid(displayedMacros.fat) * 9, color: 'bg-leaf' },
  ] : [];
  const macroTotal = macroItems.reduce((sum, m) => sum + m.kcal, 0) || 1;

  const proteinTone = protein?.status === 'ok'
    ? { icon: 'check_circle', cls: 'bg-leaf-soft text-leaf' }
    : { icon: 'info', cls: 'bg-sun/15 text-sun-ink' };

  return (
    <div className="flex flex-col gap-4" aria-live="polite">
      {/* Glycemic Impact Grade Badge */}
      {glycemicScore != null && (
        <GlycemicScoreBadge scoreValue={glycemicScore} isEs={isEs} />
      )}

      {pmos && <PmosImpactPills isEs={isEs} ingredients={[...foods.map((food) => food.name), ...(result.ingredients ?? [])]}
        carbs={balance ? mid(balance.carbs) : null} fiber={fiber ? mid(fiber) : null} sugars={sugars ? mid(sugars) : null} />}

      {/* Overview: score, verdict and calories */}
      {(summary || calories || (!hideNumbers && score)) && <section className={`${card} sm:flex-row sm:items-center sm:gap-6`}>
        {!hideNumbers && score && tone && (
          <div className="flex sm:flex-col items-center gap-3 shrink-0">
            <div
              role="img"
              aria-label={`${scoreLabel}: ${score.value}/10`}
              className="relative size-24 rounded-full grid place-items-center"
              style={{ background: `conic-gradient(${tone.ring} ${score.value * 10}%, var(--border) 0)` }}
            >
              <div className="size-[80px] rounded-full bg-card grid place-items-center">
                <span className={`text-3xl font-bold tabular-nums ${tone.text}`}>
                  {score.value}<span className="text-sm text-muted-foreground font-medium">/10</span>
                </span>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground">
              {scoreLabel}
              <InfoTooltip label={isEs ? 'Qué significa la puntuación' : 'What the score means'}>
                <p>
                  {pmos
                    ? (isEs
                        ? 'De 0 a 10, qué tan bien ayuda este plato a mantener estable la glucosa y la insulina, algo clave con PMOS. 7 o más es buena, 4 a 6 es regular y menos de 4 conviene mejorarla.'
                        : 'From 0 to 10, how well this plate keeps blood sugar and insulin steady, which matters with PCOS. 7 or more is good, 4 to 6 is fair, below 4 is worth improving.')
                    : (isEs
                        ? 'De 0 a 10, qué tan equilibrado es este plato para mantener estable la glucosa. 7 o más es buena, 4 a 6 es regular y menos de 4 conviene mejorarla.'
                        : 'From 0 to 10, how well balanced this plate is for steady blood sugar. 7 or more is good, 4 to 6 is fair, below 4 is worth improving.')}
                </p>
              </InfoTooltip>
            </span>
          </div>
        )}
        <div className="flex flex-col gap-3 min-w-0">
          <h3 className="flex items-center gap-2 text-foreground text-lg font-semibold text-balance">
            <Icon name="analytics" size={22} className="text-primary" />
            {isEs ? 'Resultados del análisis' : 'Analysis results'}
          </h3>
          {summary && <p className="text-foreground/90 text-sm leading-relaxed text-pretty">{summary}</p>}
          {calories && (
            <span className="self-start inline-flex items-center gap-1.5 rounded-full bg-secondary pl-3 pr-1.5 py-1 text-sm font-medium text-foreground tabular-nums">
              <Icon name="local_fire_department" size={16} className="text-coral" />
              ~{formatRange(calories)} kcal
              <InfoTooltip label={isEs ? 'Cómo se estiman las calorías' : 'How calories are estimated'}>
                <p>{isEs ? 'Rango aproximado basado en los datos disponibles del alimento y la porción.' : 'An approximate range based on the available food and serving data.'}</p>
              </InfoTooltip>
            </span>
          )}
        </div>
      </section>}

      {/* Macros and protein per meal */}
      {displayedMacros && (
        <section className={card}>
          <CardTitle icon="bolt" tip={hideNumbers ? undefined : { label: isEs ? 'Cómo leer los macros' : 'How to read macros', text: isEs ? 'Gramos estimados de cada macronutriente. El porcentaje es la parte de las calorías del plato que aporta cada uno (proteína y carbohidratos 4 kcal/g, grasas 9 kcal/g).' : 'Estimated grams of each macronutrient. The percentage is the share of the plate’s calories each one provides (protein and carbs 4 kcal/g, fat 9 kcal/g).' }}>{isEs ? 'Macronutrientes' : 'Macronutrients'}</CardTitle>
          <div className="flex h-2.5 rounded-full overflow-hidden bg-secondary" aria-hidden="true">
            {macroItems.map((m) => (
              <div key={m.key} className={m.color} style={{ width: `${(m.kcal / macroTotal) * 100}%` }} />
            ))}
          </div>
          <ul className="grid grid-cols-3 gap-2 sm:gap-3">
            {macroItems.map((m) => (
              <li key={m.key} className="rounded-xl bg-secondary/60 px-3 py-3 flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-xs sm:text-sm text-muted-foreground">
                  <span className={`size-2.5 rounded-full shrink-0 ${m.color}`} aria-hidden="true" />
                  {m.label}
                </span>
                {!hideNumbers && <span className="text-base sm:text-lg font-semibold text-foreground tabular-nums">{formatRange(m.range)} g</span>}
                <span className="text-xs text-muted-foreground tabular-nums">{Math.round((m.kcal / macroTotal) * 100)}% {hideNumbers ? '' : isEs ? 'de las kcal' : 'of kcal'}</span>
              </li>
            ))}
          </ul>
          {protein && (
            <div className={`rounded-xl px-4 py-3 flex gap-3 ${proteinTone.cls}`}>
              <Icon name={proteinTone.icon} size={20} className="shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5">
                <span className="inline-flex items-center gap-1 text-sm font-semibold">
                  {isEs ? 'Proteína por comida' : 'Protein per meal'}
                  <InfoTooltip label={isEs ? 'Por qué importa la proteína' : 'Why protein matters'}>
                    <p>{isEs ? 'Repartir la proteína en cada comida ayuda a la saciedad y a estabilizar la glucosa. Se compara con tu meta por comida.' : 'Spreading protein across meals helps fullness and steadier blood sugar. It is compared with your per-meal target.'}</p>
                  </InfoTooltip>
                </span>
                <p className="text-sm text-foreground/90 text-pretty">{protein.message}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {hideNumbers && fiber && (
        <section className={card}>
          <CardTitle icon="restaurant">{isEs ? 'Balance del plato' : 'Meal balance'}</CardTitle>
          <p className="text-sm text-muted-foreground">{mid(fiber) > 0 ? (isEs ? 'Aporta fibra' : 'Contains fiber') : (isEs ? 'Sin fibra estimada' : 'No estimated fiber')}</p>
        </section>
      )}

      {/* Estimated Glucose Curve simulation */}
      {!hideNumbers && macros && fiber && sugars && (
        <GlucoseCurveChart
          carbs={mid(macros.carbs)}
          fiber={mid(fiber)}
          sugars={mid(sugars)}
          protein={mid(macros.protein)}
          fat={mid(macros.fat)}
          isEs={isEs}
        />
      )}

      {/* Why the score */}
      {!hideNumbers && score && score.reasons.length > 0 && (
        <section className={card}>
          <CardTitle icon="monitor_heart" tip={{ label: isEs ? 'Cómo se calcula la puntuación' : 'How the score is built', text: isEs ? 'Cada punto verde suma a la puntuación y cada advertencia la baja. Son los factores que más pesaron en este plato.' : 'Each green check adds to the score and each warning lowers it. These are the factors that weighed most on this plate.' }}>{isEs ? `Por qué tiene ${score.value}/10` : `Why it scores ${score.value}/10`}</CardTitle>
          <ul className="flex flex-col gap-3">
            {score.reasons.map((r, i) => (
              <li key={i} className="flex gap-3">
                <span className={`size-8 rounded-full grid place-items-center shrink-0 ${r.positive ? 'bg-leaf-soft text-leaf' : 'bg-sun/15 text-sun-ink'}`}>
                  <Icon name={r.positive ? 'check' : 'warning'} size={16} weight="bold" />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  {r.title && <span className="text-sm font-semibold text-foreground">{r.title}</span>}
                  {r.detail && <p className="text-sm text-muted-foreground text-pretty">{r.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-4">
        {/* Foods on the plate */}
        {foods.length > 0 && (
          <section className={card}>
            <CardTitle icon="restaurant">{isEs ? 'En tu plato' : 'On your plate'}</CardTitle>
            <ul className="flex flex-col divide-y divide-border">
              {foods.map((f, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-medium text-foreground">{f.name}</span>
                    {f.portion && <span className="text-xs text-muted-foreground">{f.portion}</span>}
                  </div>
                  {!hideNumbers && f.kcal && <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap pt-0.5">~{formatRange(f.kcal)} kcal</span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Micronutrients */}
        {micronutrients.length > 0 && (
          <section className={card}>
            <CardTitle icon="science" tip={{ label: isEs ? 'Qué son los micronutrientes' : 'What micronutrients are', text: isEs ? 'Vitaminas y minerales que aporta el plato, junto con el alimento que los contiene.' : 'Vitamins and minerals the plate provides, with the food that supplies them.' }}>{isEs ? 'Micronutrientes destacados' : 'Micronutrient highlights'}</CardTitle>
            <ul className="flex flex-col divide-y divide-border">
              {micronutrients.map((m, i) => (
                <li key={i} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span className="text-sm font-semibold text-foreground">{m.nutrient}</span>
                    {m.sources && <span className="text-xs rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">{m.sources}</span>}
                  </div>
                  {m.benefit && <p className="text-sm text-muted-foreground text-pretty">{m.benefit}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {/* Suggestions and Swaps */}
      {suggestions.length > 0 && (
        <section className={card}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle icon="swap_horiz">
              {isEs ? 'Intercambios y mejoras' : 'Swaps and improvements'}
            </CardTitle>
            <span className="text-xs font-medium text-primary bg-primary/10 px-2.5 py-0.5 rounded-full">
              {isEs ? 'Amigable con la insulina' : 'Insulin-friendly'}
            </span>
          </div>
          <ol className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestions.map((s, i) => (
              <li key={i} className="rounded-xl bg-primary/5 border border-primary/15 px-4 py-3 flex gap-3 items-start">
                <span className="size-6 rounded-full bg-primary text-primary-foreground text-xs font-bold grid place-items-center shrink-0 tabular-nums mt-0.5">
                  <Icon name="swap_horiz" size={14} weight="bold" />
                </span>
                <div className="flex flex-col gap-0.5 min-w-0">
                  {s.title && <span className="text-sm font-semibold text-foreground">{s.title}</span>}
                  {s.detail && <p className="text-sm text-muted-foreground text-pretty">{s.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <p className="text-xs text-muted-foreground text-center text-pretty px-4">
        {isEs ? 'Los valores pueden variar según el alimento, la preparación y la porción.' : 'Values can vary with the food, preparation, and serving size.'}
      </p>
    </div>
  );
};
