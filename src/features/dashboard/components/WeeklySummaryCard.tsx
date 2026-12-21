'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useWeeklySummary } from '@/hooks/useWeeklySummary';
import { useSymptomFocus } from '@/features/health/pmos/useConfiguredSymptoms';
import { SaveVisitObservation } from '@/features/cycle/patterns/SaveVisitObservation';
import { SYMPTOM_KEYS, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import type {
  SummaryObservation,
  SummaryPeriodMode,
  SummaryTrend,
} from '@/lib/summary/weekly';

const GOALS_STORAGE_NAME = 'weekly_observation_goals';

interface PersonalGoal {
  id: string;
  label: string;
  symptomKey?: string;
}

function useWeeklyGoals() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [goals, setGoals] = useState<PersonalGoal[]>([]);
  const live = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    const raw = readUserJson(userId, GOALS_STORAGE_NAME);
    if (Array.isArray(raw)) {
      setGoals(
        raw.filter(
          (g): g is PersonalGoal =>
            !!g &&
            typeof g === 'object' &&
            typeof (g as PersonalGoal).id === 'string' &&
            typeof (g as PersonalGoal).label === 'string' &&
            (g as PersonalGoal).label.trim().length > 0,
        ),
      );
    } else {
      setGoals([]);
    }
    return () => {
      live.current = undefined;
    };
  }, [authReady, userId]);

  const persist = useCallback(
    (next: PersonalGoal[]) => {
      if (!authReady || live.current !== userId) return;
      setGoals(next);
      writeUserJson(userId, GOALS_STORAGE_NAME, next);
    },
    [authReady, userId],
  );

  const toggleGoal = useCallback(
    (goal: PersonalGoal) => {
      if (!authReady || live.current !== userId) return;
      setGoals((prev) => {
        const exists = prev.some((g) => g.id === goal.id || g.label.toLowerCase() === goal.label.toLowerCase());
        const next = exists
          ? prev.filter((g) => g.id !== goal.id && g.label.toLowerCase() !== goal.label.toLowerCase())
          : [...prev, goal].slice(-6);
        writeUserJson(userId, GOALS_STORAGE_NAME, next);
        return next;
      });
    },
    [authReady, userId],
  );

  const addGoal = useCallback(
    (label: string, symptomKey?: string) => {
      const clean = label.trim().slice(0, 80);
      if (!clean || !authReady || live.current !== userId) return;
      setGoals((prev) => {
        if (prev.some((g) => g.label.toLowerCase() === clean.toLowerCase())) return prev;
        const next = [...prev, { id: `goal-${Date.now()}`, label: clean, symptomKey }].slice(-6);
        writeUserJson(userId, GOALS_STORAGE_NAME, next);
        return next;
      });
    },
    [authReady, userId],
  );

  const removeGoal = useCallback(
    (id: string) => {
      persist(goals.filter((g) => g.id !== id));
    },
    [goals, persist],
  );

  return { goals, toggleGoal, addGoal, removeGoal };
}

function formatRangeLabel(startIso: string, endIso: string, es: boolean): string {
  const fmt = new Intl.DateTimeFormat(es ? 'es' : 'en', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
  return `${fmt.format(new Date(`${startIso}T12:00:00Z`))} – ${fmt.format(new Date(`${endIso}T12:00:00Z`))}`;
}

function trendMeta(trend: SummaryTrend, es: boolean) {
  switch (trend) {
    case 'improved':
      return {
        icon: 'trending_up',
        label: es ? 'Mejoró' : 'Improved',
        className: 'bg-verde-soft text-verde-ink',
      };
    case 'attention':
      return {
        icon: 'priority_high',
        label: es ? 'Atención' : 'Watch',
        className: 'bg-durazno-soft text-durazno-ink',
      };
    case 'neutral':
      return {
        icon: 'remove',
        label: es ? 'Estable' : 'Steady',
        className: 'bg-muted text-muted-foreground',
      };
    default:
      return null;
  }
}

export function WeeklySummaryCard({
  embedded = false,
  hideEnergy = false,
}: {
  embedded?: boolean;
  hideEnergy?: boolean;
}) {
  const { language } = useLanguage();
  const es = language === 'es';
  const lang = es ? 'es' : 'en';
  const { hideNumbers } = useDisplayPrefs();

  const [mode, setMode] = useState<SummaryPeriodMode>('week');
  const [offset, setOffset] = useState(0);
  const { summary, loading, partial, userId } = useWeeklySummary(lang, { mode, offset });
  const [focus, setFocus] = useSymptomFocus();
  const { goals, toggleGoal, addGoal, removeGoal } = useWeeklyGoals();

  const [savingObsId, setSavingObsId] = useState<string | null>(null);
  const [savedObsIds, setSavedObsIds] = useState<Record<string, 'saved' | 'error'>>({});
  const [customGoal, setCustomGoal] = useState('');

  const isMonth = mode === 'month';
  const number = new Intl.NumberFormat(es ? 'es' : 'en', { maximumFractionDigits: 1 });
  const readingsLabel = (count: number) =>
    es ? `${count} ${count === 1 ? 'lectura' : 'lecturas'}` : `${count} ${count === 1 ? 'reading' : 'readings'}`;

  const wrapperClass = embedded
    ? 'scroll-mt-4 flex flex-col gap-5'
    : 'scroll-mt-4 bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-5';

  const visibleRows = (summary?.comparisonRows ?? []).filter((row) => !(hideEnergy && row.kind === 'energy'));
  const improvedObs = (summary?.observations ?? []).filter(
    (o) => o.category === 'improved' && !(hideNumbers && o.kind === 'glucose'),
  );
  const attentionObs = (summary?.observations ?? []).filter(
    (o) => o.category === 'attention' && !(hideNumbers && o.kind === 'glucose'),
  );

  const isSymptomTracked = useCallback(
    (symptomKey?: string) => {
      if (!symptomKey) return false;
      return !!focus?.keys.includes(symptomKey as SymptomKey);
    },
    [focus],
  );

  const isObsTracked = useCallback(
    (obs: SummaryObservation) => {
      if (obs.symptomKey && isSymptomTracked(obs.symptomKey)) return true;
      return goals.some((g) => g.id === `obs-${obs.id}` || (obs.symptomKey && g.symptomKey === obs.symptomKey));
    },
    [goals, isSymptomTracked],
  );

  const handleStartTracking = (obs: SummaryObservation) => {
    if (obs.symptomKey && SYMPTOM_KEYS.includes(obs.symptomKey as SymptomKey)) {
      const key = obs.symptomKey as SymptomKey;
      if (focus?.keys.includes(key)) {
        const nextKeys = focus.keys.filter((k) => k !== key);
        setFocus(nextKeys.length > 0 ? { ...focus, keys: nextKeys } : null);
      } else {
        const start = summary?.endDate ?? new Date().toISOString().slice(0, 10);
        setFocus({
          keys: Array.from(new Set([...(focus?.keys ?? []), key])),
          durationWeeks: focus?.durationWeeks ?? 2,
          startedAt: focus?.startedAt || start,
        });
      }
      return;
    }
    toggleGoal({
      id: `obs-${obs.id}`,
      label: obs.title,
    });
  };

  const handleSaveGeneralObs = async (obs: SummaryObservation) => {
    if (!userId || savedObsIds[obs.id] === 'saved') return;
    setSavingObsId(obs.id);
    try {
      const body = hideNumbers ? obs.detailNoNumbers : obs.detail;
      const { error } = await supabase.from('visit_observations').insert({
        user_id: userId,
        symptom_key: null,
        start_date: obs.startDate,
        end_date: obs.endDate,
        days_present: null,
        days_evaluated: null,
        question: `${obs.title}: ${body}`.slice(0, 500),
      });
      setSavedObsIds((prev) => ({ ...prev, [obs.id]: error ? 'error' : 'saved' }));
    } catch {
      setSavedObsIds((prev) => ({ ...prev, [obs.id]: 'error' }));
    } finally {
      setSavingObsId(null);
    }
  };

  const handleToggleSuggested = (goal: { id: string; label: string; symptomKey?: string }) => {
    if (goal.symptomKey && SYMPTOM_KEYS.includes(goal.symptomKey as SymptomKey)) {
      const key = goal.symptomKey as SymptomKey;
      if (focus?.keys.includes(key)) {
        const nextKeys = focus.keys.filter((k) => k !== key);
        setFocus(nextKeys.length > 0 ? { ...focus, keys: nextKeys } : null);
      } else {
        const start = summary?.endDate ?? new Date().toISOString().slice(0, 10);
        setFocus({
          keys: Array.from(new Set([...(focus?.keys ?? []), key])),
          durationWeeks: focus?.durationWeeks ?? 2,
          startedAt: focus?.startedAt || start,
        });
      }
      return;
    }
    toggleGoal(goal);
  };

  const renderObservationList = (items: SummaryObservation[], category: 'improved' | 'attention') => {
    const isImproved = category === 'improved';
    return (
      <div className="rounded-2xl bg-secondary p-4 sm:p-5 flex flex-col gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-8 shrink-0 rounded-full inline-flex items-center justify-center ${
              isImproved ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'
            }`}
          >
            <Icon name={isImproved ? 'check_circle' : 'visibility'} size={18} />
          </span>
          <h3 className="text-foreground text-base font-semibold tracking-tight">
            {isImproved
              ? (es ? 'Qué ha mejorado' : 'What improved')
              : (es ? 'Qué merece atención' : 'What needs attention')}
          </h3>
        </div>

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground leading-relaxed text-pretty">
            {isImproved
              ? (es
                  ? `Todavía no hay cambios favorables claros respecto ${isMonth ? 'al mes anterior' : 'a la semana anterior'}.`
                  : `No clear positive shifts yet compared with last ${isMonth ? 'month' : 'week'}.`)
              : (es
                  ? 'Sin síntomas recurrentes ni alertas destacadas en este periodo.'
                  : 'No recurring symptoms or notable alerts in this period.')}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((obs) => {
              const tracked = isObsTracked(obs);
              const isSavingThis = savingObsId === obs.id;
              const saveState = savedObsIds[obs.id];
              const isSymptomKey = !!(obs.symptomKey && SYMPTOM_KEYS.includes(obs.symptomKey as SymptomKey));

              return (
                <li
                  key={obs.id}
                  className="rounded-2xl bg-card border border-border p-3.5 sm:p-4 flex flex-col gap-2.5"
                >
                  <div className="flex flex-col gap-1">
                    <p className="text-sm font-semibold text-foreground">{obs.title}</p>
                    <p className="text-sm text-muted-foreground leading-relaxed text-pretty">
                      {hideNumbers ? obs.detailNoNumbers : obs.detail}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <Link
                      href={obs.recordsHref}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-secondary px-3 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                    >
                      <Icon name="history" size={16} />
                      <span>{es ? 'Ver registros' : 'View records'}</span>
                    </Link>

                    {userId && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isSymptomKey) {
                            setSavingObsId((cur) => (cur === obs.id ? null : obs.id));
                          } else {
                            void handleSaveGeneralObs(obs);
                          }
                        }}
                        disabled={saveState === 'saved' || (!isSymptomKey && isSavingThis)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-secondary px-3 text-xs font-semibold text-foreground hover:bg-muted transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        <Icon name={saveState === 'saved' ? 'bookmark_added' : 'bookmark_add'} size={16} />
                        <span>
                          {saveState === 'saved'
                            ? (es ? 'Guardada en consulta' : 'Saved for visit')
                            : (!isSymptomKey && isSavingThis)
                              ? (es ? 'Guardando…' : 'Saving…')
                              : (es ? 'Guardar para consulta' : 'Save for visit')}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={tracked}
                      onClick={() => handleStartTracking(obs)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer ${
                        tracked
                          ? 'bg-rosa-soft text-rosa border border-rosa/25'
                          : 'bg-secondary text-foreground hover:bg-muted'
                      }`}
                    >
                      <Icon name={tracked ? 'check' : 'track_changes'} size={16} />
                      <span>
                        {tracked
                          ? (es ? 'En seguimiento' : 'Tracking')
                          : (es ? 'Seguir' : 'Track')}
                      </span>
                    </button>
                  </div>

                  {saveState === 'error' && (
                    <p role="alert" className="text-xs text-destructive">
                      {es ? 'No pudimos guardar esta observación. Inténtalo de nuevo.' : 'Could not save this observation. Try again.'}
                    </p>
                  )}

                  {isSymptomKey && savingObsId === obs.id && userId && (
                    <SaveVisitObservation
                      userId={userId}
                      lang={lang}
                      symptom={{
                        key: obs.symptomKey as SymptomKey,
                        days: obs.daysPresent ?? 0,
                        evaluatedDays: obs.daysEvaluated ?? 0,
                        bySeverity: { 0: 0, 1: 0, 2: 0, 3: 0 },
                        topPhase: null,
                        phases: { menstrual: 0, follicular: 0, ovulation: 0, luteal: 0 },
                        cycleDays: [],
                      }}
                      from={obs.startDate}
                      to={obs.endDate}
                      hideNumbers={hideNumbers}
                      onCancel={() => setSavingObsId(null)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    );
  };

  return (
    <section
      id={embedded ? undefined : 'weekly-summary'}
      className={wrapperClass}
      aria-labelledby="weekly-summary-title"
    >
      {/* Header + Period switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="size-10 shrink-0 rounded-full bg-rosa-soft border border-rosa/25 text-rosa inline-flex items-center justify-center"
          >
            <Icon name="insights" size={20} />
          </span>
          <div className="min-w-0">
            <h2 id="weekly-summary-title" className="text-foreground text-xl font-semibold tracking-tight">
              {isMonth
                ? (es ? 'Tu mes en Azela' : 'Your month in Azela')
                : (es ? 'Tu semana en Azela' : 'Your week in Azela')}
            </h2>
            {summary && (
              <p className="text-sm text-muted-foreground tabular-nums">
                {formatRangeLabel(summary.startDate, summary.endDate, es)}
                {!hideNumbers && (
                  <>
                    {' · '}
                    {es
                      ? `${summary.loggedDays} de ${summary.periodDays} días con registro`
                      : `${summary.loggedDays} of ${summary.periodDays} days logged`}
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label={es ? 'Periodo de comparación' : 'Comparison period'}
            className="inline-flex rounded-full bg-secondary p-1"
          >
            {(['week', 'month'] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setMode(m);
                    setOffset(0);
                  }}
                  className={`min-h-10 rounded-full px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m === 'week' ? (es ? 'Semana' : 'Week') : (es ? 'Mes' : 'Month')}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setOffset((v) => v + 1)}
              aria-label={isMonth ? (es ? 'Mes anterior' : 'Previous month') : (es ? 'Semana anterior' : 'Previous week')}
              className="size-10 rounded-full bg-secondary inline-flex items-center justify-center text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <Icon name="chevron_left" size={20} />
            </button>
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((v) => Math.max(0, v - 1))}
              aria-label={isMonth ? (es ? 'Mes siguiente' : 'Next month') : (es ? 'Semana siguiente' : 'Next week')}
              className="size-10 rounded-full bg-secondary inline-flex items-center justify-center text-foreground hover:bg-muted transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-default"
            >
              <Icon name="chevron_right" size={20} />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div
          className="flex flex-col gap-3"
          aria-busy="true"
          aria-label={es ? 'Cargando resumen…' : 'Loading summary…'}
        >
          <div className="h-44 rounded-2xl bg-secondary animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="h-28 rounded-2xl bg-secondary animate-pulse" />
            <div className="h-28 rounded-2xl bg-secondary animate-pulse" />
          </div>
        </div>
      ) : !summary ? (
        <p role="status" className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground">
          {es ? 'No pudimos cargar el resumen. Revisa tu conexión.' : 'Could not load the summary. Check your connection.'}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {partial && (
            <p role="status" className="text-sm text-muted-foreground">
              {es
                ? 'Mostramos los registros disponibles. El resumen puede estar incompleto.'
                : 'Showing available records. The summary may be incomplete.'}
            </p>
          )}

          {/* Comparison Table */}
          {visibleRows.length > 0 ? (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-secondary text-muted-foreground">
                    <th scope="col" className="px-4 py-3 font-medium text-xs uppercase tracking-wide">
                      {es ? 'Indicador' : 'Metric'}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium text-xs uppercase tracking-wide whitespace-nowrap">
                      {isMonth
                        ? (es ? 'Mes anterior' : 'Previous month')
                        : (es ? 'Semana anterior' : 'Previous week')}
                    </th>
                    <th scope="col" className="px-4 py-3 font-medium text-xs uppercase tracking-wide whitespace-nowrap">
                      {offset === 0
                        ? (isMonth ? (es ? 'Este mes' : 'This month') : (es ? 'Esta semana' : 'This week'))
                        : (isMonth ? (es ? 'Mes elegido' : 'Selected month') : (es ? 'Semana elegida' : 'Selected week'))}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleRows.map((row) => {
                    const meta = trendMeta(row.trend, es);
                    return (
                      <tr key={row.id}>
                        <th scope="row" className="px-4 py-3 font-medium text-foreground">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span>{row.label}</span>
                            {meta && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${meta.className}`}
                              >
                                <Icon name={meta.icon} size={14} />
                                <span>{meta.label}</span>
                              </span>
                            )}
                          </div>
                        </th>
                        <td className="px-4 py-3 text-muted-foreground tabular-nums whitespace-nowrap">
                          {hideNumbers ? row.previousText : row.previousDisplay}
                        </td>
                        <td className="px-4 py-3 font-semibold text-foreground tabular-nums whitespace-nowrap">
                          {hideNumbers ? row.currentText : row.currentDisplay}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl bg-secondary p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {es
                  ? 'Aún no hay suficientes registros en este periodo para mostrar comparaciones.'
                  : 'Not enough records in this period yet to show comparisons.'}
              </p>
              <Link
                href="/log"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover shrink-0"
              >
                <Icon name="edit_calendar" size={17} />
                <span>{es ? 'Registrar hoy' : 'Log today'}</span>
              </Link>
            </div>
          )}

          {/* Post-meal glucose summary strip (hidden in no-numbers mode) */}
          {!hideNumbers && summary.avgPostMealGlucose != null && (
            <div className="rounded-2xl bg-secondary px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 text-foreground">
                <Icon name="glucose" size={18} className="text-durazno-ink shrink-0" />
                <span>{es ? 'Glucosa post-comida promedio:' : 'Average post-meal glucose:'}</span>
                <strong className="tabular-nums font-semibold">
                  {number.format(summary.avgPostMealGlucose)} mg/dL
                </strong>
                <span className="text-xs text-muted-foreground tabular-nums">
                  ({readingsLabel(summary.postMealGlucoseCount)})
                </span>
              </div>
              <Link
                href="/pmos"
                className="inline-flex min-h-10 items-center text-xs font-semibold text-primary underline underline-offset-4"
              >
                {es ? 'Ver lecturas' : 'View readings'}
              </Link>
            </div>
          )}

          {/* Section 1 & 2: What improved / What needs attention */}
          {summary.loggedDays >= 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {renderObservationList(improvedObs, 'improved')}
              {renderObservationList(attentionObs, 'attention')}
            </div>
          )}

          {summary.loggedDays < 3 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-3.5">
              <p className="text-sm text-muted-foreground text-pretty">
                {es
                  ? 'Con al menos 3 días registrados podrás ver observaciones más útiles.'
                  : 'With at least 3 logged days you will see more useful observations.'}
              </p>
              <Link
                href="/log"
                className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover shrink-0"
              >
                <Icon name="edit_calendar" size={17} />
                <span>{es ? 'Registrar para completar tu semana' : 'Log to fill in your week'}</span>
              </Link>
            </div>
          )}

          {/* Section 3: What you want to observe next week / month */}
          <div className="rounded-2xl bg-secondary p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-8 shrink-0 rounded-full bg-rosa-soft text-rosa inline-flex items-center justify-center"
              >
                <Icon name="flag" size={18} />
              </span>
              <h3 className="text-foreground text-base font-semibold tracking-tight">
                {isMonth
                  ? (es ? 'Qué quieres observar el próximo mes' : 'What you want to watch next month')
                  : (es ? 'Qué quieres observar la próxima semana' : 'What you want to watch next week')}
              </h3>
            </div>

            {summary.suggestedGoals.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {summary.suggestedGoals.map((goal) => {
                  const active = goal.symptomKey
                    ? isSymptomTracked(goal.symptomKey)
                    : goals.some((g) => g.id === goal.id || g.label.toLowerCase() === goal.label.toLowerCase());
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleToggleSuggested(goal)}
                      className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-rosa-soft text-rosa border-rosa/30'
                          : 'bg-card text-foreground border-border hover:bg-muted'
                      }`}
                    >
                      <Icon name={active ? 'check' : 'add'} size={16} />
                      <span>{goal.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {goals.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1">
                {goals.map((goal) => (
                  <li
                    key={goal.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border pl-3.5 pr-1.5 min-h-10 text-xs font-medium text-foreground"
                  >
                    <span>{goal.label}</span>
                    <button
                      type="button"
                      onClick={() => removeGoal(goal.id)}
                      aria-label={es ? `Quitar objetivo ${goal.label}` : `Remove goal ${goal.label}`}
                      className="size-7 rounded-full inline-flex items-center justify-center text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form
              className="flex flex-col sm:flex-row gap-2 pt-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (!customGoal.trim()) return;
                addGoal(customGoal);
                setCustomGoal('');
              }}
            >
              <label htmlFor="weekly-goal-input" className="sr-only">
                {es ? 'Añadir objetivo personal' : 'Add personal goal'}
              </label>
              <input
                id="weekly-goal-input"
                type="text"
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                maxLength={80}
                placeholder={es ? 'Ej. Observar hinchazón después de cenar…' : 'E.g. Watch bloating after dinner…'}
                className="flex-1 min-h-10 rounded-full bg-card border border-border px-4 text-sm text-foreground placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
              <button
                type="submit"
                disabled={!customGoal.trim()}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Icon name="add" size={16} />
                <span>{es ? 'Añadir' : 'Add'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
