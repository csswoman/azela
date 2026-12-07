'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { addDays, type MealSlot } from '@/lib/planner/week';
import { todayLocal } from '@/features/health/pmos/shared';
import { Icon } from '@/components/ui/Icon';
import {
  groupMealGlucose,
  hasEnoughMealData,
  hasEnoughTrendData,
  SPIKE_THRESHOLD_MG_DL,
  summarizeMealGlucoseTrends,
  summarizePostMealRange,
  type MealGlucosePeriodComparison,
  type MealGlucoseReading,
  type MealGlucoseTrends,
} from '@/lib/pmos/mealGlucose';

const SLOT_LABELS: Record<'es' | 'en', Record<MealSlot, string>> = {
  es: { breakfast: 'Post-desayuno', lunch: 'Post-almuerzo', snack: 'Post-merienda', dinner: 'Post-cena' },
  en: { breakfast: 'Post-breakfast', lunch: 'Post-lunch', snack: 'Post-snack', dinner: 'Post-dinner' },
};

function ComparisonRow({
  label,
  cmp,
  es,
}: {
  label: string;
  cmp: MealGlucosePeriodComparison;
  es: boolean;
}) {
  const absDelta = Math.abs(cmp.deltaPct);
  const badgeTone =
    cmp.deltaPct < 0
      ? 'bg-verde-soft text-verde-ink'
      : cmp.deltaPct > 0
        ? 'bg-durazno-soft text-durazno-ink'
        : 'bg-secondary text-muted-foreground';
  const badgeText =
    cmp.deltaPct === 0
      ? es ? 'Sin cambio' : 'Unchanged'
      : cmp.deltaPct < 0
        ? es ? `${absDelta}% menos` : `${absDelta}% lower`
        : es ? `${absDelta}% más` : `${absDelta}% higher`;

  return (
    <li className="rounded-2xl bg-secondary p-3.5 sm:p-4 flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm sm:text-base font-semibold text-foreground">{label}</span>
        <span className={`text-xs font-semibold rounded-full px-3 py-1 tabular-nums ${badgeTone}`}>
          {badgeText}
        </span>
      </div>
      <p className="text-sm text-foreground tabular-nums">
        <span className="font-semibold">{Math.round(cmp.currentAvg)} mg/dL</span>{' '}
        <span className="text-muted-foreground">
          {es ? `esta semana (n=${cmp.currentCount})` : `this week (n=${cmp.currentCount})`}
        </span>
        <span className="text-muted-foreground"> · </span>
        <span className="text-muted-foreground">
          {es
            ? `anterior: ${Math.round(cmp.previousAvg)} mg/dL (n=${cmp.previousCount})`
            : `previous: ${Math.round(cmp.previousAvg)} mg/dL (n=${cmp.previousCount})`}
        </span>
      </p>
    </li>
  );
}

/** Shared weekly comparison list for post-meal glucose (overall + by meal slot). */
export const MealGlucoseTrendsList: React.FC<{ lang: 'es' | 'en'; trends: MealGlucoseTrends }> = ({ lang, trends }) => {
  if (!hasEnoughTrendData(trends)) return null;
  const es = lang === 'es';
  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {es ? 'Tendencia semanal (7 días vs. 7 días previos)' : 'Weekly trend (7 days vs. prior 7 days)'}
      </h3>
      <ul className="flex flex-col gap-2.5">
        {trends.overall && (
          <ComparisonRow
            label={es ? 'Promedio post-comida' : 'Post-meal average'}
            cmp={trends.overall}
            es={es}
          />
        )}
        {trends.slots.map((s) => (
          <ComparisonRow key={s.slot} label={SLOT_LABELS[lang][s.slot]} cmp={s} es={es} />
        ))}
      </ul>
    </div>
  );
};

/** Post-meal glucose evolution shown inside /nutrition -> Analyze plate for signed-in PMOS users. */
export const PostMealGlucoseTrendsCard: React.FC<{ isEs: boolean }> = ({ isEs }) => {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const revision = useRecordsRevision();
  const [readings, setReadings] = useState<MealGlucoseReading[] | null>(null);

  const load = useCallback(async () => {
    if (!userId) { setReadings(null); return; }
    const since = addDays(todayLocal(), -28);
    const { data, error } = await supabase
      .from('pmos_metrics')
      .select('date,glucose_mg_dl,meal_label,meal_slot,minutes_after_meal')
      .eq('user_id', userId)
      .eq('glucose_context', 'post_meal')
      .not('glucose_mg_dl', 'is', null)
      .gte('date', since);
    if (error || !data) { setReadings(null); return; }
    setReadings(
      data.map((m) => ({
        date: m.date ? String(m.date).slice(0, 10) : undefined,
        glucose: Number(m.glucose_mg_dl),
        mealLabel: m.meal_label,
        mealSlot: m.meal_slot,
        minutesAfterMeal: m.minutes_after_meal,
      })),
    );
  }, [userId]);

  useEffect(() => {
    void load();
    const onRefresh = () => { void load(); };
    window.addEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(RECORDS_REFRESH_EVENT, onRefresh);
  }, [load, revision]);

  const lang = isEs ? 'es' : 'en';
  const today = todayLocal();
  const trends = useMemo(() => summarizeMealGlucoseTrends(readings ?? [], today), [readings, today]);
  const groups = useMemo(() => groupMealGlucose(readings ?? []), [readings]);

  if (!readings || readings.length === 0) return null;

  const showTrends = hasEnoughTrendData(trends);
  const showGroups = hasEnoughMealData(groups);

  return (
    <section
      aria-labelledby="post-meal-trends-title"
      className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-7 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id="post-meal-trends-title" className="text-foreground text-lg sm:text-xl font-semibold text-balance flex items-center gap-2">
            <Icon name="show_chart" size={20} className="text-vino" />
            {isEs ? 'Tendencias de glucosa post-comida' : 'Post-meal glucose trends'}
          </h3>
          <p className="text-sm text-muted-foreground text-pretty mt-0.5">
            {isEs
              ? 'Tus lecturas después de comer comparadas entre esta semana y la anterior.'
              : 'Your post-meal readings compared between this week and last week.'}
          </p>
        </div>
        <Link
          href="/pmos?tab=labs"
          className="inline-flex items-center gap-1 min-h-10 text-sm font-semibold text-vino hover:underline underline-offset-4"
        >
          {isEs ? 'Registrar lectura' : 'Log reading'}
          <Icon name="arrow_forward" size={14} />
        </Link>
      </div>

      {showTrends ? (
        <MealGlucoseTrendsList lang={lang} trends={trends} />
      ) : (
        <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4 text-pretty">
          {isEs
            ? `Llevas ${readings.length} ${readings.length === 1 ? 'lectura post-comida' : 'lecturas post-comida'} en los últimos 28 días. Con al menos 2 lecturas esta semana y 2 la semana anterior verás tu evolución porcentual.`
            : `You have ${readings.length} post-meal ${readings.length === 1 ? 'reading' : 'readings'} in the last 28 days. With at least 2 readings this week and 2 last week you will see your weekly change.`}
        </p>
      )}

      {showGroups && (
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {isEs ? 'Por comida registrada' : 'By logged meal'}
          </h4>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {groups.slice(0, 4).map((g) => (
              <li key={g.key} className="rounded-2xl bg-secondary p-3.5 flex flex-col gap-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground truncate">{g.label}</span>
                  <span className="text-sm font-semibold text-foreground tabular-nums shrink-0">{Math.round(g.averageMgDl)} mg/dL</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                  <span>{isEs ? `${g.count} lecturas` : `${g.count} readings`}</span>
                  {g.aboveThreshold && (
                    <span className="font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink">
                      {isEs ? `2 h > ${SPIKE_THRESHOLD_MG_DL}` : `2 h > ${SPIKE_THRESHOLD_MG_DL}`}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-muted-foreground text-pretty">
        {isEs
          ? 'Observación de tus propios datos, no un diagnóstico. Manda el rango de referencia de tu laboratorio.'
          : "Observation from your own data, not a diagnosis. Your laboratory's reference range prevails."}
      </p>
    </section>
  );
};

/** Aggregated post-meal glucose card for /trends across the selected date range. */
export const TrendsPostMealGlucoseCard: React.FC<{
  lang: 'es' | 'en';
  range: number;
  fromIso: string;
  toIso: string;
  readings: readonly MealGlucoseReading[];
}> = ({ lang, range, fromIso, toIso, readings }) => {
  const es = lang === 'es';
  const summary = useMemo(() => summarizePostMealRange(readings, fromIso, toIso), [readings, fromIso, toIso]);
  const trends = useMemo(() => summarizeMealGlucoseTrends(readings, toIso), [readings, toIso]);
  const inRangeReadings = useMemo(
    () => readings.filter((r) => !!r.date && r.date >= fromIso && r.date <= toIso),
    [readings, fromIso, toIso],
  );
  const groups = useMemo(() => groupMealGlucose(inRangeReadings), [inRangeReadings]);
  const showTrends = hasEnoughTrendData(trends);
  const showGroups = hasEnoughMealData(groups);

  if (!summary && !showTrends) return null;

  const readingsLabel = (n: number) => (es ? `${n} ${n === 1 ? 'lectura' : 'lecturas'}` : `${n} ${n === 1 ? 'reading' : 'readings'}`);

  return (
    <section
      aria-labelledby="trends-post-meal-title"
      className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="size-10 shrink-0 rounded-full bg-durazno-soft text-durazno-ink inline-flex items-center justify-center"
          >
            <Icon name="glucose" size={20} />
          </span>
          <div className="min-w-0">
            <h2 id="trends-post-meal-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">
              {es ? 'Glucosa post-comida' : 'Post-meal glucose'}
            </h2>
            <p className="text-sm text-muted-foreground text-pretty">
              {es ? `Resumen agregado de los últimos ${range} días` : `Aggregated summary over the last ${range} days`}
            </p>
          </div>
        </div>
        <Link
          href="/pmos?tab=labs"
          className="inline-flex items-center gap-1 min-h-10 text-sm font-semibold text-vino hover:underline underline-offset-4"
        >
          {es ? 'Ver o registrar en SOMP' : 'View or log in PMOS'}
          <Icon name="arrow_forward" size={14} />
        </Link>
      </div>

      {summary && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-secondary px-4 py-3.5 flex flex-col gap-1 min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              {es ? `Promedio (${range} días)` : `Average (${range} days)`}
            </dt>
            <dd className="flex items-baseline gap-1.5 text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {Math.round(summary.averageMgDl)}
              <span className="text-sm font-medium text-muted-foreground">mg/dL</span>
            </dd>
            <dd className="text-xs text-muted-foreground tabular-nums">
              {readingsLabel(summary.count)} · {es ? 'rango' : 'range'} {Math.round(summary.minMgDl)}–{Math.round(summary.maxMgDl)} mg/dL
            </dd>
          </div>
          {summary.count120 > 0 && summary.average120MgDl != null && (
            <div className="rounded-2xl bg-secondary px-4 py-3.5 flex flex-col gap-1 min-w-0">
              <dt className="text-xs font-medium text-muted-foreground">
                {es ? 'Promedio a las 2 h' : '2 h average'}
              </dt>
              <dd className="flex flex-wrap items-center gap-2">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {Math.round(summary.average120MgDl)}{' '}
                  <span className="text-sm font-medium text-muted-foreground">mg/dL</span>
                </span>
                {summary.spikes120 > 0 && (
                  <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink tabular-nums">
                    {summary.spikes120} &gt; {SPIKE_THRESHOLD_MG_DL}
                  </span>
                )}
              </dd>
              <dd className="text-xs text-muted-foreground tabular-nums">{readingsLabel(summary.count120)}</dd>
            </div>
          )}
        </dl>
      )}

      {showTrends && <MealGlucoseTrendsList lang={lang} trends={trends} />}

      {showGroups && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Comidas con más lecturas' : 'Meals with most readings'}
          </h3>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {groups.slice(0, 4).map((g) => (
              <li key={g.key} className="rounded-2xl bg-secondary p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{g.label}</p>
                  <p className="text-xs text-muted-foreground">{readingsLabel(g.count)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {g.aboveThreshold && (
                    <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink">
                      2 h &gt; {SPIKE_THRESHOLD_MG_DL}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-foreground tabular-nums">{Math.round(g.averageMgDl)} mg/dL</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-xs text-text-tertiary text-pretty">
        {es
          ? 'Observación de tus propios datos, no un diagnóstico. Manda el rango de referencia de tu laboratorio.'
          : "Observation from your own data, not a diagnosis. Your laboratory's reference range prevails."}
      </p>
    </section>
  );
};
