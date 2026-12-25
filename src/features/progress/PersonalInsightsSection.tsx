'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { toneVars, type Tone } from '@/features/skincare/ui';
import { num } from './care/text';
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
  type InsightVisual,
  type PersonalInsightKind,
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
  className?: string;
}

const TONES: Record<PersonalInsightKind, Tone> = {
  top_meal: 'rosa',
  skincare_consistency: 'verde',
  movement_minutes: 'lila',
  energy_activity_overlap: 'durazno',
  cycle_phase_energy: 'rosa',
};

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
  className = '',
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

  return (
    <section className={`rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {isEn ? 'Personal observations' : 'Observaciones personales'}
          </h2>
          <p className="text-sm text-muted-foreground text-pretty">
            {isEn
              ? 'Descriptive summaries of your own logs. Not diagnoses or medical advice.'
              : 'Resúmenes descriptivos de tus propios registros. No son diagnósticos ni recomendaciones médicas.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4">
          {prefs.dismissedIds.length > 0 && prefs.enabled && (
            <button type="button" onClick={() => persistPrefs(restoreDismissedInsights(prefs))} className="min-h-11 text-sm font-semibold text-vino underline underline-offset-4 cursor-pointer">
              {isEn ? 'Restore dismissed' : 'Mostrar descartadas'}
            </button>
          )}
          <button type="button" role="switch" aria-checked={prefs.enabled} onClick={() => persistPrefs({ ...prefs, enabled: !prefs.enabled })} className="group inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-foreground cursor-pointer">
            {isEn ? 'Observations' : 'Observaciones'}
            <span aria-hidden="true" className="relative h-7 w-12 rounded-full bg-muted-foreground transition-colors group-aria-checked:bg-primary after:content-[''] after:absolute after:left-[3px] after:top-[3px] after:size-[22px] after:rounded-full after:bg-card after:transition-transform group-aria-checked:after:translate-x-5 motion-reduce:transition-none" />
          </button>
        </div>
      </div>

      {!prefs.enabled ? (
        <p className="text-sm text-muted-foreground">
          {isEn ? 'Observations are turned off. Your charts stay visible above.' : 'Las observaciones están desactivadas. Tus gráficas siguen visibles arriba.'}
        </p>
      ) : insights.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {isEn
            ? 'Not enough matching logs in this period to show an observation yet.'
            : 'Aún no hay suficientes registros coincidentes en este periodo para mostrar una observación.'}
        </p>
      ) : (
        <ul className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-1 scrollbar-hide sm:-mx-6 sm:scroll-px-6 sm:px-6">
          {insights.map((item) => (
            <li key={item.id} style={toneVars(TONES[item.kind])} className="flex w-[82%] max-w-[19rem] shrink-0 snap-start flex-col gap-3 rounded-3xl bg-[var(--c1)] p-4 sm:w-[19rem]">
              <div className="flex items-start justify-between gap-1">
                <h3 className="pt-0.5 text-base font-semibold leading-snug text-foreground">{item.title}</h3>
                <div className="-mr-2.5 -mt-2.5 flex shrink-0">
                  <button
                    type="button"
                    aria-pressed={item.pinned}
                    onClick={() => persistPrefs(togglePinInsight(prefs, item.id))}
                    aria-label={isEn ? `Pin ${item.title}` : `Fijar ${item.title}`}
                    title={item.pinned ? (isEn ? 'Unpin' : 'Desfijar') : isEn ? 'Pin' : 'Fijar'}
                    className={`grid size-11 place-items-center rounded-full transition-colors hover:bg-card cursor-pointer ${item.pinned ? 'text-[var(--ct)]' : 'text-muted-foreground'}`}
                  >
                    <Icon name="push_pin" size={19} weight={item.pinned ? 'fill' : 'regular'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => persistPrefs(dismissInsight(prefs, item.id))}
                    aria-label={isEn ? `Dismiss ${item.title}` : `Descartar ${item.title}`}
                    title={isEn ? 'Dismiss' : 'Descartar'}
                    className="grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card cursor-pointer"
                  >
                    <Icon name="close" size={19} />
                  </button>
                </div>
              </div>
              <div className="flex h-32 items-center justify-center gap-4 text-center text-[13px] leading-tight text-muted-foreground">
                <InsightDrawing visual={item.visual} isEn={isEn} hideNumbers={hideNumbers} />
              </div>
              <p className="text-sm leading-relaxed text-foreground text-pretty">{item.body}</p>
              <div className="mt-auto text-[13px] text-muted-foreground">
                <p>{item.periodLabel}. {item.coverage}</p>
                <Link href={item.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--ct)] hover:underline underline-offset-4">
                  {item.linkLabel}
                  <Icon name="chevron_right" size={16} />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const solidText = 'text-white dark:text-[#2A1A22]';
const PHASE_TONE: Record<PhaseKey, Tone> = { menstrual: 'rosa', follicular: 'verde', ovulation: 'lila', luteal: 'durazno' };

/** Face that smiles more the higher the energy (1 to 5). */
const Face: React.FC<{ level: number; tone: Tone }> = ({ level, tone }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" className="mx-auto size-16">
    <circle cx="32" cy="32" r="30" fill={`var(--${tone})`} />
    <path d={`M23 27v.1M41 27v.1M20 ${44 - level * 2}q12 ${(level - 2) * 8} 24 0`} fill="none" stroke="#2A1A22" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const InsightDrawing: React.FC<{ visual: InsightVisual; isEn: boolean; hideNumbers: boolean }> = ({ visual, isEn, hideNumbers }) => {
  if (visual.type === 'meal') {
    return visual.image
      ? <img src={visual.image} alt="" className="size-32 rounded-full object-cover" />
      : <span className="grid size-28 place-items-center rounded-full bg-card text-[var(--ct)]"><Icon name="restaurant" size={52} weight="light" /></span>;
  }
  if (visual.type === 'routines') {
    return visual.items.map((r) => {
      const am = r.time === 'morning';
      return (
        <div key={r.time}>
          <span className="relative mx-auto mb-1.5 grid size-20 place-items-center text-foreground">
            <svg viewBox="0 0 80 80" aria-hidden="true" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="8" strokeLinecap="round">
              <circle cx="40" cy="40" r="34" stroke="var(--card)" />
              {r.share > 0 && <circle cx="40" cy="40" r="34" pathLength={100} stroke={am ? 'var(--durazno)' : 'var(--lila)'} strokeDasharray={`${r.share * 100} 200`} />}
            </svg>
            <Icon name={am ? 'wb_sunny' : 'bedtime'} size={26} />
          </span>
          {am ? (isEn ? 'Morning' : 'Mañana') : isEn ? 'Night' : 'Noche'}
        </div>
      );
    });
  }
  if (visual.type === 'minutes') {
    const top = Math.max(visual.now, visual.before, 1);
    const size = (v: number) => ({ width: Math.max(54, 120 * Math.sqrt(v / top)), height: Math.max(54, 120 * Math.sqrt(v / top)) });
    return (
      <>
        <div style={size(visual.before)} className="grid place-content-center rounded-full bg-card text-foreground">{!hideNumbers && <b className="text-lg font-semibold tabular-nums">{num(visual.before, isEn)}</b>}{isEn ? 'before' : 'antes'}</div>
        <div style={size(visual.now)} className={`grid place-content-center rounded-full bg-[var(--c)] ${solidText}`}>{!hideNumbers && <b className="text-lg font-semibold tabular-nums">{num(visual.now, isEn)}</b>}{isEn ? 'now' : 'ahora'}</div>
      </>
    );
  }
  const value = (n: number) => !hideNumbers && <b className="mt-1.5 block text-lg font-semibold text-foreground tabular-nums">{num(n, isEn)}</b>;
  if (visual.type === 'energy') {
    return (
      <>
        <div><Face level={visual.active} tone="durazno" />{value(visual.active)}{isEn ? 'active days' : 'al moverte'}</div>
        <div><Face level={visual.other} tone="lila" />{value(visual.other)}{isEn ? 'other days' : 'otros días'}</div>
      </>
    );
  }
  return visual.items.map((p) => (
    <div key={p.phase} className="flex-1">
      <span className="mx-auto block rounded-full" style={{ background: `var(--${PHASE_TONE[p.phase]})`, width: 20 + p.avg * 8, height: 20 + p.avg * 8 }} />
      {value(p.avg)}
      {p.label.replace(/^fase | phase$/, '')}
    </div>
  ));
};
