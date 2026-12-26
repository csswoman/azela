'use client';
import React, { useMemo } from 'react';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { card } from '@/components/ui/classes';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { groupMealGlucose, hasEnoughMealData, hasEnoughTrendData, SPIKE_THRESHOLD_MG_DL, summarizeMealGlucoseTrends } from '@/lib/pmos/mealGlucose';
import { MealGlucoseTrendsList } from '@/features/health/components/PostMealGlucoseTrends';
import { CardHead, type Lang } from './ui';

/** Meals that raise glucose the most. Hidden until there are enough post-meal readings. */
export const MealGlucoseCard: React.FC<{ lang: Lang; data: PMOSOverviewData }> = ({ lang, data }) => {
  const { hideNumbers } = useDisplayPrefs();
  const groups = useMemo(() => groupMealGlucose(data.mealReadings ?? []), [data]);
  const trends = useMemo(() => summarizeMealGlucoseTrends(data.mealReadings ?? [], data.today), [data.mealReadings, data.today]);
  const showGroups = hasEnoughMealData(groups);
  const showTrends = hasEnoughTrendData(trends);
  if (hideNumbers || (!showGroups && !showTrends)) return null;
  const es = lang === 'es';
  return (
    <section className={`${card} flex flex-col gap-4`}>
      <CardHead title={es ? 'Comidas que más te suben' : 'Meals that raise your glucose most'}
        note={es ? 'Promedio y evolución semanal de tus lecturas de glucosa después de comer.' : 'Average and weekly trend of your post-meal glucose readings.'} />
      {showTrends && <MealGlucoseTrendsList lang={lang} trends={trends} />}
      {showGroups && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {groups.map((g) => (
            <li key={g.key} className={`rounded-3xl p-4 flex flex-col gap-1 ${g.aboveThreshold ? 'bg-durazno-soft' : 'bg-secondary'}`}>
              <span className="text-sm font-semibold text-foreground">{g.label}</span>
              <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">{Math.round(g.averageMgDl)} <span className="text-sm font-normal tracking-normal text-muted-foreground">mg/dL</span></span>
              <span className="text-sm text-muted-foreground">{es ? `${g.count} lecturas` : `${g.count} readings`}</span>
              {g.aboveThreshold && <span className="text-sm font-semibold text-durazno-ink">{es ? `A las 2 h, más de ${SPIKE_THRESHOLD_MG_DL} mg/dL` : `2 h average above ${SPIKE_THRESHOLD_MG_DL} mg/dL`}</span>}
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es ? 'Es una observación de tus propios datos, no un diagnóstico. Manda el rango de referencia de tu laboratorio.' : "This is an observation from your own data, not a diagnosis. Your laboratory's reference range prevails."}
      </p>
    </section>
  );
};
