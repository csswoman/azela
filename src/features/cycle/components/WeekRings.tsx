'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { linkBtn, softBtn } from '@/components/ui/classes';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { DAY_CATEGORIES } from '@/lib/cycle/dailyLogView';
import { DayRing, focusRing, type Lang } from './logVisuals';

interface WeekRingsProps {
  lang: Lang;
  week: string[];
  selectedDate: string;
  todayIso: string;
  /** Categories logged on a day, from 0 to 7. Below 1 means only a note or another detail. */
  progress: (iso: string) => number;
  onSelect: (iso: string) => void;
  /** First day of the month on screen, or null while the calendar is closed. */
  onMonthChange: (month: Date | null) => void;
}

const nav = `grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-foreground transition-colors hover:bg-segmented disabled:cursor-default disabled:opacity-30 ${focusRing}`;
const firstOfMonth = (iso: string) => { const d = parseLocalDate(iso); return new Date(d.getFullYear(), d.getMonth(), 1); };
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The week as rings that close as each day gets logged. The month opens in a window. */
export const WeekRings: React.FC<WeekRingsProps> = ({ lang, week, selectedDate, todayIso, progress, onSelect, onMonthChange }) => {
  const es = lang === 'es';
  const [month, setMonthState] = useState<Date | null>(null);
  const setMonth = (next: Date | null) => { setMonthState(next); onMonthChange(next); };
  const select = (iso: string) => { onSelect(iso); if (month) setMonth(null); };
  const shiftWeek = (weeks: number) => {
    const target = toISODate(addDays(parseLocalDate(selectedDate), weeks * 7));
    onSelect(target > todayIso ? todayIso : target);
  };
  const monthName = (d: Date) => {
    const name = new Intl.DateTimeFormat(lang, { month: 'long' }).format(d);
    return `${capital(name)} ${d.getFullYear()}`;
  };

  const day = (iso: string, inMonth: boolean) => {
    const d = parseLocalDate(iso);
    const value = progress(iso);
    const selected = iso === selectedDate;
    const count = Math.floor(value);
    const full = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    const reading = value > 0 && count === 0
      ? (es ? 'con registro' : 'has entries')
      : (es ? `${count} de ${DAY_CATEGORIES} registrados` : `${count} of ${DAY_CATEGORIES} logged`);
    return (
      <button key={iso} type="button" disabled={iso > todayIso} aria-pressed={selected} aria-current={iso === todayIso ? 'date' : undefined}
        aria-label={iso > todayIso ? full : `${full}, ${reading}`} onClick={() => select(iso)}
        className={`flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-2xl py-0.5 text-[13px] disabled:cursor-default disabled:opacity-45 ${focusRing} ${selected ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
        <span className={`relative grid size-11 place-items-center rounded-full text-base font-semibold tabular-nums ${selected ? 'bg-foreground text-background' : 'text-foreground'}`}>
          {(!inMonth || value > 0) && <DayRing value={value} total={DAY_CATEGORIES} selected={selected} />}
          <span className="relative">{d.getDate()}</span>
        </span>
        {!inMonth && (iso === todayIso ? (es ? 'hoy' : 'today') : new Intl.DateTimeFormat(lang, { weekday: 'short' }).format(d).replace('.', '').slice(0, 3).toLowerCase())}
      </button>
    );
  };

  const weekStart = es ? 1 : 0;
  const daysInMonth = month ? new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() : 0;

  return (
    <div className="flex w-full flex-col gap-1.5 lg:max-w-[500px]">
      <div className="flex items-center gap-0.5">
        <button type="button" onClick={() => shiftWeek(-1)} aria-label={es ? 'Semana anterior' : 'Previous week'} className={`${nav} -ml-2`}><Icon name="chevron_left" size={18} /></button>
        <button type="button" aria-haspopup="dialog" onClick={() => setMonth(firstOfMonth(selectedDate))}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-2 text-[15px] font-semibold text-foreground hover:bg-segmented ${focusRing}`}>
          <Icon name="calendar_month" size={18} />{monthName(parseLocalDate(selectedDate))}
        </button>
        <button type="button" disabled={week[6] >= todayIso} onClick={() => shiftWeek(1)} aria-label={es ? 'Semana siguiente' : 'Next week'} className={nav}><Icon name="chevron_right" size={18} /></button>
        <span className="ml-auto flex items-center gap-3">
          {selectedDate !== todayIso && <button type="button" onClick={() => select(todayIso)} className={linkBtn}>{es ? 'Hoy' : 'Today'}</button>}
          <Link href="/period-history" className={linkBtn}>{es ? 'Historial' : 'History'}</Link>
        </span>
      </div>
      <div className="grid grid-cols-7" role="group" aria-label={es ? 'Días de la semana' : 'Days of the week'}>{week.map((iso) => day(iso, false))}</div>

      {month && (
        <Dialog onClose={() => setMonth(null)} title={es ? 'Elige un día' : 'Pick a day'}
          footer={
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <Link href="/period-history" className={linkBtn}>{es ? 'Ver historial de ciclos' : 'View cycle history'}</Link>
              <Link href="/trends" className={linkBtn}>{es ? 'Ver tendencias completas' : 'View full trends'}</Link>
            </div>
          }>
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label={es ? 'Mes anterior' : 'Previous month'} className={nav}><Icon name="chevron_left" size={18} /></button>
            <h3 aria-live="polite" className="text-base font-semibold text-foreground">{monthName(month)}</h3>
            <button type="button" disabled={toISODate(new Date(month.getFullYear(), month.getMonth() + 1, 1)) > todayIso} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label={es ? 'Mes siguiente' : 'Next month'} className={nav}><Icon name="chevron_right" size={18} /></button>
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center text-[13px] text-muted-foreground">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i} aria-hidden="true">{new Intl.DateTimeFormat(lang, { weekday: 'narrow' }).format(new Date(2023, 0, 1 + weekStart + i))}</span>
            ))}
            {Array.from({ length: (month.getDay() - weekStart + 7) % 7 }, (_, i) => <span key={`e${i}`} aria-hidden="true" />)}
            {Array.from({ length: daysInMonth }, (_, i) => day(toISODate(new Date(month.getFullYear(), month.getMonth(), i + 1)), true))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{es ? 'El anillo rosa muestra cuánto registraste cada día.' : 'The pink ring shows how much you logged each day.'}</p>
            {selectedDate !== todayIso && <button type="button" onClick={() => select(todayIso)} className={softBtn}>{es ? 'Ir a hoy' : 'Go to today'}</button>}
          </div>
        </Dialog>
      )}
    </div>
  );
};
