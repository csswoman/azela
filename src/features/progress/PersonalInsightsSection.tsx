'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { CarePrefs } from '@/lib/carePrefs';
import type { MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import type {
  CareProgressRange,
  MovementProgressSummary,
  SkincareProgressSummary,
} from '@/lib/summary/careProgress';
import {
  buildPersonalInsights,
  dismissInsight,
  readInsightPrefs,
  restoreDismissedInsights,
  saveInsightPrefs,
  togglePinInsight,
  type CycleContextForInsights,
  type PersonalInsightPrefs,
} from '@/lib/summary/personalInsights';
import type { DailyLog } from '@/types';

interface Props {
  userId: string | null | undefined;
  language: 'es' | 'en';
  range: CareProgressRange;
  periodLabel: string;
  movement: MovementProgressSummary | null;
  skincare: SkincareProgressSummary | null;
  mealIntakes: MealIntakeRecord[];
  dailyLogs: DailyLog[];
  workoutDates: string[];
  cycleContext: CycleContextForInsights;
  carePrefs: CarePrefs;
  hideNumbers: boolean;
  hidePredictions: boolean;
  difficultDay: boolean;
}

export const PersonalInsightsSection: React.FC<Props> = ({
  userId,
  language,
  range,
  periodLabel,
  movement,
  skincare,
  mealIntakes,
  dailyLogs,
  workoutDates,
  cycleContext,
  carePrefs,
  hideNumbers,
  hidePredictions,
  difficultDay,
}) => {
  const isEn = language === 'en';
  const [prefs, setPrefs] = useState<PersonalInsightPrefs>(() => readInsightPrefs(userId));

  const persistPrefs = (next: PersonalInsightPrefs) => {
    setPrefs(next);
    saveInsightPrefs(userId, next);
  };

  const insights = useMemo(
    () =>
      buildPersonalInsights({
        range,
        periodLabel,
        movement,
        skincare,
        mealIntakes,
        dailyLogs,
        workoutDates,
        cycleContext,
        carePrefs,
        hideNumbers,
        hidePredictions,
        difficultDay,
        insightPrefs: prefs,
        language,
      }),
    [
      range,
      periodLabel,
      movement,
      skincare,
      mealIntakes,
      dailyLogs,
      workoutDates,
      cycleContext,
      carePrefs,
      hideNumbers,
      hidePredictions,
      difficultDay,
      prefs,
      language,
    ],
  );

  const hasDismissed = prefs.dismissedIds.length > 0;

  return (
    <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            {isEn ? 'Personal observations' : 'Observaciones personales'}
          </h2>
          <p className="text-xs text-muted-foreground">
            {isEn
              ? 'Descriptive summaries of your own logs. Not diagnoses or medical advice.'
              : 'Resúmenes descriptivos de tus propios registros. No son diagnósticos ni recomendaciones médicas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDismissed && prefs.enabled && (
            <button
              type="button"
              onClick={() => persistPrefs(restoreDismissedInsights(prefs))}
              className="min-h-9 px-3 rounded-full bg-secondary text-xs font-semibold text-foreground hover:bg-accent transition-colors"
            >
              {isEn ? 'Restore dismissed' : 'Mostrar descartadas'}
            </button>
          )}
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            onClick={() => persistPrefs({ ...prefs, enabled: !prefs.enabled })}
            className={`min-h-9 px-3 rounded-full text-xs font-semibold transition-colors ${
              prefs.enabled
                ? 'bg-secondary text-foreground hover:bg-accent'
                : 'bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            {prefs.enabled
              ? isEn ? 'Observations on' : 'Observaciones activas'
              : isEn ? 'Observations off' : 'Observaciones desactivadas'}
          </button>
        </div>
      </div>

      {!prefs.enabled ? (
        <p className="text-sm text-muted-foreground">
          {isEn
            ? 'Observations are turned off. Your progress metrics stay visible above.'
            : 'Las observaciones están desactivadas. Tus métricas de progreso siguen visibles arriba.'}
        </p>
      ) : insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {isEn
            ? 'Not enough matching logs in this period to show an observation yet.'
            : 'Aún no hay suficientes registros coincidentes en este periodo para mostrar una observación.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {insights.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl bg-muted p-4 flex flex-col gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {item.pinned && (
                    <Icon
                      name="push_pin"
                      size={15}
                      className="text-primary shrink-0"
                    />
                  )}
                  <h3 className="text-sm font-semibold text-foreground leading-snug">
                    {item.title}
                  </h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => persistPrefs(togglePinInsight(prefs, item.id))}
                    aria-label={
                      item.pinned
                        ? isEn ? `Unpin ${item.title}` : `Desfijar ${item.title}`
                        : isEn ? `Pin ${item.title}` : `Fijar ${item.title}`
                    }
                    title={
                      item.pinned
                        ? isEn ? 'Unpin' : 'Desfijar'
                        : isEn ? 'Pin' : 'Fijar'
                    }
                    className={`size-8 rounded-full inline-flex items-center justify-center transition-colors ${
                      item.pinned
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:bg-card hover:text-foreground'
                    }`}
                  >
                    <Icon name="push_pin" size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => persistPrefs(dismissInsight(prefs, item.id))}
                    aria-label={isEn ? `Dismiss ${item.title}` : `Descartar ${item.title}`}
                    title={isEn ? 'Dismiss' : 'Descartar'}
                    className="size-8 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-card hover:text-foreground transition-colors"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              </div>

              <p className="text-sm text-foreground/90 leading-relaxed">{item.body}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 mt-auto text-xs text-muted-foreground">
                <span>
                  {item.periodLabel} · {item.coverage}
                </span>
                <Link
                  href={item.href}
                  className="font-semibold text-foreground hover:underline inline-flex items-center gap-1"
                >
                  {item.linkLabel}
                  <Icon name="arrow_forward" size={14} />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
