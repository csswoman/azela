'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { usePeriodForecast } from '@/hooks/usePeriodForecast';
import { periodGap } from '@/lib/pmos/cycleStatus';
import { screeningInputFromOverview, screeningPlan } from '@/lib/pmos/screening';
import { LinkArrow, type Lang } from './ui';

export interface TodaySymptoms {
  /** null when nothing was rated today. */
  label: string | null;
  tone: 'ok' | 'mid' | 'high';
  points?: string;
}

const Stat: React.FC<{ label: React.ReactNode; children: React.ReactNode }> = ({ label, children }) => (
  <div className="bg-card rounded-card px-6 py-5 flex flex-col gap-1 min-w-0">
    <p className="text-sm text-muted-foreground flex items-center gap-1">{label}</p>
    {children}
  </div>
);

/** The four numbers at the top of the summary: gap, forecast, pending check-ups and today. */
export const SummaryStats: React.FC<{
  lang: Lang;
  data: PMOSOverviewData;
  paused: boolean;
  today: TodaySymptoms;
  onOpenVisit: () => void;
}> = ({ lang, data, paused, today, onOpenVisit }) => {
  const es = lang === 'es';
  const { forecast, loading } = usePeriodForecast();
  const gap = periodGap(data.periodStarts, data.today, data.pregnancies, { gapsExpected: data.gapsExpected });
  const plan = useMemo(() => screeningPlan(screeningInputFromOverview(data), data.today), [data]);
  const dueCount = plan.filter((p) => p.status === 'due').length;
  const neverCount = plan.filter((p) => p.status === 'never').length;
  const soonCount = plan.filter((p) => p.status === 'soon').length;
  const pending = dueCount + neverCount;
  const fmt = (d: Date) => d.toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');

  const longest = forecast?.cycleLengths.length ? Math.max(...forecast.cycleLengths) : null;
  const gapNote = !gap ? null
    : gap.expected ? { cls: 'text-muted-foreground', text: es ? 'Sin retraso: es esperable con tu situación' : 'Not late: expected in your situation' }
    : gap.level === 'alert' ? { cls: 'text-destructive', text: es ? 'Más de 90 días: pide una consulta' : 'Over 90 days: book a visit' }
    : gap.level === 'very_long' ? { cls: 'text-durazno-ink', text: es ? 'Más de 60 días sin regla' : 'Over 60 days without a period' }
    : longest != null && gap.days <= longest ? { cls: 'text-verde-ink', text: es ? 'Dentro de tu rango habitual' : 'Within your usual range' }
    : gap.level === 'long' ? { cls: 'text-durazno-ink', text: es ? 'Ciclo de más de 35 días' : 'Cycle longer than 35 days' }
    : { cls: 'text-verde-ink', text: es ? 'Dentro de lo esperado' : 'Within a typical cycle' };

  const forecastNote = !forecast ? null
    : forecast.overdueDays > 0 ? { cls: 'text-durazno-ink', text: es ? `${forecast.overdueDays} días después del rango` : `${forecast.overdueDays} days past the range` }
    : forecast.irregular ? { cls: 'text-muted-foreground', text: es ? 'Rango amplio: tus ciclos varían' : 'Wide range: your cycles vary' }
    : { cls: 'text-muted-foreground', text: forecast.confidence === 'low' ? (es ? 'Confianza baja: pocas reglas registradas' : 'Low confidence: few periods logged') : (es ? 'Basado en tus ciclos recientes' : 'Based on your recent cycles') };

  const forecastHelp = es
    ? 'Con SOMP los ciclos de 28 días casi nunca aplican, así que estimamos un rango con tus propios ciclos. Con al menos 3 reglas registradas el rango se basa en ti.'
    : 'With PMOS the 28-day assumption rarely holds, so we estimate a range from your own cycles. With at least 3 logged periods the range is based on you.';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Stat label={es ? 'Desde tu última regla' : 'Since your last period'}>
        {paused ? (
          <p className="text-2xl font-semibold text-foreground">{es ? 'En pausa' : 'Paused'}</p>
        ) : gap ? (
          <>
            <p className="text-foreground"><span className="text-5xl font-semibold tracking-tight tabular-nums">{gap.days}</span> <span className="text-base text-muted-foreground">{es ? 'días' : 'days'}</span></p>
            {gapNote && <p className={`text-sm font-semibold ${gapNote.cls}`}>{gapNote.text}</p>}
          </>
        ) : (
          <Link href="/log" className="text-sm font-semibold text-vino hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><LinkArrow>{es ? 'Registra tu última regla' : 'Log your last period'}</LinkArrow></Link>
        )}
      </Stat>

      <Stat label={<>{es ? 'Próxima regla, estimada' : 'Next period, estimated'}<InfoTooltip label={es ? 'Cómo se estima' : 'How it is estimated'}>{forecastHelp}</InfoTooltip></>}>
        {paused ? (
          <p className="text-2xl font-semibold text-foreground">{es ? 'En pausa por embarazo' : 'Paused during pregnancy'}</p>
        ) : loading ? (
          <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p>
        ) : forecast ? (
          <>
            <p className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-vino">{fmt(forecast.earliest)} – {fmt(forecast.latest)}</p>
            {forecastNote && <p className={`text-sm ${forecastNote.cls}`}>{forecastNote.text}</p>}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{es ? 'Registra el inicio de tu regla para estimarla.' : 'Log your period start to estimate it.'}</p>
        )}
      </Stat>

      <Stat label={es ? 'Controles pendientes' : 'Pending check-ups'}>
        <p className="text-foreground"><span className="text-5xl font-semibold tracking-tight tabular-nums">{pending}</span> <span className="text-base text-muted-foreground">{es ? `de ${plan.length}` : `of ${plan.length}`}</span></p>
        {(dueCount > 0 || soonCount > 0) && (
          <p className="text-xs text-muted-foreground">
            {[
              dueCount > 0 && (es ? `${dueCount} ${dueCount === 1 ? 'vencido' : 'vencidos'}` : `${dueCount} overdue`),
              soonCount > 0 && (es ? `${soonCount} ${soonCount === 1 ? 'próximo' : 'próximos'}` : `${soonCount} upcoming`),
            ].filter(Boolean).join(' · ')}
          </p>
        )}
        <button type="button" onClick={onOpenVisit} className="self-start text-sm font-semibold text-vino hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <LinkArrow>{pending ? (es ? 'Ver qué llevar' : 'See what to bring') : (es ? 'Ver tu consulta' : 'See your visit')}</LinkArrow>
        </button>
      </Stat>

      <Stat label={es ? 'Síntomas de hoy' : "Today's symptoms"}>
        {today.label ? (
          <>
            <p className={`text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] ${today.tone === 'high' ? 'text-vino' : today.tone === 'mid' ? 'text-durazno-ink' : 'text-verde-ink'}`}>{today.label}</p>
            {today.points && <p className="text-sm text-muted-foreground tabular-nums">{today.points}</p>}
          </>
        ) : (
          <>
            <p className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-foreground">{es ? 'Sin registrar' : 'Not logged'}</p>
            <Link href="/log?tab=symptoms" className="self-start text-sm font-semibold text-vino hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><LinkArrow>{es ? 'Registrar síntomas de hoy' : "Log today's symptoms"}</LinkArrow></Link>
          </>
        )}
      </Stat>
    </div>
  );
};

export default SummaryStats;
