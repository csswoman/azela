'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { buildEvolution90 } from '@/lib/pmos/evolution90';
import { markerInfo, markerLabel } from '@/lib/pmos/metrics';
import { Panel, fmtShort, LinkArrow, type Lang, type PanelDisclosure } from './ui';

interface Evolution90CardProps {
  lang: Lang;
  data: PMOSOverviewData;
  disclosure?: PanelDisclosure;
}

export const Evolution90Card: React.FC<Evolution90CardProps> = ({ lang, data, disclosure }) => {
  const es = lang === 'es';
  const report = useMemo(() => buildEvolution90(data), [data]);
  const { current, previous, treatmentChanges, markersSummary, coverageWarning } = report;

  const fmtPct = (taken: number, total: number) => (total > 0 ? `${taken} / ${total}` : '—');
  const fmtSpread = (s: typeof current.cycleSpread) => {
    if (!s.count || s.minDays == null || s.maxDays == null) return '—';
    return s.minDays === s.maxDays
      ? `${s.minDays} ${es ? 'd' : 'd'}`
      : `${s.minDays}–${s.maxDays} d`;
  };

  const warningText = {
    none: null,
    sparse_current: es
      ? `En los últimos 90 días tienes ${current.loggedDays} días registrados. Con pocos registros, los cambios son solo orientativos.`
      : `You have ${current.loggedDays} logged days in the last 90 days. With sparse entries, changes are only directional.`,
    sparse_previous: es
      ? `En los 90 días anteriores solo hay ${previous.loggedDays} días registrados, por lo que la comparación es limitada.`
      : `The previous 90 days only have ${previous.loggedDays} logged days, so comparison is limited.`,
    coverage_gap: es
      ? `La cobertura cambió mucho (${current.loggedDays} días recientes vs. ${previous.loggedDays} previos). Tenlo en cuenta antes de interpretar diferencias.`
      : `Coverage changed noticeably (${current.loggedDays} recent days vs. ${previous.loggedDays} previous). Keep that in mind before interpreting differences.`,
  }[coverageWarning];

  const rows: { label: string; cur: string; prev: string }[] = [
    {
      label: es ? 'Días con síntomas evaluados' : 'Days with symptoms evaluated',
      cur: current.symptomDaysObserved > 0
        ? (es ? `${current.symptomDaysPresent} de ${current.symptomDaysObserved}` : `${current.symptomDaysPresent} of ${current.symptomDaysObserved}`)
        : '—',
      prev: previous.symptomDaysObserved > 0
        ? (es ? `${previous.symptomDaysPresent} de ${previous.symptomDaysObserved}` : `${previous.symptomDaysPresent} of ${previous.symptomDaysObserved}`)
        : '—',
    },
    {
      label: es ? 'Energía media' : 'Average energy',
      cur: current.energy.average != null ? `${current.energy.average} (${current.energy.daysObserved} d)` : '—',
      prev: previous.energy.average != null ? `${previous.energy.average} (${previous.energy.daysObserved} d)` : '—',
    },
    {
      label: es ? 'Sueño medio (horas)' : 'Average sleep (hours)',
      cur: current.sleep.average != null ? `${current.sleep.average} h (${current.sleep.daysObserved} d)` : '—',
      prev: previous.sleep.average != null ? `${previous.sleep.average} h (${previous.sleep.daysObserved} d)` : '—',
    },
    {
      label: es ? 'Variabilidad del ciclo' : 'Cycle range',
      cur: fmtSpread(current.cycleSpread),
      prev: fmtSpread(previous.cycleSpread),
    },
    {
      label: es ? 'Tomas registradas' : 'Logged intakes',
      cur: fmtPct(current.medsTaken, current.medsTotal),
      prev: fmtPct(previous.medsTaken, previous.medsTotal),
    },
  ];

  const summaryBadge = es
    ? `${current.loggedDays} d registrados`
    : `${current.loggedDays} d logged`;

  return (
    <Panel
      icon="timeline"
      title={es ? 'Mi evolución con SOMP (90 días)' : 'My PMOS evolution (90 days)'}
      subtitle={es
        ? `${fmtShort(current.start, lang)} – ${fmtShort(current.end, lang)} frente a los 90 días previos. Sin puntuación global de gravedad.`
        : `${fmtShort(current.start, lang)} – ${fmtShort(current.end, lang)} vs. the previous 90 days. No global severity score.`}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summaryBadge } : undefined}
    >
      {warningText && (
        <p className="rounded-2xl bg-durazno-soft px-4 py-3 text-xs text-foreground leading-relaxed">
          {warningText}
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground text-left">
              <th className="py-2 pr-3 font-medium">{es ? 'Aspecto' : 'Metric'}</th>
              <th className="py-2 px-2 font-medium tabular-nums">{es ? 'Últimos 90 d' : 'Last 90 d'}</th>
              <th className="py-2 pl-2 font-medium tabular-nums">{es ? '90 d previos' : 'Prev 90 d'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="py-2.5 pr-3 text-foreground">{r.label}</td>
                <td className="py-2.5 px-2 font-semibold text-foreground tabular-nums">{r.cur}</td>
                <td className="py-2.5 pl-2 text-muted-foreground tabular-nums">{r.prev}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {markersSummary.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {es ? 'Marcadores de laboratorio en el periodo' : 'Lab markers in this period'}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {markersSummary.map((m) => {
              const info = markerInfo(m.marker as Parameters<typeof markerInfo>[0]);
              const label = info ? markerLabel(info, lang) : m.marker;
              return (
                <li key={m.marker} className="rounded-full bg-secondary px-3 py-1.5 text-xs text-foreground">
                  <span className="font-semibold">{label}</span>
                  {m.latestValue != null ? ` · ${m.latestValue}` : ''}
                  <span className="text-muted-foreground">{` (${m.currentCount} / ${m.previousCount})`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {treatmentChanges.length > 0 && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {es ? 'Cambios de tratamiento coincidentes (sin atribuir causalidad)' : 'Coinciding treatment changes (no causal claim)'}
          </h3>
          <ul className="flex flex-col gap-1 text-xs text-foreground">
            {treatmentChanges.map((tc) => (
              <li key={tc.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {tc.kind === 'dose' ? (es ? 'Cambio de dosis: ' : 'Dose change: ') : (es ? 'Inicio: ' : 'Started: ')}
                  <strong>{tc.label}</strong>
                </span>
                <span className="text-muted-foreground tabular-nums">{fmtShort(tc.date, lang)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <p className="text-xs text-muted-foreground">
          {es
            ? 'Cada dato se muestra por separado para que puedas revisarlo con tu médica.'
            : 'Each measure is shown separately so you can review it with your clinician.'}
        </p>
        <Link href="/visit" className="text-xs font-semibold text-vino hover:underline shrink-0">
          <LinkArrow>{es ? 'Preparar consulta' : 'Prepare visit'}</LinkArrow>
        </Link>
      </div>
    </Panel>
  );
};

export default Evolution90Card;
