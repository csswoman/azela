'use client';

import React, { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { primaryBtn, softPill } from '@/components/ui/classes';
import { TONES, type Tone } from '@/features/health/pmos/visuals';
import { periodBleedingDays, type BleedingSign } from '@/lib/cycle/bleeding';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN } from '@/lib/cycle/cycleAnalysis';
import { daysBetween, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { boxField, daysText, fmtDay, type Lang } from './shared';

export interface Period { id: string; start_date: string; end_date: string | null }

/** Rows shown before "see all". */
const ROWS_COLLAPSED = 7;
const outOfRange = (days: number) => days < NORMAL_CYCLE_MIN || days > NORMAL_CYCLE_MAX;
/** Inclusive bleeding days of a period (a single-day period is saved without an end date). */
const periodLength = (p: Period) => (p.end_date ? daysBetween(parseLocalDate(p.start_date), parseLocalDate(p.end_date)) + 1 : 1);
const average = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : null);

interface Props {
  lang: Lang;
  periods: Period[];
  /** Days from each period start to the next one. */
  spans: Map<string, { days: number }>;
  signs: BleedingSign[];
  latestStart: string | null;
  currentDay: number | null;
  busy: boolean;
  error: string | null;
  notice: string | null;
  /** Resolves to true when the dates were saved. */
  onSaveDates: (id: string, start: string, end: string) => Promise<boolean>;
  onMarkUncertain: (period: Period) => Promise<void>;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const action = 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold transition-colors hover:bg-segmented disabled:opacity-50';

/** Every logged period: averages by year, and each one can be corrected or removed. */
export const PeriodListDialog: React.FC<Props> = ({ lang, periods, spans, signs, latestStart, currentDay, busy, error, notice, onSaveDates, onMarkUncertain, onDelete, onClose }) => {
  const es = lang === 'es';
  const [year, setYear] = useState<number | 'all'>('all');
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [dates, setDates] = useState<{ start: string; end: string } | null>(null);
  const today = toISODate(new Date());

  const years = useMemo(() => Array.from(new Set(periods.map((p) => Number(p.start_date.slice(0, 4))))).sort((a, b) => b - a), [periods]);
  const active = year !== 'all' && years.includes(year) ? year : 'all';
  const rows = useMemo(() => periods
    .filter((p) => active === 'all' || Number(p.start_date.slice(0, 4)) === active)
    .sort((a, b) => b.start_date.localeCompare(a.start_date)), [periods, active]);
  const lengths = rows.flatMap((p) => { const s = spans.get(p.start_date.slice(0, 10)); return s ? [s.days] : []; });
  const shortest = lengths.length ? Math.min(...lengths) : null, longest = lengths.length ? Math.max(...lengths) : null;
  const stats: { name: string; value: number | null; tone: Tone | null }[] = [
    { name: active === 'all' ? (es ? 'Promedio total' : 'All-time average') : es ? `Promedio ${active}` : `${active} average`, value: average(lengths), tone: 'lila' },
    { name: es ? 'Más corto' : 'Shortest', value: shortest, tone: shortest !== null && outOfRange(shortest) ? 'durazno' : 'verde' },
    { name: es ? 'Más largo' : 'Longest', value: longest, tone: longest !== null && outOfRange(longest) ? 'durazno' : 'verde' },
    { name: es ? 'Regla media' : 'Average period', value: average(rows.map(periodLength)), tone: 'rosa' },
  ];
  const flow = es
    ? { light: 'ligero', medium: 'medio', heavy: 'abundante', very_heavy: 'muy abundante' }
    : { light: 'light', medium: 'medium', heavy: 'heavy', very_heavy: 'very heavy' };
  const toggle = (id: string) => { setOpenId(openId === id ? null : id); setConfirming(false); setDates(null); };

  return (
    <Dialog
      onClose={onClose} size="lg" tall
      title={es ? 'Tus periodos' : 'Your periods'}
      headerActions={(
        <InfoTooltip label={es ? 'Cómo leer tus ciclos' : 'How to read your cycles'} className="!-my-1.5 !size-11">
          <p>{es
            ? 'Cada fila es un ciclo: desde el primer día de una regla hasta el primer día de la siguiente. La parte intensa del anillo son los días de regla.'
            : 'Each row is a cycle: from the first day of one period to the first day of the next. The solid part of the ring is the period itself.'}</p>
          <p>{es ? 'Toca una fila para ver el detalle, corregir las fechas o eliminarla.' : 'Tap a row to see details, correct the dates or delete it.'}</p>
        </InfoTooltip>
      )}
      toolbar={years.length > 1 ? (
        <div role="group" aria-label={es ? 'Año' : 'Year'} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5 scrollbar-hide">
          {(['all', ...years] as const).map((y) => (
            <button key={y} type="button" aria-pressed={active === y} onClick={() => { setYear(y); setShowAll(false); setOpenId(null); }} className={`${softPill(active === y)} shrink-0 tabular-nums`}>{y === 'all' ? (es ? 'Todo' : 'All') : y}</button>
          ))}
        </div>
      ) : undefined}
    >
      {error && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-foreground">{error}</p>}
      {notice && <p role="status" className="rounded-2xl bg-verde-soft px-4 py-3 text-sm font-semibold text-verde-ink">{notice}</p>}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.name} className={`flex flex-col rounded-[20px] p-3 ${s.tone ? TONES[s.tone].soft : 'bg-secondary'}`}>
            <dt className="order-last text-[13px] text-muted-foreground">{s.name}</dt>
            <dd className="text-xl font-semibold tracking-tight text-foreground tabular-nums">{s.value === null ? '–' : daysText(s.value, lang)}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-col gap-1.5">
        {(showAll ? rows : rows.slice(0, ROWS_COLLAPSED)).map((p) => {
          const start = p.start_date.slice(0, 10);
          const span = spans.get(start);
          const current = !span && start === latestStart ? currentDay : null;
          const bleed = periodLength(p);
          const open = openId === p.id;
          const days = open ? periodBleedingDays(signs, p) : [];
          return (
            <li key={p.id} className={`rounded-[20px] transition-colors ${open ? 'bg-secondary' : ''}`}>
              <button type="button" aria-expanded={open} onClick={() => toggle(p.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-[20px] p-2 pr-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${open ? '' : 'hover:bg-secondary'}`}>
                <ProgressRing value={bleed} goal={span?.days ?? current ?? bleed} stroke="stroke-rosa" track="stroke-rosa-soft" width={12} className="size-11"><Icon name="water_drop" size={16} className="text-vino" /></ProgressRing>
                <span className="min-w-0 flex-1"><b className="block text-[15px] font-semibold text-foreground">{fmtDay(start, lang)}</b><span className="text-sm text-muted-foreground">{es ? `${daysText(bleed, lang)} de regla` : `${daysText(bleed, lang)} of period`}</span></span>
                <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${span ? (outOfRange(span.days) ? 'text-durazno-ink' : 'text-foreground') : 'text-vino'}`}>{span ? daysText(span.days, lang) : current ? `${es ? 'día' : 'day'} ${current}` : '–'}</span>
                <Icon name={open ? 'expand_less' : 'expand_more'} size={16} className="text-muted-foreground" />
              </button>
              {open && (
                <div className="flex flex-col gap-3 px-4 pb-4">
                  <p className="text-sm text-muted-foreground">
                    {p.end_date ? `${fmtDay(start, lang)} ${es ? 'al' : 'to'} ${fmtDay(p.end_date, lang)}` : fmtDay(start, lang)}
                    {span ? (es ? `. El ciclo duró ${daysText(span.days, lang)}.` : `. The cycle took ${daysText(span.days, lang)}.`) : current ? (es ? `. Ciclo en curso, día ${current}.` : `. Cycle in progress, day ${current}.`) : ''}
                  </p>
                  {days.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {days.map((d) => (
                        <li key={d.date} className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${d.flow === 'very_heavy' || d.flow === 'heavy' ? 'bg-rosa-soft text-vino' : 'bg-card text-muted-foreground'}`}>
                          {[`${es ? 'Día' : 'Day'} ${Number(d.date.slice(8))}`, d.flow && flow[d.flow], d.clots && (es ? 'coágulos' : 'clots'), d.pain != null && `${es ? 'dolor' : 'pain'} ${d.pain}/10`].filter(Boolean).join(', ')}
                        </li>
                      ))}
                    </ul>
                  )}
                  {confirming ? (
                    <div role="group" aria-label={es ? 'Eliminar periodo' : 'Delete period'} className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-sm font-semibold text-foreground">{es ? '¿Eliminar este periodo?' : 'Delete this period?'}</span>
                      <button type="button" autoFocus onClick={() => setConfirming(false)} className={`${action} text-foreground`}>{es ? 'Cancelar' : 'Cancel'}</button>
                      <button type="button" onClick={() => { setConfirming(false); setOpenId(null); onDelete(p.id); }} className="min-h-11 cursor-pointer rounded-full bg-destructive px-5 text-sm font-semibold text-white hover:bg-destructive/90">{es ? 'Eliminar' : 'Delete'}</button>
                    </div>
                  ) : dates ? (
                    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void onSaveDates(p.id, dates.start, dates.end).then((ok) => { if (ok) { setDates(null); setOpenId(null); } }); }}>
                      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                        <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Inicio' : 'Start'}<input type="date" required value={dates.start} max={today} onChange={(e) => setDates({ ...dates, start: e.target.value })} className={boxField} /></label>
                        <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Fin' : 'End'}<input type="date" value={dates.end} min={dates.start} max={today} onChange={(e) => setDates({ ...dates, end: e.target.value })} className={boxField} /></label>
                      </div>
                      <div className="flex gap-2">
                        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? (es ? 'Guardando…' : 'Saving…') : es ? 'Guardar' : 'Save'}</button>
                        <button type="button" onClick={() => setDates(null)} className={`${action} text-foreground`}>{es ? 'Cancelar' : 'Cancel'}</button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setDates({ start, end: (p.end_date ?? p.start_date).slice(0, 10) })} className={`${action} text-foreground`}><Icon name="edit" size={16} />{es ? 'Editar fechas' : 'Edit dates'}</button>
                      <button type="button" disabled={busy} onClick={() => { setOpenId(null); void onMarkUncertain(p); }} className={`${action} text-durazno-ink`}><Icon name="help" size={16} />{es ? 'Es sangrado incierto' : 'Uncertain bleeding'}</button>
                      <button type="button" onClick={() => setConfirming(true)} className={`${action} text-muted-foreground hover:text-destructive`}><Icon name="delete" size={16} />{es ? 'Eliminar' : 'Delete'}</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > ROWS_COLLAPSED && (
        <button type="button" onClick={() => setShowAll(!showAll)} className={`${softPill(false)} self-center`}>{showAll ? (es ? 'Ver menos' : 'Show less') : es ? `Ver los ${rows.length} periodos` : `See all ${rows.length} periods`}</button>
      )}
    </Dialog>
  );
};
