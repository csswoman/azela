'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { qualitativeHabitStatus } from '@/features/dashboard/todaySummary';
import type { SavedMealAnalysis } from '@/hooks/useMealAnalyses';
import type { MealSlot } from '@/lib/planner/week';
import { dayHeadline, type DaySlot } from '@/lib/nutrition/dayMeals';
import { effectiveTime, mealIntakeNutrients } from '@/lib/nutrition/mealIntake';
import type { NutritionTargets, ProteinMealPlan } from '@/lib/nutrition/targets';
import type { MealEntry } from '@/services/plannerService';

export interface DayIntake {
  protein: number;
  fat: number;
  calories: number;
}

/** Water logged today; null when it can't be logged (guests). */
export interface DayWater {
  glasses: number;
  onAdd: () => void;
  onRemove: () => void;
}

interface DayTableProps {
  isEs: boolean;
  hideNumbers: boolean;
  slots: DaySlot<SavedMealAnalysis>[];
  selected: MealSlot;
  onSelect: (slot: MealSlot) => void;
  plan: ProteinMealPlan;
  targets: NutritionTargets;
  calorieGoal?: number | null;
  intake: DayIntake;
  /** What the plate being built would add. */
  preview: DayIntake;
  water: DayWater | null;
  /** Meals of today's plan that are not logged yet. */
  pendingPlan: MealEntry[];
  onLogPlanned: (entry: MealEntry) => void;
  busy: boolean;
  pictureOf: (meal: SavedMealAnalysis) => string | null;
}

/** "Miércoles 23 de diciembre" / "Wednesday, December 23". */
const todayLabel = (isEs: boolean) => {
  const text = new Intl.DateTimeFormat(isEs ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const clean = isEs ? text.replace(',', '') : text;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

const waterBtn = 'size-11 rounded-full grid place-items-center bg-agua-soft text-agua-ink hover:brightness-95 transition-[filter] cursor-pointer';

const WaterButtons: React.FC<{ water: DayWater; isEs: boolean; hideNumbers: boolean }> = ({ water, isEs, hideNumbers }) => (
  <span className="flex gap-1.5">
    {water.glasses > 0 && (
      <button type="button" onClick={water.onRemove} className={waterBtn}
        aria-label={hideNumbers ? (isEs ? 'Quitar agua' : 'Remove water') : (isEs ? 'Quitar un vaso de agua' : 'Remove a glass of water')}>
        <Icon name="remove" size={18} weight="bold" />
      </button>
    )}
    <button type="button" onClick={water.onAdd} className={waterBtn}
      aria-label={hideNumbers ? (isEs ? 'Registrar agua' : 'Log water') : (isEs ? 'Sumar un vaso de agua' : 'Add a glass of water')}>
      <Icon name="add" size={18} weight="bold" />
    </button>
  </span>
);

const Target: React.FC<{
  icon: string; ink: string; stroke: string; label: string; value: number; goal: number; extra?: number;
  shown: string; of: string; note: string; info?: string; action?: React.ReactNode;
}> = ({ icon, ink, stroke, label, value, goal, extra, shown, of, note, info, action }) => (
  <li className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-3 text-center sm:text-left min-w-0">
    <ProgressRing value={value} goal={goal} extra={extra} stroke={stroke} width={10} className="size-[72px] sm:size-[60px]">
      <Icon name={icon} size={22} className={ink} />
    </ProgressRing>
    <div className="min-w-0 flex flex-col items-center sm:items-start">
      <span className="flex items-center gap-1 text-sm font-medium leading-tight text-foreground">
        {label}
        {info && <InfoTooltip label={label}>{info}</InfoTooltip>}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">
        <strong className="text-[22px] font-semibold tracking-[-0.03em] text-foreground">{shown}</strong> {of}
      </span>
      <span className="text-[13px] leading-snug text-muted-foreground text-pretty">{note}</span>
      {action && <span className="mt-2">{action}</span>}
    </div>
  </li>
);

/** The day's meals as plates on a table, with the four targets as rings under them. */
export const DayTable: React.FC<DayTableProps> = ({
  isEs, hideNumbers, slots, selected, onSelect, plan, targets, calorieGoal, intake, preview, water, pendingPlan, onLogPlanned, busy, pictureOf,
}) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const fmt = (n: number, digits = 0) => n.toLocaleString(isEs ? 'es-ES' : 'en-US', { maximumFractionDigits: digits });
  const logged = slots.filter((s) => s.logged.length > 0).length;
  const energyGoal = calorieGoal ?? targets.maintenanceCalories;
  const previewing = preview.calories > 0;

  return (
    <section aria-labelledby="day-table" className="rounded-[32px] bg-rosa-soft px-4 py-5 sm:p-7 min-w-0">
      <h2 id="day-table" className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-[1.1] text-foreground text-balance">
        {dayHeadline({ logged, mealsPerDay: Math.max(plan.mealsPerDay, logged), protein: intake.protein, goal: targets.proteinGrams, hideNumbers, isEs })}
      </h2>
      <p className="mt-1.5 text-[15px] text-muted-foreground text-pretty">
        {todayLabel(isEs)}
        {!hideNumbers && (isEs
          ? `. Cada comida apunta a unos ${plan.perMealGrams} g de proteína.`
          : `. Each meal aims for about ${plan.perMealGrams} g of protein.`)}
      </p>

      <ul className={`mt-5 grid gap-x-1.5 gap-y-5 ${slots.length > 3 ? 'grid-cols-2 min-[560px]:grid-cols-4' : 'grid-cols-3'}`}>
        {slots.map((row) => {
          const known = row.logged.map((m) => mealIntakeNutrients(m).protein).filter((p): p is number => p !== null);
          const protein = known.reduce((a, b) => a + b, 0);
          const time = row.logged[0] ? effectiveTime(row.logged[0]) : row.time;
          const picture = row.logged.map(pictureOf).find(Boolean) ?? null;
          const plate = 'absolute inset-[8.5%] rounded-full grid place-items-center overflow-hidden';
          return (
            <li key={row.slot} className="flex flex-col items-center text-center gap-2 min-w-0">
              <button type="button" aria-pressed={row.slot === selected} onClick={() => onSelect(row.slot)}
                className="group w-full flex flex-col items-center gap-2.5 rounded-[26px] px-0.5 py-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary">
                <span className="relative w-full max-w-[178px] aspect-square transition-transform motion-safe:group-hover:scale-[1.03]">
                  {!hideNumbers && <ProgressRing value={protein} goal={plan.perMealGrams} width={5} track="stroke-rosa/25" className="!absolute inset-0 size-full" />}
                  {picture
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <span className={`${plate} bg-white`}><img src={picture} alt="" className="size-full object-cover" /></span>
                    : <span className={`${plate} bg-white dark:bg-[#EDE4EA] text-[#6E5A64] border-[clamp(8px,1.6vw,18px)] border-[#F3E9ED] dark:border-[#D9CDD6]`}>
                        <Icon name={row.logged.length ? 'restaurant' : 'add'} size={26} />
                      </span>}
                  {row.logged.length > 0 && (
                    <span className="absolute right-[4%] bottom-[4%] size-7 rounded-full grid place-items-center bg-verde-ink text-card">
                      <Icon name="check" size={16} weight="bold" />
                    </span>
                  )}
                </span>
                <span>
                  <strong className={`block text-[15px] sm:text-[17px] font-semibold tracking-tight text-foreground underline-offset-[6px] decoration-[3px] decoration-rosa ${row.slot === selected ? 'underline' : ''}`}>{row.label}</strong>
                  <span className="mt-1.5 block text-[13px] sm:text-sm leading-snug text-muted-foreground tabular-nums">
                    {row.logged.length === 0
                      ? t(`${time}, sin registrar`, `${time}, not logged`)
                      : hideNumbers || known.length === 0
                        ? t(`${time}, registrado`, `${time}, logged`)
                        : t(`${time}, ${fmt(protein)} g de proteína`, `${time}, ${fmt(protein)} g of protein`)}
                  </span>
                </span>
              </button>
              {row.logged.length === 0 && pendingPlan.filter((p) => p.slot === row.slot).map((p) => (
                <div key={p.id} className="flex flex-col items-center gap-2">
                  <p className="max-w-[22ch] text-[13px] sm:text-sm leading-snug text-muted-foreground text-pretty line-clamp-3">{t('En tu plan: ', 'In your plan: ')}{p.title}</p>
                  <button type="button" disabled={busy} onClick={() => onLogPlanned(p)}
                    className="min-h-11 px-3 sm:px-4 rounded-full bg-card text-foreground text-[13px] sm:text-sm font-semibold hover:bg-secondary transition-colors cursor-pointer disabled:opacity-60">
                    {t('Ya lo comí', 'I ate this')}
                  </button>
                </div>
              ))}
            </li>
          );
        })}
      </ul>

      {hideNumbers ? (
        water && (
          <div className="mt-4 flex flex-wrap items-center gap-3.5 rounded-[26px] bg-card/75 p-4">
            <span className="size-12 shrink-0 rounded-full grid place-items-center bg-agua-soft text-agua-ink"><Icon name="drop" size={24} /></span>
            <div className="flex-1 min-w-40">
              <h3 className="font-semibold text-foreground">{t('Hidratación de hoy', 'Hydration today')}</h3>
              <p className="text-sm text-muted-foreground text-pretty">
                {qualitativeHabitStatus(water.glasses, targets.waterGlasses, isEs ? 'es' : 'en')}. {t('Registra cuando tomes agua, sin metas numéricas.', 'Log when you drink water, without numeric targets.')}
              </p>
            </div>
            <WaterButtons water={water} isEs={isEs} hideNumbers />
          </div>
        )
      ) : (
        <>
          <ul className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-x-2.5 gap-y-5 rounded-[26px] bg-card/75 px-3.5 py-5 sm:p-5">
            <Target icon="egg" ink="text-vino" stroke="stroke-rosa" label={t('Proteína', 'Protein')}
              value={intake.protein} goal={targets.proteinGrams} extra={preview.protein}
              shown={fmt(intake.protein)} of={t(`de ${targets.proteinGrams} g`, `of ${targets.proteinGrams} g`)}
              note={t(`Rango ${targets.proteinRange[0]} a ${targets.proteinRange[1]} g`, `Range ${targets.proteinRange[0]} to ${targets.proteinRange[1]} g`)} />
            <Target icon="eco" ink="text-verde-ink" stroke="stroke-verde" label={t('Grasas saludables', 'Healthy fats')}
              value={intake.fat} goal={targets.fatGrams} extra={preview.fat}
              shown={fmt(intake.fat)} of={t(`de ${targets.fatGrams} g o más`, `of ${targets.fatGrams} g or more`)}
              note={t('Aguacate, oliva, nueces', 'Avocado, olive oil, nuts')}
              info={t('Mínimo de 1 g por kilo para producir estrógenos y progesterona.', 'At least 1 g per kg to make estrogen and progesterone.')} />
            <Target icon="flame" ink="text-durazno-ink" stroke="stroke-durazno" label={t('Energía', 'Energy')}
              value={intake.calories} goal={energyGoal} extra={preview.calories}
              shown={fmt(intake.calories)} of={t(`de ${calorieGoal ? '' : '~'}${fmt(energyGoal)} kcal`, `of ${calorieGoal ? '' : '~'}${fmt(energyGoal)} kcal`)}
              note={calorieGoal ? t('Tu meta diaria', 'Your daily goal') : t('Estimación, no límite', 'An estimate, not a limit')} />
            <Target icon="drop" ink="text-agua-ink" stroke="stroke-agua" label={t('Agua', 'Water')}
              value={water?.glasses ?? 0} goal={targets.waterGlasses}
              shown={fmt((water?.glasses ?? 0) * 0.25, 2)} of={t(`de ${fmt(targets.waterLiters, 1)} L`, `of ${fmt(targets.waterLiters, 1)} L`)}
              note={t(`${water?.glasses ?? 0} de ${targets.waterGlasses} vasos de 250 ml`, `${water?.glasses ?? 0} of ${targets.waterGlasses} glasses of 250 ml`)}
              action={water && <WaterButtons water={water} isEs={isEs} hideNumbers={false} />} />
          </ul>
          {previewing && (
            <p className="mt-3 text-[13px] text-muted-foreground text-pretty">
              {t('El tramo claro de cada anillo es lo que sumaría el plato que estás armando.', 'The lighter stretch of each ring is what the plate you are building would add.')}
            </p>
          )}
        </>
      )}
    </section>
  );
};
