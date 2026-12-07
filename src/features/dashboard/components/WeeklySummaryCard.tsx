'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useWeeklySummary } from '@/hooks/useWeeklySummary';

export function WeeklySummaryCard({ embedded = false }: { embedded?: boolean }) {
  const { language } = useLanguage();
  const es = language === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const { summary, loading, partial } = useWeeklySummary(es ? 'es' : 'en');
  const number = new Intl.NumberFormat(es ? 'es' : 'en', { maximumFractionDigits: 1 });
  const entries = (count: number) =>
    es ? `${count} ${count === 1 ? 'registro' : 'registros'}` : `${count} ${count === 1 ? 'entry' : 'entries'}`;
  const readingsLabel = (count: number) =>
    es ? `${count} ${count === 1 ? 'lectura' : 'lecturas'}` : `${count} ${count === 1 ? 'reading' : 'readings'}`;

  const wrapperClass = embedded
    ? 'scroll-mt-4 flex flex-col gap-4'
    : 'scroll-mt-4 bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5';

  const hasPostMeal = !hideNumbers && summary?.avgPostMealGlucose != null;
  const hasMetrics = summary && (summary.avgEnergy != null || summary.avgSleep != null || hasPostMeal);
  const metricCount = (summary?.avgEnergy != null ? 1 : 0) + (summary?.avgSleep != null ? 1 : 0) + (hasPostMeal ? 1 : 0);
  const needsComparisonNote =
    summary && summary.avgEnergy != null && (summary.energyCount < 2 || summary.previousEnergyCount < 2);

  return (
    <section id={embedded ? undefined : 'weekly-summary'} className={wrapperClass} aria-labelledby="weekly-summary-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="size-10 shrink-0 rounded-full bg-rosa-soft border border-rosa/25 text-rosa inline-flex items-center justify-center"
          >
            <Icon name="insights" size={20} />
          </span>
          <div className="min-w-0">
            <h2 id="weekly-summary-title" className="text-foreground text-xl font-semibold tracking-tight">
              {es ? 'Resumen semanal (últimos 7 días)' : 'Weekly summary (last 7 days)'}
            </h2>
            {summary && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {es ? `${summary.loggedDays} de los últimos 7 días con registro` : `${summary.loggedDays} of the last 7 days logged`}
              </p>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] gap-4" aria-busy="true" aria-label={es ? 'Cargando resumen…' : 'Loading summary…'}>
          <div className="h-24 rounded-2xl bg-secondary animate-pulse" />
          <div className="h-24 rounded-2xl bg-secondary animate-pulse" />
        </div>
      ) : !summary ? (
        <p role="status" className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground">
          {es ? 'No pudimos cargar el resumen. Revisa tu conexión.' : 'Could not load the summary. Check your connection.'}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {partial && (
            <p role="status" className="text-sm text-muted-foreground">
              {es
                ? 'Mostramos los registros disponibles. El resumen puede estar incompleto.'
                : 'Showing available records. The summary may be incomplete.'}
            </p>
          )}

          <div className={`grid grid-cols-1 ${hasMetrics && !embedded ? (metricCount >= 3 ? 'lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]') : ''} gap-4 items-stretch`}>
            {hasMetrics && (
              <dl className={`grid ${metricCount >= 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'} gap-3`}>
                {summary.avgEnergy != null && (
                  <div className="rounded-2xl bg-secondary px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0">
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Icon name="bolt" size={15} className="text-rosa shrink-0" />
                      <span>{es ? 'Energía' : 'Energy'}</span>
                    </dt>
                    <dd className="flex flex-col">
                      <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground leading-tight">
                        {number.format(summary.avgEnergy)}
                        <span className="text-sm font-medium text-muted-foreground"> / 10</span>
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums mt-0.5">{entries(summary.energyCount)}</span>
                    </dd>
                  </div>
                )}
                {summary.avgSleep != null && (
                  <div className="rounded-2xl bg-secondary px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0">
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Icon name="bedtime" size={15} className="text-lila shrink-0" />
                      <span>{es ? 'Sueño' : 'Sleep'}</span>
                    </dt>
                    <dd className="flex flex-col">
                      <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground leading-tight">
                        {number.format(summary.avgSleep)}
                        <span className="text-sm font-medium text-muted-foreground"> h</span>
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums mt-0.5">{entries(summary.sleepCount)}</span>
                    </dd>
                  </div>
                )}
                {hasPostMeal && summary.avgPostMealGlucose != null && (
                  <div className="rounded-2xl bg-secondary px-4 py-3.5 flex flex-col justify-between gap-1.5 min-w-0 col-span-2 sm:col-span-1">
                    <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Icon name="glucose" size={15} className="text-durazno-ink shrink-0" />
                      <span>{es ? 'Glucosa post-comida' : 'Post-meal glucose'}</span>
                    </dt>
                    <dd className="flex flex-col">
                      <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground leading-tight">
                        {number.format(summary.avgPostMealGlucose)}
                        <span className="text-sm font-medium text-muted-foreground"> mg/dL</span>
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums mt-0.5">{readingsLabel(summary.postMealGlucoseCount)}</span>
                    </dd>
                  </div>
                )}
              </dl>
            )}

            <div className="rounded-2xl bg-secondary px-4 py-4 sm:px-5 flex flex-col justify-between gap-3 min-w-0">
              <div className="flex flex-col gap-2 text-sm">
                {needsComparisonNote && (
                  <p className="text-muted-foreground leading-relaxed text-pretty">
                    {es
                      ? `La semana anterior tiene ${entries(summary.previousEnergyCount)} de energía. Se necesitan al menos 2 registros por semana para comparar.`
                      : `Last week has ${entries(summary.previousEnergyCount)} for energy. Comparing weeks requires at least 2 entries in each week.`}
                  </p>
                )}

                {summary.loggedDays >= 3 && summary.insights.length > 0 ? (
                  <ul className="space-y-1.5 text-foreground/90">
                    {summary.insights.map((insight) => (
                      <li key={insight} className="flex items-start gap-2 text-pretty">
                        <Icon name="check_circle" size={16} className="text-verde-ink shrink-0 mt-0.5" />
                        <span>{insight}</span>
                      </li>
                    ))}
                  </ul>
                ) : summary.loggedDays >= 3 ? (
                  <p className="text-muted-foreground text-pretty">
                    {es ? 'Sin cambios marcados en los datos disponibles.' : 'No marked changes in the available data.'}
                  </p>
                ) : null}
              </div>

              {summary.loggedDays < 3 && (
                <div>
                  <Link
                    href="/log"
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    <Icon name="edit_calendar" size={17} />
                    <span>{es ? 'Registrar para completar tu semana' : 'Log to fill in your week'}</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
