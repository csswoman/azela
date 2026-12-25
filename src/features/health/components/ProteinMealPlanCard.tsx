'use client';

import React from 'react';
import { mealSlotName, type MealsPerDay, type ProteinMealPlan } from '@/lib/nutrition/targets';
import { mealSlotExample } from '@/lib/nutrition/proteinWaterIdeas';
import { getFoodImageUrl } from '@/data/nutritionFoods';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card } from '@/components/ui/classes';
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

  const stepBtn = 'size-11 shrink-0 rounded-full text-foreground grid place-items-center hover:bg-card transition-colors cursor-pointer';

  return (
    <section aria-labelledby="protein-plan" className={`${card} w-full flex flex-col gap-5`}>
      <div>
        <div className="flex items-center gap-1">
          <h2 id="protein-plan" className="text-xl sm:text-[22px] font-semibold tracking-tight text-foreground text-balance">
            {isEn ? 'Spread your protein across the day' : 'Reparte tu proteína en el día'}
          </h2>
          <InfoTooltip label={isEn ? 'Why spread protein' : 'Por qué repartir la proteína'}>{intro}</InfoTooltip>
        </div>
        <p className="mt-1 text-sm text-muted-foreground text-pretty">{subtitle}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedControl<'3' | '4'> label={isEn ? 'Meals per day' : 'Comidas al día'} value={plan.mealsPerDay === 3 ? '3' : '4'}
          onChange={(n) => onMealsPerDayChange(Number(n) as MealsPerDay)}
          options={[{ id: '3', label: isEn ? '3 meals' : '3 comidas' }, { id: '4', label: isEn ? '4 meals' : '4 comidas' }]} />
        <div className="flex items-center rounded-full bg-secondary p-1 pl-4">
          <label htmlFor="first-meal-time" className="text-sm text-foreground">{isEn ? 'First meal' : 'Primera comida'}</label>
          <button type="button" onClick={() => onFirstMealTimeChange(shiftTime(firstMealTime, -30))} aria-label={isEn ? '30 minutes earlier' : '30 minutos antes'} className={stepBtn}>
            <Icon name="remove" size={16} />
          </button>
          <input
            id="first-meal-time"
            type="time"
            value={firstMealTime}
            onChange={(e) => e.target.value && onFirstMealTimeChange(e.target.value)}
            className="w-[4.75rem] min-h-11 text-center bg-transparent text-sm font-semibold text-foreground tabular-nums rounded-lg focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-calendar-picker-indicator]:hidden"
          />
          <button type="button" onClick={() => onFirstMealTimeChange(shiftTime(firstMealTime, 30))} aria-label={isEn ? '30 minutes later' : '30 minutos después'} className={stepBtn}>
            <Icon name="add" size={16} />
          </button>
        </div>
      </div>

      <ol className={`grid gap-x-3 gap-y-6 ${plan.mealsPerDay === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
        {plan.slots.map((slot) => {
          const example = mealSlotExample(slot.label, slot.proteinGrams, lang);
          return (
            <li key={slot.index} className="flex flex-col items-center text-center min-w-0">
              <RoundPhoto src={getFoodImageUrl(example.foodId)} className="size-[84px] sm:size-24" iconSize={30} />
              <span className="mt-2.5 font-semibold text-foreground">{mealSlotName(slot.label, lang)}</span>
              <span className="text-sm text-muted-foreground tabular-nums">{slot.time}</span>
              {hideNumbers ? (
                <span className="mt-1 text-sm font-semibold text-vino text-balance">{isEn ? 'One palm of protein' : 'Una palma de proteína'}</span>
              ) : (
                <>
                  <span className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-vino tabular-nums">
                    ~{slot.proteinGrams} g<span className="sr-only">{isEn ? ' of protein' : ' de proteína'}</span>
                  </span>
                  <span className="mt-0.5 text-[13px] leading-snug text-muted-foreground text-balance">{example.text}</span>
                </>
              )}
            </li>
          );
        })}
      </ol>

      <p className="text-sm text-muted-foreground text-pretty">
        {isEn
          ? `One meal about every ${plan.spacingHours} hours. Several meals with protein help with fullness and protect muscle better than one big plate.`
          : `Una comida cada ${plan.spacingHours} horas, aproximadamente. Varias comidas con proteína ayudan a la saciedad y a cuidar el músculo mejor que un plato grande.`}
      </p>
    </section>
  );
};
