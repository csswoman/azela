import React from 'react';
import type { NutritionProgressSummary } from '@/lib/summary/careProgress';
import type { CareTimeline } from '@/lib/summary/careTimeline';
import { MEAL_SLOTS, type MealSlot } from '@/lib/planner/week';
import { CareCard } from './CareCard';
import { Figure } from './MovementCard';
import { count } from './text';

const PLATES: Record<MealSlot, { es: string; en: string; image: string }> = {
  breakfast: { es: 'Desayuno', en: 'Breakfast', image: 'avena-con-platano-y-canela' },
  lunch: { es: 'Almuerzo', en: 'Lunch', image: 'ensalada-de-quinua-con-pollo' },
  snack: { es: 'Snack', en: 'Snack', image: 'overnight-oats-de-cacao-y-yogur-griego' },
  dinner: { es: 'Cena', en: 'Dinner', image: 'crema-de-zapallo-con-pollo-deshilachado' },
};

interface Props {
  isEn: boolean;
  hideNumbers: boolean;
  nutrition: NutritionProgressSummary;
  timeline: CareTimeline;
  className?: string;
}

/** One plate per meal of the day, uncovered as the plan is followed. */
export const NutritionCard: React.FC<Props> = ({ isEn, hideNumbers, nutrition, timeline, className }) => {
  const { preliminaryCount: unconfirmed } = nutrition;
  return (
    <CareCard icon="restaurant" tone="rosa" title={isEn ? 'Nutrition' : 'Alimentación'} href="/nutrition" link={isEn ? 'Open' : 'Ver'} className={className}>
      {hideNumbers && (
        <p className="text-base text-muted-foreground">
          <b className="block text-2xl font-semibold leading-tight tracking-tight text-foreground">{nutrition.qualitative}</b>
          {!nutrition.emptyReason && <>{isEn ? 'Before' : 'Antes'}: {nutrition.qualitativePrev.toLowerCase()}</>}
        </p>
      )}
      {nutrition.emptyReason ? (
        <p className="text-sm text-muted-foreground">{isEn ? 'No planned meals in these dates.' : 'No hay comidas planificadas en estas fechas.'}</p>
      ) : (
        <ul className="my-auto grid grid-cols-4 gap-2.5 text-center text-sm leading-tight lg:grid-cols-2 lg:gap-5">
          {MEAL_SLOTS.map((slot) => {
            const { done, planned } = timeline.slots[slot];
            const mask = `conic-gradient(#000 ${planned ? (done / planned) * 360 : 0}deg, transparent 0)`;
            return (
              <li key={slot}>
                <span className="mx-auto mb-3 block aspect-square w-full max-w-[8.25rem] overflow-hidden rounded-full bg-secondary ring-2 ring-border-separator ring-offset-4 ring-offset-card">
                  <img src={`/recipes/thumbs/${PLATES[slot].image}.webp`} alt="" loading="lazy" className="size-full object-cover" style={{ maskImage: mask, WebkitMaskImage: mask }} />
                </span>
                <b className="block font-semibold text-foreground">{PLATES[slot][isEn ? 'en' : 'es']}</b>
                {(!hideNumbers || !planned) && (
                  <span className="text-[13px] text-muted-foreground tabular-nums">{planned ? `${done} ${isEn ? 'of' : 'de'} ${planned}` : isEn ? 'No plan' : 'Sin plan'}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!hideNumbers && (
        <div className="flex flex-wrap gap-x-7 gap-y-3">
          <Figure icon="add" value={isEn ? count(nutrition.freeIntakes, 'free meal', 'free meals', isEn) : count(nutrition.freeIntakes, 'comida libre', 'comidas libres', isEn)} hint={`${isEn ? 'before' : 'antes'} ${nutrition.prevFreeIntakes}`} />
          <Figure icon="soup_kitchen" value={isEn ? `${nutrition.ownIngredientPreps} from your pantry` : `${nutrition.ownIngredientPreps} con tu despensa`} hint={`${isEn ? 'before' : 'antes'} ${nutrition.prevOwnIngredientPreps}`} />
        </div>
      )}
      {!hideNumbers && unconfirmed > 0 && (
        <p className="text-sm text-muted-foreground">
          {isEn
            ? `${count(unconfirmed, 'unconfirmed analysis is', 'unconfirmed analyses are', isEn)} not counted as a meal.`
            : `${count(unconfirmed, 'análisis sin confirmar no se suma', 'análisis sin confirmar no se suman', isEn)} como comida.`}
        </p>
      )}
    </CareCard>
  );
};
