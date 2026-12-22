'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useCareProgress } from '@/hooks/useCareProgress';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { readDifficultDayState } from '@/lib/today/difficultDayMode';
import { PersonalInsightsSection } from '@/features/progress/PersonalInsightsSection';
import { parseISODate } from '@/lib/planner/week';
import {
  HABIT_STATUS_META,
  type CareProgressPeriod,
  type HabitProgressItem,
} from '@/lib/summary/careProgress';

interface Props {
  language: 'en' | 'es';
  hideNumbers: boolean;
}

const PERIODS: Array<{ value: CareProgressPeriod; es: string; en: string }> = [
  { value: 'week', es: 'Semana', en: 'Week' },
  { value: 'month', es: 'Mes', en: 'Month' },
  { value: '3m', es: '3 meses', en: '3 months' },
  { value: 'year', es: 'Año', en: 'Year' },
];

const LEGEND_KEYS = ['done', 'partial', 'pending', 'unlogged', 'skipped', 'rest'] as const;

function formatShortDate(iso: string, language: 'en' | 'es'): string {
  return new Intl.DateTimeFormat(language === 'es' ? 'es' : 'en', {
    day: 'numeric',
    month: 'short',
  }).format(parseISODate(iso));
}

function formatRangeLabel(start: string, end: string, language: 'en' | 'es'): string {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  if (sameYear && start.slice(0, 7) === '01' && end.slice(5) === '12-31') {
    return start.slice(0, 4);
  }
  return `${formatShortDate(start, language)} – ${formatShortDate(end, language)}`;
}

export const CareProgressPanel: React.FC<Props> = ({ language, hideNumbers }) => {
  const isEn = language === 'en';
  const [period, setPeriod] = useState<CareProgressPeriod>('week');
  const [offset, setOffset] = useState(0);
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);

  const {
    range,
    movement,
    nutrition,
    skincare,
    habits,
    mealIntakes,
    dailyLogs,
    workoutDates,
    periodStarts,
    cycleLength,
    predictionsDisabled,
    userId,
    loading,
    hasPendingSync,
    partial,
    signedIn,
  } = useCareProgress(period, offset, language);
  const care = useCarePrefs();
  const difficultDay = readDifficultDayState(userId).active;

  const handlePeriodChange = (next: CareProgressPeriod) => {
    setPeriod(next);
    setOffset(0);
  };

  const rangeText = formatRangeLabel(range.start, range.end, language);
  const prevRangeText = formatRangeLabel(range.prevStart, range.prevEnd, language);

  if (!signedIn && !loading) {
    return (
      <section className="bg-card rounded-3xl p-6 sm:p-8 flex flex-col gap-3">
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

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* Period filter & date navigation */}
      <section className="bg-card rounded-3xl p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label={isEn ? 'Progress period' : 'Periodo de progreso'}
            className="inline-flex p-1 rounded-full bg-secondary gap-1 overflow-x-auto max-w-full"
          >
            {PERIODS.map((p) => {
              const active = period === p.value;
              return (
                <button
                  key={p.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handlePeriodChange(p.value)}
                  className={`min-h-10 px-4 rounded-full text-sm font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {isEn ? p.en : p.es}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOffset((v) => v + 1)}
              aria-label={isEn ? 'Previous period' : 'Periodo anterior'}
              className="size-10 rounded-full bg-muted text-foreground inline-flex items-center justify-center hover:bg-accent transition-colors"
            >
              <Icon name="chevron_left" size={20} />
            </button>
            <span className="text-sm font-semibold text-foreground min-w-[130px] text-center">
              {rangeText}
            </span>
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((v) => Math.max(0, v - 1))}
              aria-label={isEn ? 'Next period' : 'Periodo siguiente'}
              className="size-10 rounded-full bg-muted text-foreground inline-flex items-center justify-center hover:bg-accent transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Icon name="chevron_right" size={20} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            {isEn ? `Compared with ${prevRangeText}` : `Comparado con ${prevRangeText}`}
            {range.isOpen
              ? isEn
                ? ' (elapsed days only)'
                : ' (solo días transcurridos)'
              : ''}
          </span>
          {hasPendingSync && (
            <span className="inline-flex items-center gap-1 text-durazno-ink font-medium">
              <Icon name="sync" size={14} />
              {isEn ? 'Includes changes pending sync' : 'Incluye cambios pendientes de sincronizar'}
            </span>
          )}
          {partial && (
            <span className="inline-flex items-center gap-1 text-durazno-ink font-medium">
              <Icon name="info" size={14} />
              {isEn ? 'Some records could not be loaded' : 'Algunos registros no se pudieron cargar'}
            </span>
          )}
        </div>
      </section>

      {loading && !movement ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="bg-card rounded-3xl p-6 h-44 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Separate area cards — intentionally no arbitrary global score */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Movement */}
            <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-full bg-lila-soft text-lila-ink inline-flex items-center justify-center">
                    <Icon name="fitness_center" size={20} />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">
                      {isEn ? 'Movement' : 'Movimiento'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {isEn ? 'Sessions and active days separated' : 'Sesiones y días activos por separado'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/routines"
                  className="min-h-10 px-3 rounded-full bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1 hover:bg-accent transition-colors shrink-0"
                >
                  {isEn ? 'Open' : 'Ver'}
                  <Icon name="chevron_right" size={16} />
                </Link>
              </div>

              {movement && (
                hideNumbers ? (
                  <div className="flex flex-col gap-1">
                    <p
                      className="text-2xl font-semibold tracking-tight text-foreground"
                      aria-label={isEn ? `Movement level: ${movement.qualitative}` : `Nivel de movimiento: ${movement.qualitative}`}
                    >
                      {movement.qualitative}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {isEn
                        ? `Previous period: ${movement.qualitativePrev}.`
                        : `Periodo anterior: ${movement.qualitativePrev}.`}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-3 gap-2">
                      <MetricBox
                        label={isEn ? 'Sessions' : 'Sesiones'}
                        value={String(movement.sessions)}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${movement.prevSessions}`}
                      />
                      <MetricBox
                        label={isEn ? 'Active days' : 'Días activos'}
                        value={String(movement.activeDays)}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${movement.prevActiveDays}`}
                      />
                      <MetricBox
                        label={isEn ? 'Minutes' : 'Minutos'}
                        value={String(movement.minutes)}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${movement.prevMinutes}`}
                      />
                    </div>
                    {movement.knownDistanceKm != null && (
                      <p className="text-xs text-muted-foreground">
                        {isEn
                          ? `Logged distance: ${movement.knownDistanceKm} km`
                          : `Distancia registrada: ${movement.knownDistanceKm} km`}
                      </p>
                    )}
                    {movement.exerciseEvolution.length > 0 && (
                      <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                        <p className="text-xs font-semibold text-muted-foreground">
                          {isEn ? 'Exercise evolution' : 'Evolución por ejercicio'}
                        </p>
                        {movement.exerciseEvolution.map((ex) => (
                          <div key={ex.key} className="flex items-center justify-between text-xs">
                            <span className="text-foreground truncate pr-2">{ex.name}</span>
                            <span className="text-muted-foreground shrink-0">
                              {ex.currentBestKg} kg
                              {ex.deltaKg != null && ex.deltaKg !== 0
                                ? ` (${ex.deltaKg > 0 ? '+' : ''}${ex.deltaKg} kg)`
                                : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              )}
            </section>

            {/* Nutrition */}
            <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-full bg-rosa-soft text-vino inline-flex items-center justify-center">
                    <Icon name="restaurant" size={20} />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">
                      {isEn ? 'Nutrition' : 'Alimentación'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {isEn ? 'Plan slots and free intakes separated' : 'Plan e ingestas libres por separado'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/nutrition"
                  className="min-h-10 px-3 rounded-full bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1 hover:bg-accent transition-colors shrink-0"
                >
                  {isEn ? 'Open' : 'Ver'}
                  <Icon name="chevron_right" size={16} />
                </Link>
              </div>

              {nutrition && (
                hideNumbers ? (
                  <div className="flex flex-col gap-1">
                    <p
                      className="text-2xl font-semibold tracking-tight text-foreground"
                      aria-label={isEn ? `Nutrition consistency: ${nutrition.qualitative}` : `Constancia de alimentación: ${nutrition.qualitative}`}
                    >
                      {nutrition.qualitative}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {nutrition.emptyReason === 'no_planned'
                        ? isEn
                          ? 'No planned meals in this period.'
                          : 'No hay comidas planificadas en este periodo.'
                        : isEn
                          ? `Previous period: ${nutrition.qualitativePrev}.`
                          : `Periodo anterior: ${nutrition.qualitativePrev}.`}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {nutrition.emptyReason === 'no_planned' ? (
                      <p className="text-sm font-medium text-muted-foreground">
                        {isEn ? 'No planned activities' : 'Sin actividades previstas'}
                      </p>
                    ) : (
                      <MetricBox
                        label={isEn ? 'Planned meals completed' : 'Franjas planificadas cumplidas'}
                        value={`${nutrition.plannedDone} / ${nutrition.plannedTotal}`}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${nutrition.prevPlannedDone}/${nutrition.prevPlannedTotal}`}
                      />
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <MetricBox
                        label={isEn ? 'Free intakes' : 'Ingestas libres'}
                        value={String(nutrition.freeIntakes)}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${nutrition.prevFreeIntakes}`}
                      />
                      <MetricBox
                        label={isEn ? 'Cooked from pantry' : 'Preparaciones propias'}
                        value={String(nutrition.ownIngredientPreps)}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${nutrition.prevOwnIngredientPreps}`}
                      />
                    </div>
                    {nutrition.preliminaryCount > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {isEn
                          ? `${nutrition.preliminaryCount} unconfirmed photo/text analyses are excluded.`
                          : `${nutrition.preliminaryCount} análisis preliminares sin confirmar no se suman como ingesta.`}
                      </p>
                    )}
                  </div>
                )
              )}
            </section>

            {/* Skincare */}
            <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-full bg-verde-soft text-verde-ink inline-flex items-center justify-center">
                    <Icon name="spa" size={20} />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">
                      {isEn ? 'Skin care' : 'Piel'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {isEn ? 'Private timeline · partials counted separately' : 'Cronología privada · parciales aparte'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/skincare"
                  className="min-h-10 px-3 rounded-full bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1 hover:bg-accent transition-colors shrink-0"
                >
                  {isEn ? 'Open' : 'Ver'}
                  <Icon name="chevron_right" size={16} />
                </Link>
              </div>

              {skincare && (
                hideNumbers ? (
                  <div className="flex flex-col gap-1">
                    <p
                      className="text-2xl font-semibold tracking-tight text-foreground"
                      aria-label={isEn ? `Skin care consistency: ${skincare.qualitative}` : `Constancia de piel: ${skincare.qualitative}`}
                    >
                      {skincare.qualitative}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {skincare.partial > 0
                        ? isEn
                          ? 'Includes some partial routines.'
                          : 'Incluye algunas rutinas parciales.'
                        : isEn
                          ? `Previous period: ${skincare.qualitativePrev}.`
                          : `Periodo anterior: ${skincare.qualitativePrev}.`}
                    </p>
                  </div>
                ) : skincare.emptyReason === 'no_planned' ? (
                  <p className="text-sm font-medium text-muted-foreground">
                    {isEn ? 'No planned activities' : 'Sin actividades previstas'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-3 gap-2">
                      <MetricBox
                        label={isEn ? 'Completed' : 'Completas'}
                        value={`${skincare.completed}/${skincare.scheduled}`}
                        hint={`${isEn ? 'Prev' : 'Ant.'}: ${skincare.prevCompleted}/${skincare.prevScheduled}`}
                      />
                      <MetricBox
                        label={isEn ? 'Partial' : 'Parciales'}
                        value={String(skincare.partial)}
                        hint={isEn ? 'Not full' : 'Aparte'}
                      />
                      <MetricBox
                        label={isEn ? 'Skipped' : 'Omitidas'}
                        value={String(skincare.skipped)}
                        hint={skincare.unlogged > 0 ? `${skincare.unlogged} ${isEn ? 'no log' : 'sin reg.'}` : undefined}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5 pt-2 border-t border-border">
                      {skincare.slots.map((slot) => (
                        <div key={slot.time} className="flex items-center justify-between text-xs">
                          <span className="text-foreground">
                            {slot.time === 'morning'
                              ? isEn ? 'Morning routine' : 'Rutina de mañana'
                              : isEn ? 'Evening routine' : 'Rutina de noche'}
                          </span>
                          <span className="text-muted-foreground">
                            {slot.scheduled === 0
                              ? isEn ? 'No planned activities' : 'Sin actividades previstas'
                              : `${slot.completed}/${slot.scheduled}${slot.partial > 0 ? ` · ${slot.partial} ${isEn ? 'partial' : 'parc.'}` : ''}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}
            </section>

            {/* Habits summary */}
            <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-full bg-agua-soft text-agua-ink inline-flex items-center justify-center">
                    <Icon name="check_circle" size={20} />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground tracking-tight">
                      {isEn ? 'Habits' : 'Hábitos'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {isEn ? 'Rests and pauses excluded' : 'Descansos y pausas excluidos'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/skincare"
                  className="min-h-10 px-3 rounded-full bg-muted text-xs font-semibold text-foreground inline-flex items-center gap-1 hover:bg-accent transition-colors shrink-0"
                >
                  {isEn ? 'Manage' : 'Gestionar'}
                  <Icon name="chevron_right" size={16} />
                </Link>
              </div>

              {habits && (
                hideNumbers ? (
                  <p
                    className="text-2xl font-semibold tracking-tight text-foreground"
                    aria-label={isEn ? `${habits.items.length} habits tracked in this period` : 'Resumen cualitativo de hábitos'}
                  >
                    {habits.emptyReason === 'no_planned'
                      ? isEn ? 'No planned activities' : 'Sin actividades previstas'
                      : habits.totalUnlogged > 0
                        ? isEn ? 'Some days without logs' : 'Algunos días sin registro'
                        : isEn ? 'Steady tracking' : 'Seguimiento constante'}
                  </p>
                ) : habits.emptyReason === 'no_planned' ? (
                  <p className="text-sm font-medium text-muted-foreground">
                    {isEn ? 'No planned activities' : 'Sin actividades previstas'}
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <MetricBox
                      label={isEn ? 'Completed' : 'Cumplidos'}
                      value={`${habits.totalDone}/${habits.totalScheduled}`}
                    />
                    <MetricBox
                      label={isEn ? 'Skipped' : 'Omitidos'}
                      value={String(habits.totalSkipped)}
                    />
                    <MetricBox
                      label={isEn ? 'No log' : 'Sin registro'}
                      value={String(habits.totalUnlogged)}
                    />
                  </div>
                )
              )}
            </section>
          </div>

          {/* Per-habit calendar with accessible symbols & legend */}
          {habits && habits.items.length > 0 && (
            <section className="bg-card rounded-3xl p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <h2 className="text-lg font-semibold text-foreground tracking-tight">
                  {isEn ? 'Habit calendar' : 'Calendario por hábito'}
                </h2>
                <ul
                  aria-label={isEn ? 'Calendar legend' : 'Leyenda del calendario'}
                  className="flex flex-wrap gap-2 text-xs text-muted-foreground"
                >
                  {LEGEND_KEYS.map((key) => {
                    const meta = HABIT_STATUS_META[key];
                    return (
                      <li key={key} className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className={`size-5 rounded-md inline-flex items-center justify-center text-[11px] font-semibold ${meta.tone}`}
                        >
                          {meta.symbol}
                        </span>
                        <span>{isEn ? meta.en : meta.es}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="flex flex-col gap-3">
                {habits.items.map((item) => (
                  <HabitCalendarRow
                    key={item.habit.id}
                    item={item}
                    period={period}
                    isEn={isEn}
                    hideNumbers={hideNumbers}
                    expanded={expandedHabitId === item.habit.id}
                    onToggle={() =>
                      setExpandedHabitId((prev) => (prev === item.habit.id ? null : item.habit.id))
                    }
                  />
                ))}
              </div>
            </section>
          )}

          <PersonalInsightsSection
            userId={userId}
            language={language}
            range={range}
            periodLabel={rangeText}
            movement={movement}
            skincare={skincare}
            mealIntakes={mealIntakes}
            dailyLogs={dailyLogs}
            workoutDates={workoutDates}
            cycleContext={{
              periodStarts,
              cycleLength,
              allowPhaseInsights: !predictionsDisabled && periodStarts.length > 0,
            }}
            carePrefs={care.prefs}
            hideNumbers={hideNumbers}
            hidePredictions={predictionsDisabled}
            difficultDay={difficultDay}
          />
        </>
      )}
    </div>
  );
};

const MetricBox: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div className="rounded-2xl bg-muted p-3 flex flex-col gap-0.5">
    <span className="text-xs text-muted-foreground leading-tight">{label}</span>
    <span className="text-xl font-semibold tracking-tight text-foreground">{value}</span>
    {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
  </div>
);

const HabitCalendarRow: React.FC<{
  item: HabitProgressItem;
  period: CareProgressPeriod;
  isEn: boolean;
  hideNumbers: boolean;
  expanded: boolean;
  onToggle: () => void;
}> = ({ item, period, isEn, hideNumbers, expanded, onToggle }) => {
  const isLongRange = period === '3m' || period === 'year';
  const showCells = !isLongRange || expanded;

  const summaryText = hideNumbers
    ? item.qualitative
    : item.emptyReason === 'no_planned'
      ? isEn ? 'No planned activities' : 'Sin actividades previstas'
      : item.mode === 'scale'
        ? item.scaleAvg != null
          ? `${isEn ? 'Avg' : 'Prom.'} ${item.scaleAvg} · ${item.qualitative}`
          : isEn ? 'No data' : 'Sin datos'
        : item.mode === 'weekly'
          ? isEn
            ? `${item.weeklyMet}/${item.weeklyPlanned} weeks met`
            : `${item.weeklyMet}/${item.weeklyPlanned} sem. cumplidas`
          : `${item.done}/${item.scheduled}${item.skipped > 0 ? ` · ${item.skipped} ${isEn ? 'skipped' : 'omit.'}` : ''}${item.unlogged > 0 ? ` · ${item.unlogged} ${isEn ? 'no log' : 'sin reg.'}` : ''}`;

  return (
    <div className="rounded-2xl bg-muted p-3.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Icon name={item.habit.icon || 'star'} size={18} className="text-foreground shrink-0" />
          <span className="text-sm font-semibold text-foreground truncate">{item.habit.name}</span>
          {item.mode === 'weekly' && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-card text-muted-foreground shrink-0">
              {isEn ? 'Weekly goal' : 'Meta semanal'}
            </span>
          )}
          {item.mode === 'scale' && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-card text-muted-foreground shrink-0">
              {isEn ? 'Scale' : 'Escala'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground" aria-label={summaryText}>
            {summaryText}
          </span>
          {isLongRange && (
            <button
              type="button"
              onClick={onToggle}
              className="min-h-8 px-3 rounded-full bg-card text-xs font-semibold text-foreground hover:bg-accent transition-colors"
            >
              {expanded
                ? isEn ? 'Hide detail' : 'Ocultar detalle'
                : isEn ? 'View detail' : 'Ver detalle'}
            </button>
          )}
        </div>
      </div>

      {showCells && (
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label={isEn ? `Daily log for ${item.habit.name}` : `Registro diario de ${item.habit.name}`}
        >
          {item.calendar.map((cell) => {
            const meta = HABIT_STATUS_META[cell.status];
            return (
              <span
                key={cell.date}
                title={cell.ariaLabel}
                aria-label={cell.ariaLabel}
                role="img"
                className={`size-7 rounded-lg inline-flex items-center justify-center text-xs font-semibold ${meta.tone}`}
              >
                {meta.symbol}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
