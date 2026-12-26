'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { card, softBtn } from '@/components/ui/classes';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { buildEvolution90, type EvolutionWindowSummary } from '@/lib/pmos/evolution90';
import { markerInfo, markerLabel, type LabMarker } from '@/lib/pmos/metrics';
import { CardHead, fmtShort, type Lang } from './ui';
import { TONES, type Tone } from './visuals';

/** Longest cycle length drawn on the vertical scale; longer ones stay at the top. */
const SPREAD_SCALE = [15, 75] as const;

/** Cycle lengths as a vertical span: the pale one is the previous window, the solid one is now. */
const SpreadScale: React.FC<{ current: EvolutionWindowSummary['cycleSpread']; previous: EvolutionWindowSummary['cycleSpread'] }> = ({ current, previous }) => {
  const [min, max] = SPREAD_SCALE;
  const y = (days: number) => 77 - ((Math.min(max, Math.max(min, days)) - min) / (max - min)) * 70;
  const span = (s: typeof current) => (s.minDays != null && s.maxDays != null ? `M42 ${y(s.minDays)}V${y(s.maxDays) - 0.01}` : null);
  const now = span(current), before = span(previous);
  return (
    <svg viewBox="0 0 84 84" aria-hidden="true" fill="none" strokeLinecap="round" className="size-[84px]">
      <path d="M42 7v70" className="stroke-border-separator" strokeWidth="7" />
      {before && <path d={before} className="stroke-verde" strokeWidth="16" opacity=".5" />}
      {now && <><path d={now} className="stroke-card" strokeWidth="18" /><path d={now} className="stroke-rosa" strokeWidth="13" /></>}
    </svg>
  );
};

export const Evolution90Card: React.FC<{ lang: Lang; data: PMOSOverviewData; className?: string }> = ({ lang, data, className = '' }) => {
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const { current, previous, treatmentChanges, markersSummary, coverageWarning } = useMemo(() => buildEvolution90(data), [data]);

  const warning = {
    none: null,
    sparse_current: es
      ? `En los últimos 90 días tienes ${current.loggedDays} ${current.loggedDays === 1 ? 'día registrado' : 'días registrados'}. Con pocos registros, los cambios son solo orientativos.`
      : `You have ${current.loggedDays} logged ${current.loggedDays === 1 ? 'day' : 'days'} in the last 90 days. With sparse entries, changes are only directional.`,
    sparse_previous: es
      ? `En los 90 días anteriores solo hay ${previous.loggedDays} ${previous.loggedDays === 1 ? 'día registrado' : 'días registrados'}, por lo que la comparación es limitada.`
      : `The previous 90 days only have ${previous.loggedDays} logged ${previous.loggedDays === 1 ? 'day' : 'days'}, so comparison is limited.`,
    coverage_gap: es
      ? `Los registros cambiaron mucho (${current.loggedDays} días recientes frente a ${previous.loggedDays} previos). Tenlo en cuenta antes de comparar.`
      : `Coverage changed noticeably (${current.loggedDays} recent days vs. ${previous.loggedDays} previous). Keep that in mind before comparing.`,
  }[coverageWarning];

  const noData = es ? 'sin datos' : 'no data';
  const days = (n: number) => `${n} ${es ? (n === 1 ? 'día' : 'días') : (n === 1 ? 'day' : 'days')}`;
  const of = (a: number, b: number) => `${a} ${es ? 'de' : 'of'} ${b}`;
  const spread = (s: typeof current.cycleSpread) => (!s.count || s.minDays == null || s.maxDays == null ? null
    : s.minDays === s.maxDays ? days(s.minDays) : `${s.minDays} ${es ? 'a' : 'to'} ${days(s.maxDays)}`);

  const ring = (value: number, goal: number, tone: Tone, icon: string, center: React.ReactNode) => (
    <ProgressRing value={value} goal={goal} stroke={TONES[tone].stroke} width={8} className="size-[84px]">
      {center != null ? <b className="text-[22px] font-semibold tracking-tight tabular-nums text-foreground">{center}</b> : <Icon name={icon} size={24} className={TONES[tone].ink} />}
    </ProgressRing>
  );
  const items: { id: string; label: string; figure: React.ReactNode; now: string; before: string | null }[] = [
    { id: 'energy', label: es ? 'Energía media' : 'Average energy', figure: ring(current.energy.average ?? 0, 10, 'durazno', 'bolt', current.energy.average),
      now: current.energy.average != null ? `${days(current.energy.daysObserved)}, ${es ? 'de 10' : 'of 10'}` : (es ? 'Sin registrar' : 'Not logged'),
      before: previous.energy.average != null ? `${previous.energy.average} (${days(previous.energy.daysObserved)})` : null },
    { id: 'sleep', label: es ? 'Sueño medio' : 'Average sleep', figure: ring(current.sleep.average ?? 0, 12, 'lila', 'bedtime', current.sleep.average != null ? <>{current.sleep.average}<span className="text-[13px]"> h</span></> : null),
      now: current.sleep.average != null ? days(current.sleep.daysObserved) : (es ? 'Sin registrar' : 'Not logged'),
      before: previous.sleep.average != null ? `${previous.sleep.average} h (${days(previous.sleep.daysObserved)})` : null },
    { id: 'spread', label: es ? 'Variabilidad del ciclo' : 'Cycle range', figure: <SpreadScale current={current.cycleSpread} previous={previous.cycleSpread} />,
      now: spread(current.cycleSpread) ?? (es ? 'Sin ciclos completos' : 'No finished cycles'), before: spread(previous.cycleSpread) },
    { id: 'symptoms', label: es ? 'Días con síntomas' : 'Days with symptoms', figure: ring(current.symptomDaysPresent, current.symptomDaysObserved, 'rosa', 'vital_signs', current.symptomDaysObserved ? current.symptomDaysPresent : null),
      now: current.symptomDaysObserved ? (es ? `de ${current.symptomDaysObserved} evaluados` : `of ${current.symptomDaysObserved} rated`) : (es ? 'Sin evaluar' : 'Not rated'),
      before: previous.symptomDaysObserved ? of(previous.symptomDaysPresent, previous.symptomDaysObserved) : null },
    { id: 'meds', label: es ? 'Tomas registradas' : 'Logged intakes', figure: ring(current.medsTaken, current.medsTotal, 'verde', 'medication', current.medsTotal ? current.medsTaken : null),
      now: current.medsTotal ? `${es ? 'de' : 'of'} ${current.medsTotal}` : (es ? 'Sin registrar' : 'Not logged'),
      before: previous.medsTotal ? of(previous.medsTaken, previous.medsTotal) : null },
  ];

  return (
    <section aria-labelledby="pmos-90" className={`${card} flex flex-col gap-5 ${className}`}>
      <CardHead id="pmos-90" title={es ? 'Tus últimos 90 días' : 'Your last 90 days'}
        note={es ? `${fmtShort(current.start, lang, false)} a ${fmtShort(current.end, lang, false)}, comparado con los 90 días previos` : `${fmtShort(current.start, lang, false)} to ${fmtShort(current.end, lang, false)}, compared with the previous 90 days`}
        action={<Link href="/visit" className={`${softBtn} !px-4 max-sm:hidden`}>{es ? 'Preparar consulta' : 'Prepare visit'}</Link>} />
      <ul className="grid grid-cols-6 md:grid-cols-5 gap-x-2 gap-y-5">
        {items.map((m) => (
          <li key={m.id} className="col-span-2 [&:nth-child(n+4)]:col-span-3 md:col-span-1 md:[&:nth-child(n+4)]:col-span-1 flex flex-col items-center gap-2 text-center text-sm font-semibold leading-tight text-foreground">
            {m.figure}
            <span>{m.label}
              <span className={`mt-1 block text-[13px] ${m.id === 'spread' && current.cycleSpread.count ? 'font-semibold text-vino' : 'font-normal text-muted-foreground'}`}>{m.now}</span>
              <span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{es ? 'Antes' : 'Before'}: {m.before ?? noData}</span>
            </span>
          </li>
        ))}
      </ul>
      {(markersSummary.length > 0 || treatmentChanges.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {markersSummary.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground">{es ? 'Análisis del periodo' : 'Labs in this period'}</h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {markersSummary.map((m) => {
                  const info = markerInfo(m.marker as LabMarker);
                  return (
                    <li key={m.marker} className="rounded-full bg-secondary px-3 py-1.5 text-[13px] text-foreground" title={es ? `${m.currentCount} ahora, ${m.previousCount} antes` : `${m.currentCount} now, ${m.previousCount} before`}>
                      <span className="font-semibold">{info ? markerLabel(info, lang) : m.marker}</span>{!hideNumbers && m.latestValue != null && ` ${m.latestValue}`}
                      <span className="text-muted-foreground"> ({m.currentCount} {es ? 'ahora' : 'now'}, {m.previousCount} {es ? 'antes' : 'before'})</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {treatmentChanges.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground">{es ? 'Cambios de tratamiento que coinciden' : 'Coinciding treatment changes'}</h3>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm text-foreground">
                {treatmentChanges.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <Icon name={c.kind === 'dose' ? 'tune' : 'medication'} size={18} className="shrink-0 text-lila-ink" />
                    <span>{c.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio' : 'Started')}: <b className="font-semibold">{c.label.replace(' · ', ' ')}</b>, <span className="text-muted-foreground">{fmtShort(c.date, lang, false)}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <Link href="/visit" className={`${softBtn} sm:hidden`}>{es ? 'Preparar consulta' : 'Prepare visit'}</Link>
      <p className="mt-auto text-sm text-muted-foreground text-pretty">
        {warning && <span className="text-foreground">{warning} </span>}
        {es ? 'Cada dato va por separado para revisarlo con tu médica; no hay una puntuación global.' : 'Each measure is shown separately so you can review it with your clinician; there is no overall score.'}
      </p>
    </section>
  );
};

export default Evolution90Card;
