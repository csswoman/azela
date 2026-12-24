'use client';

import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useCareProgress } from '@/hooks/useCareProgress';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { readDifficultDayState } from '@/lib/today/difficultDayMode';
import { PersonalInsightsSection } from '@/features/progress/PersonalInsightsSection';
import { Segmented } from '@/features/skincare/ui';
import type { CareProgressPeriod } from '@/lib/summary/careProgress';
import { careBuckets } from '@/lib/summary/careTimeline';
import { Invitation } from './care/CareCard';
import { CareRing } from './care/CareRing';
import { HabitsCard } from './care/HabitsCard';
import { MovementCard } from './care/MovementCard';
import { NutritionCard } from './care/NutritionCard';
import { SkinCard } from './care/SkinCard';
import { PERIODS, rangeText } from './care/text';

interface Props {
  language: 'en' | 'es';
  hideNumbers: boolean;
}

const navBtn = 'size-11 shrink-0 rounded-full grid place-items-center text-foreground hover:bg-segmented transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-default';

export const CareProgressPanel: React.FC<Props> = ({ language, hideNumbers }) => {
  const isEn = language === 'en';
  const [period, setPeriod] = useState<CareProgressPeriod>('month');
  const [offset, setOffset] = useState(0);
  const data = useCareProgress(period, offset, language);
  const { range, movement, nutrition, skincare, habits, timeline, periodStarts, predictionsDisabled, userId, loading } = data;
  const care = useCarePrefs();
  const difficultDay = readDifficultDayState(userId).active;
  // While another period loads, the records on screen are still those of the previous one.
  const ready = timeline && (timeline.days[0]?.date === range.start && timeline.days.length === range.elapsedDays);
  const buckets = useMemo(() => (timeline ? careBuckets(range, timeline.days) : []), [range, timeline]);

  if (!data.signedIn && !loading) {
    return (
      <section className="bg-card rounded-card p-6 sm:p-8 flex flex-col gap-3">
        <span className="size-12 rounded-full bg-rosa-soft text-vino inline-flex items-center justify-center">
          <Icon name="lock" size={22} />
        </span>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {isEn ? 'Sign in to view your progress' : 'Inicia sesión para ver tu progreso'}
        </h2>
        <p className="text-sm text-muted-foreground">
          {isEn
            ? 'Your movement, nutrition, skincare and habit history is saved privately per account.'
            : 'Tu historial de movimiento, alimentación, piel y hábitos se guarda de forma privada en tu cuenta.'}
        </p>
      </section>
    );
  }

  const otherYear = range.start.slice(0, 4) !== data.today.slice(0, 4);
  const periodLabel = rangeText(range.start, range.end, isEn, period === 'year' || otherYear);
  const hasFood = !!nutrition && nutrition.plannedTotal + nutrition.prevPlannedTotal + nutrition.freeIntakes + nutrition.prevFreeIntakes + nutrition.ownIngredientPreps + nutrition.prevOwnIngredientPreps + nutrition.preliminaryCount > 0;
  const hasSkin = !!skincare && skincare.completed + skincare.partial + skincare.skipped + skincare.prevCompleted > 0;
  const hasMovement = !!movement?.hasData;
  const hasHabits = !!habits?.items.length;
  // Three areas without records share one row of invitations.
  const allNew = !hasFood && !hasSkin && !hasMovement;
  const spans = allNew
    ? { movement: 'md:col-span-4', food: 'md:col-span-4', skin: 'md:col-span-4', habits: 'md:col-span-12' }
    : { movement: 'md:col-span-12 lg:col-span-7', food: 'md:col-span-12 lg:col-span-5', skin: 'md:col-span-12 lg:col-span-4', habits: 'md:col-span-12 lg:col-span-8' };

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Segmented
          label={isEn ? 'Progress period' : 'Periodo de progreso'}
          value={period}
          options={PERIODS.map((p) => ({ id: p.id, label: isEn ? p.en : p.es }))}
          onChange={(next) => { setPeriod(next); setOffset(0); }}
        />
        <div className="flex items-center justify-between gap-1 max-sm:w-full">
          <button type="button" onClick={() => setOffset((v) => v + 1)} aria-label={isEn ? 'Previous period' : 'Periodo anterior'} className={navBtn}>
            <Icon name="chevron_left" size={20} />
          </button>
          <p aria-live="polite" className="text-center text-[15px] font-semibold leading-tight text-foreground">
            {periodLabel}
            <span className="block text-[13px] font-normal text-muted-foreground">
              {isEn ? 'Compared with ' : 'Comparado con '}
              {rangeText(range.prevStart, range.prevEnd, isEn, range.prevStart.slice(0, 4) !== range.start.slice(0, 4) || period === 'year')}
            </span>
          </p>
          <button type="button" disabled={offset === 0} onClick={() => setOffset((v) => Math.max(0, v - 1))} aria-label={isEn ? 'Next period' : 'Periodo siguiente'} className={navBtn}>
            <Icon name="chevron_right" size={20} />
          </button>
        </div>
      </div>

      {(data.hasPendingSync || data.partial) && (
        <div role="status" className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium text-durazno-ink">
          {data.hasPendingSync && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="sync" size={16} />
              {isEn ? 'Includes changes pending sync' : 'Incluye cambios pendientes de sincronizar'}
            </span>
          )}
          {data.partial && (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="info" size={16} />
              {isEn ? 'Some records could not be loaded' : 'Algunos registros no se pudieron cargar'}
            </span>
          )}
        </div>
      )}

      {!movement || !nutrition || !skincare || !habits || !timeline || !ready ? (
        loading && (
          <div role="status" aria-label={isEn ? 'Loading your progress' : 'Cargando tu progreso'} className="grid gap-3 sm:gap-4 md:grid-cols-12">
            <div className="h-[34rem] md:h-[30rem] md:col-span-12 rounded-card bg-card animate-pulse" />
            <div className="h-72 md:col-span-7 rounded-card bg-card animate-pulse" />
            <div className="h-72 md:col-span-5 rounded-card bg-card animate-pulse" />
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-12 [&>*]:min-w-0">
          <div className="md:col-span-12">
            <CareRing key={`${period}-${offset}`} isEn={isEn} hideNumbers={hideNumbers} range={range} buckets={buckets} movement={movement} nutrition={nutrition} skincare={skincare} habits={habits} />
          </div>
          {hasMovement ? (
            <MovementCard isEn={isEn} hideNumbers={hideNumbers} range={range} movement={movement} timeline={timeline} className={spans.movement} />
          ) : (
            <Invitation
              icon="fitness_center" tone="lila" href="/routines" className={spans.movement}
              title={isEn ? 'Movement' : 'Movimiento'}
              text={isEn ? 'With your first session, your minutes start drawing a curve here.' : 'Con tu primera sesión, tus minutos empiezan a dibujar aquí una curva.'}
              action={isEn ? 'Choose a workout' : 'Elegir una rutina'}
              drawing={<path d="M4 78C70 74 90 52 140 48S220 22 276 8" strokeDasharray="1 10" />}
            />
          )}
          {hasFood ? (
            <NutritionCard isEn={isEn} hideNumbers={hideNumbers} nutrition={nutrition} timeline={timeline} className={spans.food} />
          ) : (
            <Invitation
              icon="restaurant" tone="rosa" href="/planner" className={spans.food}
              title={isEn ? 'Nutrition' : 'Alimentación'}
              text={isEn ? 'Plan your meals and each plate will fill up as you go.' : 'Planifica tus comidas y cada plato se irá llenando.'}
              action={isEn ? 'Plan the week' : 'Planificar la semana'}
              drawing={[40, 107, 174, 241].map((x) => <circle key={x} cx={x} cy="42" r="28" strokeDasharray="1 9" />)}
            />
          )}
          {hasSkin ? (
            <SkinCard isEn={isEn} hideNumbers={hideNumbers} range={range} today={data.today} skincare={skincare} buckets={buckets} className={spans.skin} />
          ) : (
            <Invitation
              icon="spa" tone="verde" href="/skincare" className={spans.skin}
              title={isEn ? 'Skin care' : 'Piel'}
              text={isEn ? 'Each circle is a day: one half for the morning and the other for the night.' : 'Cada círculo es un día: una mitad para la mañana y otra para la noche.'}
              action={isEn ? 'Open my routine' : 'Abrir mi rutina'}
              drawing={[40, 107, 174, 241].map((x) => <path key={x} d={`M${x - 3} 14a28 28 0 0 0 0 56zM${x + 3} 14a28 28 0 0 1 0 56z`} strokeDasharray="1 9" />)}
            />
          )}
          {hasHabits ? (
            <HabitsCard isEn={isEn} hideNumbers={hideNumbers} range={range} habits={habits} buckets={buckets} className={spans.habits} />
          ) : (
            <Invitation
              icon="check_circle" tone="agua" href="/skincare" className={spans.habits}
              title={isEn ? 'Habits' : 'Hábitos'}
              text={isEn ? 'Choose a small habit and see your streak grow.' : 'Elige un hábito pequeño y mira cómo crece tu racha.'}
              action={isEn ? 'Choose a habit' : 'Elegir un hábito'}
              drawing={<path d="M20 42H260" strokeWidth="14" strokeDasharray="1 24" />}
            />
          )}
          <PersonalInsightsSection
            className="md:col-span-12"
            userId={userId}
            language={language}
            range={range}
            periodLabel={periodLabel}
            movement={movement}
            skincare={skincare}
            mealIntakes={data.mealIntakes}
            dailyLogs={data.dailyLogs}
            workoutDates={data.workoutDates}
            cycleContext={{
              periodStarts,
              cycleLength: data.cycleLength,
              allowPhaseInsights: !predictionsDisabled && periodStarts.length > 0,
            }}
            carePrefs={care.prefs}
            hideNumbers={hideNumbers}
            hidePredictions={predictionsDisabled}
            difficultDay={difficultDay}
          />
        </div>
      )}
    </div>
  );
};
