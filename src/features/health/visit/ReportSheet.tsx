'use client';

import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { REPORT_RANGES } from '@/lib/reports/sections';
import type { Report } from './useReport';
import type { Visit } from './useVisit';
import { cardBtn, primaryBtn, shortDay, softBtn, sub, tinted, title, toneVars, type Tone } from './ui';

const PREVIEW = 3;
/** The sheet is white in both themes, so it always uses the light values of the palette. */
const PAPER: Record<Tone, React.CSSProperties> = {
  rosa: { '--c1': '#FCE4EC', '--ct': '#A3164F' } as React.CSSProperties,
  durazno: { '--c1': '#FDF0E8', '--ct': '#9A3F17' } as React.CSSProperties,
  agua: { '--c1': '#EEF4FB', '--ct': '#3E5F92' } as React.CSSProperties,
  lila: { '--c1': '#F0EAF7', '--ct': '#6B4C99' } as React.CSSProperties,
  verde: { '--c1': '#F2F4E6', '--ct': '#4F6B3A' } as React.CSSProperties,
};

/** The report drawn as the sheet the doctor will get: tap a part to put it in or take it out. */
export function ReportSheet({ visit, report, bare }: { visit: Visit; report: Report; bare?: boolean }) {
  const { lang, today, upcoming, lastVisit, hideNumbers } = visit;
  const { lines } = report;
  const es = lang === 'es';
  const name = useAppStore((s) => s.user?.user_metadata?.full_name as string | undefined);
  const rangeLabel = (r: number) => (es ? { 30: '30 días', 90: '3 meses', 180: '6 meses' } : { 30: '30 days', 90: '3 months', 180: '6 months' })[r as 30 | 90 | 180];
  const period = report.since ? (es ? `Desde el ${shortDay(report.since, lang, today)}` : `Since ${shortDay(report.since, lang, today)}`) : (es ? `Últimos ${rangeLabel(report.range as number)}` : `Last ${rangeLabel(report.range as number)}`);
  const option = (on: boolean) => `min-h-11 rounded-full px-2 text-sm whitespace-nowrap transition-colors cursor-pointer ${on ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground font-medium hover:text-foreground'}`;

  return (
    <section style={toneVars('rosa')} className={bare ? 'flex flex-col gap-4 rounded-3xl bg-[var(--c1)] p-3.5' : tinted}>
      <div>
        {!bare && <h2 className={title}>{es ? 'Tu informe' : 'Your report'}</h2>}
        <p className={sub}>{es ? 'Toca cada parte para ponerla o quitarla.' : 'Tap each part to add or remove it.'}</p>
      </div>
      <div role="radiogroup" aria-label={es ? 'Periodo del informe' : 'Report period'} className="grid grid-cols-3 rounded-3xl bg-card p-1">
        {lastVisit && (
          <button type="button" role="radio" aria-checked={report.range === 'last'} disabled={report.generating} onClick={() => report.setRange('last')} className={`col-span-3 ${option(report.range === 'last')}`}>
            {es ? `Desde mi última consulta (${shortDay(lastVisit.date, lang, today)})` : `Since my last visit (${shortDay(lastVisit.date, lang, today)})`}
          </button>
        )}
        {REPORT_RANGES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={report.range === r} disabled={report.generating} onClick={() => report.setRange(r)} className={option(report.range === r)}>{rangeLabel(r)}</button>
        ))}
      </div>
      {hideNumbers && <p role="note" className={sub}>{es ? 'Modo sin números activo: las partes con valores numéricos no van en el PDF.' : 'No-numbers mode is on: parts with numeric values are left out of the PDF.'}</p>}

      <div className="relative rounded-md bg-white px-3 pb-3 pt-4 text-[#2A1A22] [clip-path:polygon(0_0,calc(100%-30px)_0,100%_30px,100%_100%,0_100%)]">
        <span aria-hidden="true" className="absolute right-0 top-0 size-[30px] rounded-bl-lg bg-[#EADDE2]" />
        <div className="px-1.5 pb-2 pr-8 text-sm text-[#6E5A64]">
          {name && <p className="text-lg font-semibold leading-tight tracking-tight text-[#2A1A22]">{name}</p>}
          <p className="text-inherit">{shortDay(today, lang, '')}{upcoming?.specialty ? (es ? `, para ${upcoming.specialty}` : `, for ${upcoming.specialty}`) : ''}</p>
          <p className="text-inherit">{period}</p>
        </div>
        {report.parts.map((p) => {
          const questions = p.id === 'questions';
          const hint = questions
            ? (lines.length ? (es ? `${lines.length} ${lines.length === 1 ? 'elegida' : 'elegidas'}` : `${lines.length} chosen`) : (es ? 'Aún no has añadido ninguna' : 'None added yet'))
            : p.locked ? (es ? 'Oculta en modo sin números' : 'Hidden in no-numbers mode') : es ? p.hintEs : p.hintEn;
          return (
            <React.Fragment key={p.id}>
              <button type="button" role="switch" aria-checked={p.on} disabled={p.locked || report.generating} onClick={() => report.toggle(p.id)} style={PAPER[p.tone]}
                className="grid min-h-[52px] w-full grid-cols-[36px_minmax(0,1fr)_28px] items-center gap-2.5 rounded-2xl p-1.5 text-left text-[15px] leading-tight hover:bg-[#F7F2F3] cursor-pointer disabled:cursor-default disabled:hover:bg-transparent">
                <span aria-hidden="true" className={`grid size-9 place-items-center rounded-full ${p.on ? 'bg-[var(--c1)] text-[var(--ct)]' : 'bg-[#F7F2F3] text-[#6E5A64]'}`}><Icon name={p.icon} size={18} /></span>
                <span><span className={`block ${p.on ? 'font-semibold' : 'font-medium text-[#6E5A64]'}`}>{p[lang]}</span><span className="block text-[13px] text-[#6E5A64]">{hint}</span></span>
                <span aria-hidden="true" className={`grid size-[26px] place-items-center rounded-full ${p.on ? 'bg-[#4F6B3A] text-white' : 'border-2 border-[#8A7480]'}`}>{p.on && <Icon name="check" size={15} weight="bold" />}</span>
              </button>
              {questions && p.on && lines.length > 0 && (
                <ul className="flex list-disc flex-col gap-1 pb-1.5 pl-[68px] pr-2 text-sm leading-snug marker:text-[#E8517E]">
                  {lines.slice(0, PREVIEW).map((l, i) => <li key={i}><span className="line-clamp-2">{l}</span></li>)}
                  {lines.length > PREVIEW && <li>{es ? `y ${lines.length - PREVIEW} más` : `and ${lines.length - PREVIEW} more`}</li>}
                </ul>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {report.count === 0 && <p role="status" className={sub}>{es ? 'Incluye al menos una parte.' : 'Include at least one part.'}</p>}
      {report.error && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos generar el PDF. Vuelve a intentarlo.' : 'We could not generate the PDF. Please try again.'}</p>}
      <button type="button" onClick={() => void report.generate()} disabled={!report.ready || report.generating || report.count === 0} className={`${primaryBtn} !min-h-[52px] w-full text-base`}>
        <Icon name={report.generating ? 'progress_activity' : 'download'} size={20} className={report.generating ? 'motion-safe:animate-spin' : ''} />
        {report.generating ? (es ? 'Generando…' : 'Generating…') : (es ? 'Generar PDF' : 'Generate PDF')}
      </button>
      {report.canShare && (report.prepared ? (
        <div role="group" aria-labelledby="share-report-title" className="flex flex-col gap-3 rounded-3xl bg-card p-4">
          <div>
            <h3 id="share-report-title" className="text-base font-semibold">{es ? 'Vas a compartir' : 'You are about to share'}</h3>
            <p className={sub}>{report.parts.filter((p) => p.on).map((p) => p[lang]).join(', ')}.</p>
            <p className={`${sub} [overflow-wrap:anywhere]`}>{es ? `El informe siempre lleva la fecha y tu nombre o correo${report.patient ? `: ${report.patient}` : ''}.` : `The report always shows the date and your name or email${report.patient ? `: ${report.patient}` : ''}.`}</p>
          </div>
          {report.shareError && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo compartir. Puedes descargar el PDF.' : 'Could not share it. You can download the PDF.'}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void report.share()} className={primaryBtn}><Icon name="share" size={18} />{es ? 'Compartir' : 'Share'}</button>
            <button type="button" onClick={report.discard} className={softBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => void report.prepare()} disabled={!report.ready || report.generating || report.count === 0} className={`${cardBtn} w-full`}>
          <Icon name="share" size={18} />{es ? 'Preparar para compartir' : 'Prepare to share'}
        </button>
      ))}
      <p className={sub}>
        {es ? 'Nada se envía solo: tú decides quién lo recibe. ' : 'Nothing is sent on its own: you decide who gets it. '}
        <Link href="/export" className="font-semibold text-vino underline underline-offset-4 decoration-1">{es ? 'Más opciones' : 'More options'}</Link>
      </p>
    </section>
  );
}

/** One-line version for small screens and other tabs; opens the sheet. */
export function ReportStrip({ visit, report, onOpen, className = '' }: { visit: Visit; report: Report; onOpen: () => void; className?: string }) {
  const es = visit.lang === 'es';
  return (
    <section style={toneVars('rosa')} className={`flex items-center gap-4 rounded-card bg-[var(--c1)] p-5 ${className}`}>
      <span aria-hidden="true" className="grid h-16 w-[52px] shrink-0 content-start gap-1.5 rounded bg-white px-2 pt-[18px] [clip-path:polygon(0_0,38px_0,52px_14px,52px_100%,0_100%)]">
        {['w-full', 'w-2/3', 'w-5/6'].map((w) => <span key={w} className={`h-[5px] rounded-full bg-[#E8517E] ${w}`} />)}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold leading-tight">{es ? 'Informe para tu médica' : 'Report for your doctor'}</h2>
        <p className={sub}>{es ? `${report.count} de ${report.parts.length} partes incluidas` : `${report.count} of ${report.parts.length} parts included`}</p>
      </div>
      <button type="button" onClick={onOpen} className={cardBtn}>{es ? 'Ver informe' : 'View report'}</button>
    </section>
  );
}
