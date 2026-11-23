'use client';

import React from 'react';
import { STRENGTH_DAYS_GOAL, WEEKLY_MINUTES_GOAL, type WeeklyActivity } from '@/lib/exercise/weeklyActivity';
import { useLanguage } from '@/i18n/LanguageContext';

interface Props {
  week: WeeklyActivity;
  loading: boolean;
  onLog?: () => void;
  /** Two thin bars with no card chrome, for tight spaces. */
  compact?: boolean;
  /** Cite the PMOS guideline in the copy (default) instead of the general WHO one. */
  pmos?: boolean;
}

const Bar: React.FC<{ label: string; value: string; pct: number; done: boolean }> = ({ label, value, pct, done }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <span className={`text-sm font-bold ${done ? 'text-leaf' : 'text-foreground'}`}>{value}</span>
    </div>
    <div className="h-2 w-full bg-foreground/15 rounded-full overflow-hidden" role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all ${done ? 'bg-leaf' : 'bg-primary'}`} style={{ width: `${pct}%` }} />
    </div>
  </div>
);

function tip(week: WeeklyActivity, es: boolean): string {
  if (es) {
    if (week.strengthDaysConsecutive) return 'El descanso es parte del entrenamiento: deja al menos un día entre sesiones de fuerza para que el tejido muscular repare y regenere.';
    if (!week.strengthGoalMet) {
      return `Llevas ${week.strengthDays} de ${STRENGTH_DAYS_GOAL} días de fuerza esta semana. A tu propio ritmo: peso corporal, bandas o mancuernas suman por igual.`;
    }
    if (!week.minutesGoalMet) {
      return `Llevas ${week.minutes} de ${WEEKLY_MINUTES_GOAL} min activos. Caminar al aire libre, yoga o movilidad suave también cuidan tu salud hormonal.`;
    }
    return '¡Ritmo semanal alcanzado! Escucha a tu cuerpo: mantén o descansa según tu fase.';
  } else {
    if (week.strengthDaysConsecutive) return 'Rest is part of training: leave at least one day between strength sessions so muscles recover and adapt.';
    if (!week.strengthGoalMet) {
      return `You have completed ${week.strengthDays} of ${STRENGTH_DAYS_GOAL} strength days this week. At your pace: bodyweight, bands, or weights all nurture your strength.`;
    }
    if (!week.minutesGoalMet) {
      return `You have ${week.minutes} of ${WEEKLY_MINUTES_GOAL} active minutes so far. Brisk walks, gentle mobility, or dancing all count toward hormonal balance.`;
    }
    return 'Weekly rhythm accomplished! Honor your energy: continue or rest according to your phase.';
  }
}

/**
 * Progress toward the weekly activity target, built from the workout log. The target is the same
 * for everyone (WHO 2020); `pmos` only changes the wording to cite the PMOS guideline.
 */
const WeeklyGoalCard: React.FC<Props> = (props) => {
  const { language } = useLanguage();
  return <WeeklyGoalCardInner {...props} es={language === 'es'} />;
};

const WeeklyGoalCardInner: React.FC<Props & { es: boolean }> = ({ week, loading, onLog, compact, pmos = true, es }) => compact ? (
  loading ? (
    <div className="h-14 rounded-xl bg-secondary/50 animate-pulse" />
  ) : (
    <div className="flex flex-col gap-1.5">
      <Bar
        label={es ? 'Minutos esta semana' : 'Minutes this week'}
        value={`${week.minutes} / ${WEEKLY_MINUTES_GOAL}`}
        pct={Math.min(100, (week.minutes / WEEKLY_MINUTES_GOAL) * 100)}
        done={week.minutesGoalMet}
      />
      <Bar
        label={es ? 'Días de fuerza' : 'Strength days'}
        value={`${week.strengthDays} / ${STRENGTH_DAYS_GOAL}`}
        pct={Math.min(100, (week.strengthDays / STRENGTH_DAYS_GOAL) * 100)}
        done={week.strengthGoalMet}
      />
    </div>
  )
) : (
  <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-sm flex flex-col gap-3.5">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-lg">trending_up</span>
        </span>
        <div>
          <h2 className="text-base font-bold text-foreground">
            {pmos ? (es ? 'Meta semanal para PMOS' : 'Weekly PMOS activity goal') : (es ? 'Meta semanal de actividad' : 'Weekly activity goal')}
          </h2>
          <p className="text-[11px] text-muted-foreground">
            {es ? '150 min activos + 2 días de fuerza' : '150 active min + 2 strength days'}
          </p>
        </div>
      </div>
      {onLog && (
        <button type="button" onClick={onLog} className="text-xs font-bold text-primary hover:underline flex items-center gap-1 cursor-pointer shrink-0">
          <span className="material-symbols-outlined text-sm">add</span>
          <span>{es ? 'Registrar' : 'Log'}</span>
        </button>
      )}
    </div>

    {loading ? (
      <div className="h-24 rounded-xl bg-secondary/50 animate-pulse" />
    ) : (
      <>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Tile 1: Minutos activos */}
          <div className="rounded-xl border border-border/80 bg-background/50 p-3.5 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <span aria-hidden className="material-symbols-outlined text-sm text-primary">timer</span>
                {es ? 'Minutos activos' : 'Active minutes'}
              </span>
              <span className="text-sm font-bold text-foreground tabular-nums">
                {week.minutes} <span className="text-xs font-normal text-muted-foreground">/ {WEEKLY_MINUTES_GOAL} min</span>
              </span>
            </div>
            <div className="h-2 w-full bg-secondary/80 rounded-full overflow-hidden" role="progressbar" aria-valuenow={Math.round((week.minutes / WEEKLY_MINUTES_GOAL) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={`h-full rounded-full transition-all ${week.minutesGoalMet ? 'bg-leaf' : 'bg-primary'}`}
                style={{ width: `${Math.min(100, (week.minutes / WEEKLY_MINUTES_GOAL) * 100)}%` }}
              />
            </div>
          </div>

          {/* Tile 2: Días de fuerza */}
          <div className="rounded-xl border border-border/80 bg-background/50 p-3.5 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <span aria-hidden className="material-symbols-outlined text-sm text-leaf">fitness_center</span>
                {es ? 'Días de fuerza' : 'Strength days'}
              </span>
              <span className="text-sm font-bold text-foreground tabular-nums">
                {week.strengthDays} <span className="text-xs font-normal text-muted-foreground">/ {STRENGTH_DAYS_GOAL} días</span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 h-2">
              <div className={`h-full rounded-full transition-colors ${week.strengthDays >= 1 ? 'bg-leaf' : 'bg-secondary/80'}`} />
              <div className={`h-full rounded-full transition-colors ${week.strengthDays >= 2 ? 'bg-leaf' : 'bg-secondary/80'}`} />
            </div>
          </div>
        </div>

        {/* Friendly guidance insight */}
        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-secondary/40 border border-border/60 text-xs text-foreground">
          <span aria-hidden className="material-symbols-outlined text-base text-leaf shrink-0">spa</span>
          <p className="leading-snug">{tip(week, es)}</p>
        </div>
      </>
    )}

    {/* Clinical footnote */}
    <div className="pt-2 border-t border-border/50 flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
      <span aria-hidden className="material-symbols-outlined text-sm text-primary shrink-0 mt-0.5">verified</span>
      <p>
        {es ? (
          <>
            {pmos ? 'Guía internacional SOP/PMOS (2023)' : 'Pauta OMS (2020)'}: 150 min/sem de actividad moderada o 75 min intensos, más fuerza 2 días no consecutivos. Ningún tipo de ejercicio es superior: la constancia es lo que funciona.
          </>
        ) : (
          <>
            {pmos ? '2023 International PCOS/PMOS guideline' : 'WHO 2020 target'}: 150 min/week moderate or 75 min vigorous, plus strength on 2 non-consecutive days. Consistency is what works.
          </>
        )}
      </p>
    </div>
  </div>
);

export default WeeklyGoalCard;
