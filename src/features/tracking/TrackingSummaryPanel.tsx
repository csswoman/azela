'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { card, primaryBtn, shortDate, tag, title as heading, toneVars, type Lang } from '@/features/skincare/ui';
import { supabase } from '@/lib/supabase';
import type { EvolutionDirection, TrackingSummary } from '@/lib/tracking/summary';
import { formatDuration } from '@/lib/tracking/types';
import { SOURCE_ICON, TemplateIcon, onTint, roundOnTint, templateLook } from './look';
import { ProgressMap } from './ProgressMap';
import { TrackingTags, type TrackingEntry } from './TrackingCards';

const COVERAGE = {
  good: { cls: 'text-[var(--ct)]', es: 'Disponible', en: 'Available' },
  partial: { cls: 'text-durazno-ink', es: 'Parcial', en: 'Partial' },
  missing: { cls: 'text-muted-foreground', es: 'Sin datos', en: 'Missing' },
} as const;

const DIRECTION: Record<EvolutionDirection, { icon: string; cls: string; es: string; en: string }> = {
  lower: { icon: 'trending_down', cls: 'bg-verde-soft text-verde-ink', es: 'Bajó', en: 'Lower' },
  higher: { icon: 'trending_up', cls: 'bg-durazno-soft text-durazno-ink', es: 'Subió', en: 'Higher' },
  stable: { icon: 'arrow_forward', cls: 'bg-secondary text-muted-foreground', es: 'Estable', en: 'Stable' },
  insufficient: { icon: 'info', cls: 'bg-secondary text-muted-foreground', es: 'Faltan datos', en: 'Insufficient' },
};

const link = 'inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-vino underline underline-offset-4 decoration-1';

/** Circle filled up to the average intensity (0 to 3) of half a period. */
function Intensity({ value }: { value: number | null }) {
  if (value == null) return <span className="size-[52px] shrink-0 rounded-full border-2 border-dashed border-muted-foreground/40" />;
  const size = 8 + (value / 3) * 40;
  return <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[var(--c1)]"><span className="rounded-full bg-[var(--c)]" style={{ width: size, height: size }} /></span>;
}

interface TrackingSummaryPanelProps {
  entry: TrackingEntry;
  summary: TrackingSummary;
  userId: string;
  lang: Lang;
  hideNumbers: boolean;
  onBack: () => void;
  onMenu: () => void;
  onFinish: () => void;
  onReopen: () => void;
}

/** Progress of a tracking, or its final summary. */
export default function TrackingSummaryPanel({ entry, summary, userId, lang, hideNumbers, onBack, onMenu, onFinish, onReopen }: TrackingSummaryPanelProps) {
  const { item, win, map } = entry;
  const es = lang === 'es';
  const look = templateLook(item.templateId);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titleRef.current?.focus({ preventScroll: true }); }, []);

  const saveQuestion = async (id: string, text: string) => {
    setSavingId(id);
    setSaveError(false);
    try {
      const { error } = await supabase.from('doctor_questions').insert({ user_id: userId, question: text.slice(0, 500) });
      if (error) {
        setSaveError(true);
      } else {
        setSavedIds((prev) => ({ ...prev, [id]: true }));
        window.dispatchEvent(new Event('doctor-questions:changed'));
      }
    } catch {
      setSaveError(true);
    } finally {
      setSavingId(null);
    }
  };

  const evolution = summary.evolution.map((row) => ({ ...row, freq: summary.frequencyAndIntensity.find((f) => f.key === row.key) }));
  const estimated = item.durationUnit === 'cycles' && !win.isComplete;

  return (
    <div style={toneVars(look.tone)} className="flex flex-col gap-4">
      <header className="rounded-card bg-[var(--c1)] p-5 pt-3 sm:p-7 sm:pt-4 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={onBack} className="-ml-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-foreground underline-offset-4 hover:underline cursor-pointer">
            <Icon name="chevron_left" size={18} />{es ? 'Seguimientos' : 'Tracking'}
          </button>
          <button type="button" onClick={onMenu} aria-label={es ? 'Más opciones' : 'More options'} className={roundOnTint}><Icon name="more_horiz" size={22} weight="bold" /></button>
        </div>
        <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          <div className="flex items-center gap-4">
            <TemplateIcon name={look.icon} className="size-[72px]" size={34} />
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1 ref={titleRef} tabIndex={-1} className="text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-foreground outline-none [overflow-wrap:anywhere]">{item.title}</h1>
              <p className="text-sm font-medium text-[var(--ct)]">
                {win.isComplete ? (es ? 'Resumen final' : 'Final summary') : (es ? 'Avance actual' : 'Progress so far')}, {formatDuration(item.durationValue, item.durationUnit, lang)}
                {!hideNumbers && <span className="block">{shortDate(win.startDate, lang)} {es ? 'al' : 'to'} {shortDate(win.endDate, lang)}{estimated ? (es ? ' (estimado)' : ' (estimated)') : ''}</span>}
              </p>
              <TrackingTags item={item} lang={lang} />
            </div>
          </div>
          <div className="flex flex-col justify-center gap-3 md:row-span-2">
            <ProgressMap map={map} lang={lang} hideNumbers={hideNumbers} className="max-h-52" />
            <Legend unit={item.durationUnit} lang={lang} />
          </div>
          <div className="flex flex-wrap gap-2 self-end">
            {!win.isComplete ? (
              <>
                <Link href="/log" className={primaryBtn}><Icon name="edit" size={18} />{es ? 'Registrar hoy' : 'Log today'}</Link>
                <button type="button" onClick={onFinish} className={onTint}><Icon name="flag" size={18} />{es ? 'Finalizar ahora' : 'Finish now'}</button>
              </>
            ) : item.status === 'completed' && (
              <button type="button" onClick={onReopen} className={onTint}><Icon name="undo" size={18} />{es ? 'Reabrir' : 'Reopen'}</button>
            )}
          </div>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className={`${card} flex flex-col gap-5`}>
          <div className="flex flex-col gap-1">
            <h2 className={heading}>{es ? 'Cómo evolucionó' : 'How it evolved'}</h2>
            <p className="text-sm text-muted-foreground text-pretty">{es ? 'Primera mitad del periodo frente a la segunda. Cuanto más lleno el círculo, más intenso.' : 'First half of the period against the second. The fuller the circle, the more intense.'}</p>
          </div>
          {evolution.length === 0 ? (
            <p className="text-sm text-muted-foreground">{es ? 'Este seguimiento no tiene síntomas específicos seleccionados.' : 'No specific symptoms were selected for this tracking.'}</p>
          ) : (
            <ul className="flex flex-col gap-6">
              {evolution.map((row) => {
                const meta = DIRECTION[row.direction];
                const enough = row.direction !== 'insufficient';
                return (
                  <li key={row.key} className="flex items-center gap-4">
                    <span aria-hidden="true" className="flex shrink-0 items-center gap-1 text-muted-foreground">
                      <Intensity value={enough ? row.firstHalfAvg : null} /><Icon name="chevron_right" size={14} /><Intensity value={enough ? row.secondHalfAvg : null} />
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold leading-tight text-foreground">
                        {row.label}<span className={`${tag} ${meta.cls}`}><Icon name={meta.icon} size={14} weight="bold" />{meta[lang]}</span>
                      </h3>
                      <p className="text-sm text-muted-foreground text-pretty">{row.summaryText}</p>
                      {row.freq && row.freq.measuredDays > 0 && <p className="text-sm text-muted-foreground">{row.freq.frequencyLabel}. {row.freq.intensityLabel}.</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <section className={`${card} flex flex-col gap-4`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <h2 className={heading}>{es ? 'Qué datos tienes' : 'What data you have'}</h2>
              {item.dataSources.includes('photos') && <Link href="/progress" className={link}><Icon name="lock" size={16} />{es ? 'Ver fotos privadas' : 'View private photos'}</Link>}
            </div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(100px,1fr))] gap-x-2 gap-y-5">
              {summary.dataCoverage.map((row) => {
                const st = COVERAGE[row.status];
                return (
                  <li key={row.source} className="flex min-w-0 flex-col items-center gap-0.5 text-center">
                    <ProgressRing className="mb-1.5 size-16" width={8} stroke="stroke-[var(--c)]" value={row.recordedCount} goal={row.expectedDays ?? Math.max(1, row.recordedCount)}>
                      <Icon name={SOURCE_ICON[row.source]} size={24} className={row.status === 'missing' ? 'text-muted-foreground' : 'text-[var(--ct)]'} />
                    </ProgressRing>
                    <span className="text-sm font-semibold leading-tight text-foreground">{row.label}</span>
                    <span className={`text-[13px] font-semibold ${st.cls}`}>{st[lang]}</span>
                    <span className="text-[13px] leading-tight text-muted-foreground text-pretty">{row.detail}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className={`${card} flex flex-1 flex-col gap-4`}>
            <h2 className={heading}>{es ? 'Qué más cambió en esas fechas' : 'What else changed around then'}</h2>
            {summary.coincidingChanges.length === 0 ? (
              <p className="text-sm text-muted-foreground text-pretty">{es ? 'No se registraron cambios de medicación, dosis, rutinas ni efectos secundarios durante este periodo.' : 'No medication, dose, routine changes, or side effects were logged during this period.'}</p>
            ) : (
              <ul className="flex flex-col gap-4">
                {summary.coincidingChanges.map((change) => {
                  const [day, month] = dateParts(change.date, lang);
                  return (
                    <li key={change.id} className="flex items-center gap-3.5">
                      <span className="grid size-14 shrink-0 place-content-center rounded-[20px] bg-[var(--c1)] text-center text-[13px] font-semibold leading-tight text-[var(--ct)]"><span className="block text-xl leading-none">{day}</span>{month}</span>
                      <div className="min-w-0"><h3 className="text-base font-semibold leading-tight text-foreground">{change.label}</h3><p className="text-sm text-muted-foreground text-pretty">{change.note}</p></div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <section className={`${card} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 className={heading}>{es ? 'Preguntas para tu consulta' : 'Questions for your visit'}</h2>
          <Link href="/visit" className={link}>{es ? 'Ir a Consulta' : 'Go to Visit'}</Link>
        </div>
        {saveError && <p role="alert" className="rounded-2xl bg-durazno-soft px-4 py-2.5 text-sm text-durazno-ink">{es ? 'No se pudo guardar la pregunta ahora mismo. Revisa tu conexión e inténtalo de nuevo.' : 'Could not save this question right now. Check your connection and try again.'}</p>}
        <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(270px,1fr))]">
          {summary.questions.map((q) => {
            const saved = !!savedIds[q.id];
            return (
              <li key={q.id} className="flex flex-col justify-between gap-3 rounded-3xl bg-[var(--c1)] p-4 text-[15px] leading-relaxed text-foreground">
                {q.text}
                <button type="button" disabled={saved || savingId === q.id} onClick={() => void saveQuestion(q.id, q.text)}
                  className={saved ? 'inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-verde-ink' : `${onTint} self-start disabled:opacity-50`}>
                  <Icon name={saved ? 'check' : 'add'} size={18} />
                  {saved ? (es ? 'Guardada' : 'Saved') : savingId === q.id ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="max-w-3xl text-sm text-muted-foreground text-pretty">
        {es
          ? 'Este resumen describe tus registros y coincidencias temporales. No constituye un diagnóstico ni demuestra causalidad.'
          : 'This summary describes your logged entries and temporal overlaps. It is not a diagnosis and does not establish causality.'}
      </p>
    </div>
  );
}

function dateParts(iso: string, lang: Lang): [number, string] {
  const month = new Date(`${iso}T12:00:00`).toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', { month: 'short' }).replace('.', '');
  return [Number(iso.slice(8, 10)), month];
}

function Legend({ unit, lang }: { unit: TrackingEntry['item']['durationUnit']; lang: Lang }) {
  const es = lang === 'es';
  const full = 'bg-[var(--c)]';
  const ring = 'border-2 border-[color-mix(in_srgb,var(--c)_38%,transparent)]';
  const rows: [string, string][] = unit === 'cycles'
    ? [['bg-[light-dark(#A3164F,#FFFFFF)]', es ? 'Regla' : 'Period'], [full, es ? 'Días del ciclo' : 'Cycle days'], [`${ring} border-dotted`, es ? 'Por llegar' : 'To come']]
    : unit === 'weeks'
      ? [[full, es ? 'Días registrados de cada semana' : 'Days logged each week'], [ring, es ? 'Sin registrar o por llegar' : 'Not logged or to come']]
      : [[full, es ? 'Registrado' : 'Logged'], [ring, es ? 'Sin registrar' : 'Not logged'], ['bg-[color-mix(in_srgb,var(--c)_38%,transparent)] scale-[.6]', es ? 'Por llegar' : 'To come']];
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
      {rows.map(([cls, text]) => <li key={text} className="flex items-center gap-1.5"><span aria-hidden="true" className={`size-3 rounded-full ${cls}`} />{text}</li>)}
    </ul>
  );
}
