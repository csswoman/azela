'use client';

import React, { useState } from 'react';
import { mealSlotName, type MealsPerDay, type ProteinMealPlan } from '@/lib/nutrition/targets';
import { mealSlotExample } from '@/lib/nutrition/proteinWaterIdeas';
import { getFoodImageUrl } from '@/data/nutritionFoods';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface ProteinMealPlanCardProps {
  plan: ProteinMealPlan;
  /** Daily protein target, shown in the subtitle. */
  dailyGrams?: number;
  firstMealTime: string;
  onMealsPerDayChange: (meals: MealsPerDay) => void;
  onFirstMealTimeChange: (time: string) => void;
  /** Hides grams for no-numbers mode; the schedule stays. */
  hideNumbers?: boolean;
}

/** Moves an HH:MM time by `minutes`, wrapping around midnight. */
const shiftTime = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const SlotPhoto: React.FC<{ foodId: string }> = ({ foodId }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className="size-10 shrink-0 rounded-full overflow-hidden bg-leaf-soft border border-border/60">
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={getFoodImageUrl(foodId)} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover" />
      )}
    </span>
  );
};

/** Daily protein split into 3 or 4 meals, with suggested times and one example per meal. */
export const ProteinMealPlanCard: React.FC<ProteinMealPlanCardProps> = ({
  plan,
  dailyGrams,
  firstMealTime,
  onMealsPerDayChange,
  onFirstMealTimeChange,
  hideNumbers = false,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const lang = isEn ? 'en' : 'es';

  const intro = hideNumbers
    ? (isEn
        ? `Your body uses protein better when it is spread across ${plan.mealsPerDay} meals, one every ${plan.spacingHours} hours, rather than crowded into one.`
        : `Tu cuerpo aprovecha mejor la proteína si la repartes en ${plan.mealsPerDay} comidas, una cada ${plan.spacingHours} horas, que si la juntas en una sola.`)
    : (isEn
        ? `Your muscles use about ${plan.perMealRange[0]} to ${plan.perMealRange[1]} g per meal to build themselves. Protein beyond that is not wasted: it goes to other tissues or energy.`
        : `Tu músculo usa unos ${plan.perMealRange[0]} a ${plan.perMealRange[1]} g por comida para construirse. Lo que pasa de eso no se desperdicia: se usa en otros tejidos o como energía.`);

  const subtitle = hideNumbers || !dailyGrams
    ? (isEn ? 'Your protein split into your meals. Used in Today to build your plate.' : 'Tu proteína dividida en tus comidas. Se usa en Hoy para armar tu plato.')
    : (isEn ? `Your ${dailyGrams} g target split into your meals. Used in Today to build your plate.` : `Tu meta de ${dailyGrams} g dividida en tus comidas. Se usa en Hoy para armar tu plato.`);

  const stepBtn = 'size-9 shrink-0 rounded-full bg-card hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors shadow-xs';

  return (
    <section aria-labelledby="protein-plan" className="w-full bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5">
      <div>
        <div className="flex items-center gap-2">
          <h3 id="protein-plan" className="text-foreground text-xl font-semibold tracking-tight text-balance">
            {isEn ? 'Spread your protein across the day' : 'Reparte tu proteína en el día'}
          </h3>
          <InfoTooltip label={isEn ? 'Why spread protein' : 'Por qué repartir la proteína'}>{intro}</InfoTooltip>
        </div>
        <p className="text-muted-foreground text-sm text-pretty mt-0.5">{subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={isEn ? 'Meals per day' : 'Comidas al día'} className="flex w-full sm:w-auto gap-1 bg-secondary p-1 rounded-full">
          {([3, 4] as MealsPerDay[]).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={plan.mealsPerDay === n}
              onClick={() => onMealsPerDayChange(n)}
              className={`flex-1 sm:flex-none min-h-10 px-5 rounded-full text-sm font-medium transition-colors ${
                plan.mealsPerDay === n ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {n} {isEn ? 'meals' : 'comidas'}
            </button>
          ))}
        </div>
        <div className="flex w-full sm:w-auto items-center justify-between gap-2 bg-secondary rounded-full p-1 pl-4">
          <label htmlFor="first-meal-time" className="text-sm text-muted-foreground">{isEn ? 'First meal' : 'Primera comida'}</label>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => onFirstMealTimeChange(shiftTime(firstMealTime, -30))} aria-label={isEn ? '30 minutes earlier' : '30 minutos antes'} className={stepBtn}>
              <Icon name="remove" size={14} weight="bold" />
            </button>
            <input
              id="first-meal-time"
              type="time"
              value={firstMealTime}
              onChange={(e) => e.target.value && onFirstMealTimeChange(e.target.value)}
              className="w-[4.75rem] min-h-9 text-center bg-transparent text-sm font-semibold text-foreground tabular-nums rounded-lg focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-calendar-picker-indicator]:hidden"
            />
            <button type="button" onClick={() => onFirstMealTimeChange(shiftTime(firstMealTime, 30))} aria-label={isEn ? '30 minutes later' : '30 minutos después'} className={stepBtn}>
              <Icon name="add" size={14} weight="bold" />
            </button>
          </div>
        </div>
      </div>

      <ol className={`grid grid-cols-1 sm:grid-cols-2 ${plan.mealsPerDay === 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
        {plan.slots.map((slot) => {
          const example = hideNumbers ? null : mealSlotExample(slot.label, slot.proteinGrams, lang);
          return (
            <li key={slot.index} className="rounded-3xl bg-secondary p-4 sm:p-5 flex flex-col gap-1">
              <span className="text-sm text-muted-foreground tabular-nums">{slot.time}</span>
              <span className="text-lg font-semibold text-foreground">{mealSlotName(slot.label, lang)}</span>
              {hideNumbers ? (
                <span className="text-base text-vino font-semibold">{isEn ? 'One palm of protein' : 'Una palma de proteína'}</span>
              ) : (
                <span className="text-vino font-semibold tracking-tight tabular-nums leading-none py-1">
                  <span className="text-4xl">~{slot.proteinGrams}</span>
                  <span className="text-base ml-0.5">g</span>
                  <span className="sr-only">{isEn ? ' of protein' : ' de proteína'}</span>
                </span>
              )}
              {example && (
                <span className="mt-2 flex items-center gap-2.5 rounded-2xl bg-card p-2 pr-3 text-sm text-muted-foreground text-pretty">
                  <SlotPhoto foodId={example.foodId} />
                  <span className="min-w-0">{example.text}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-muted-foreground leading-relaxed text-pretty">
        {isEn
          ? `One meal about every ${plan.spacingHours} hours. Several meals with protein help with fullness and protect muscle better than one big plate.`
          : `Una comida cada ${plan.spacingHours} horas, aproximadamente. Varias comidas con proteína ayudan a la saciedad y a cuidar el músculo mejor que un plato grande.`}
      </p>
    </section>
  );
};
