'use client';

import React, { useState } from 'react';
import type { Routine } from '@/types/exercises';
import type { HistoryItem } from '@/lib/exercise/trainingStats';
import { routineDays } from '@/lib/exercise/routineDays';
import { STRENGTH_DAYS_GOAL, WEEKLY_MINUTES_GOAL, type WeeklyActivity } from '@/lib/exercise/weeklyActivity';
import { Glyph, ProgressRing, card, onSolid, primaryBtn, softBtn } from './ui';

interface Props {
  isEs: boolean;
  week: WeeklyActivity;
  /** Monday to Sunday, YYYY-MM-DD. */
  dates: string[];
  today: string;
  historyByDate: Map<string, HistoryItem[]>;
  routines: Routine[];
  /** Days the person set aside to rest (0 = Monday). */
  restDays: number[];
  onStart: (r: Routine) => void;
  onLog: (date: string) => void;
  onOpenPlan: () => void;
}

/** The week in one look: minutes, strength days, and each day with its plan or what was done. */
export const WeekCard: React.FC<Props> = ({ isEs, week, dates, today, historyByDate, routines, restDays, onStart, onLog, onOpenPlan }) => {
  const [selected, setSelected] = useState(today);
  const locale = isEs ? 'es' : 'en';
  const day = dates.includes(selected) ? selected : today;
  const dayIdx = dates.indexOf(day);
  const at = (iso: string) => new Date(`${iso}T12:00`);
  const letters = isEs ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const plannedOn = (i: number) => routines.find((r) => routineDays(r).includes(i));
  const minutesOn = (iso: string) => (historyByDate.get(iso) ?? []).reduce((s, it) => s + it.minutes, 0);
  const planned = plannedOn(dayIdx);
  const items = historyByDate.get(day) ?? [];
  const left = Math.max(0, WEEKLY_MINUTES_GOAL - week.minutes);
  const range = isEs
    ? `${at(dates[0]).getDate()} al ${at(dates[6]).toLocaleDateString('es', { day: 'numeric', month: 'long' })}`
    : `${at(dates[0]).toLocaleDateString('en', { month: 'short', day: 'numeric' })} to ${at(dates[6]).toLocaleDateString('en', { month: 'short', day: 'numeric' })}`;
  const dayName = day === today ? (isEs ? 'Hoy' : 'Today') : at(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric' }).replace(/^./, (c) => c.toUpperCase()).replace(',', '');
  const planText = !planned
    ? (restDays.includes(dayIdx) ? (isEs ? 'descanso' : 'rest') : (isEs ? 'sin rutina asignada' : 'no routine assigned'))
    : `${day >= today ? (isEs ? 'toca' : 'planned') : (isEs ? 'tocaba' : 'was planned')} ${planned.name}`;

  return (
    <section aria-labelledby="week-title" className={`${card} flex flex-col justify-between gap-5 min-w-0`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="week-title" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Tu semana' : 'Your week'}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">{range}</p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <ProgressRing value={week.minutes} goal={WEEKLY_MINUTES_GOAL}>
          <span className="text-3xl font-semibold tracking-tighter tabular-nums">{week.minutes}</span>
          <span className="text-xs text-muted-foreground mt-1">{isEs ? `de ${WEEKLY_MINUTES_GOAL} min` : `of ${WEEKLY_MINUTES_GOAL} min`}</span>
        </ProgressRing>
        <div className="flex-1 basis-32">
          <p className="text-[15px] font-semibold text-foreground">
            {left === 0 ? (isEs ? 'Meta de minutos cumplida' : 'Minutes goal reached') : week.minutes > 0 ? (isEs ? `Te faltan ${left} minutos` : `${left} minutes to go`) : (isEs ? 'Tu semana empieza cuando quieras' : 'Your week starts whenever you want')}
          </p>
          <p className="text-sm text-muted-foreground">{left === 0 ? (isEs ? 'Todo lo que sumes ahora es extra.' : 'Everything you add now is extra.') : (isEs ? 'Una caminata de 10 minutos ya cuenta.' : 'A 10-minute walk already counts.')}</p>
        </div>
        <div>
          <p className="text-[15px] font-semibold text-foreground">{isEs ? 'Días de fuerza' : 'Strength days'}</p>
          <p className="text-sm text-muted-foreground tabular-nums">{week.strengthDays} {isEs ? 'de' : 'of'} {STRENGTH_DAYS_GOAL}</p>
          <div aria-hidden className="flex gap-2 mt-2">
            {Array.from({ length: STRENGTH_DAYS_GOAL }, (_, i) => (
              <span key={i} className={`size-11 rounded-full grid place-items-center ${i < week.strengthDays ? `bg-lila ${onSolid}` : 'bg-secondary text-muted-foreground'}`}><Glyph name="fitness_center" /></span>
            ))}
          </div>
        </div>
        {week.knownDistanceKm != null && (
          <div>
            <p className="text-[15px] font-semibold text-foreground">{isEs ? 'Distancia' : 'Distance'}</p>
            <p className="text-sm text-muted-foreground tabular-nums">{week.knownDistanceKm.toLocaleString(locale)} km</p>
          </div>
        )}
      </div>

      <div role="group" aria-label={isEs ? 'Días de la semana' : 'Days of the week'} className="grid grid-cols-7 gap-1">
        {dates.map((d, i) => {
          const mins = minutesOn(d);
          const did = (historyByDate.get(d) ?? []).length > 0;
          const plan = plannedOn(i);
          const status = did ? (mins ? `${mins} min` : (isEs ? 'hecho' : 'done')) : plan ? plan.name : (isEs ? 'descanso' : 'rest');
          return (
            <button key={d} type="button" aria-pressed={d === day} aria-label={`${at(d).toLocaleDateString(locale, { weekday: 'long', day: 'numeric' })}: ${status}`} onClick={() => setSelected(d)} className={`flex flex-col items-center gap-1.5 py-2 rounded-3xl text-sm font-semibold text-foreground cursor-pointer ${d === day ? 'bg-secondary' : ''}`}>
              {letters[i]}
              <span aria-hidden className={`size-10 sm:size-11 rounded-full grid place-items-center text-sm tabular-nums ${did ? `bg-rosa ${onSolid}` : plan ? 'bg-rosa-soft text-vino' : d === day ? 'bg-card text-muted-foreground' : 'bg-secondary text-muted-foreground'} ${d === today ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card' : ''}`}>
                {did ? (mins || <Glyph name="check" />) : <Glyph name={plan ? 'fitness_center' : 'bedtime'} />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live="polite" className="flex-1 basis-44 text-[15px] text-foreground">
          <span className="font-semibold">{dayName}:</span>{' '}
          {items.length ? items.map((it) => (it.minutes ? `${it.title}, ${it.minutes} min` : it.title)).join('; ') : planText}
        </p>
        {day > today
          ? <button type="button" onClick={onOpenPlan} className={softBtn}>{isEs ? 'Cambiar plan' : 'Change plan'}</button>
          : planned && day === today && !items.length
            ? <button type="button" onClick={() => onStart(planned)} className={primaryBtn}>{isEs ? 'Empezar' : 'Start'}</button>
            : <button type="button" onClick={() => onLog(day)} className={softBtn}>{day === today ? (isEs ? 'Registrar algo' : 'Log something') : (isEs ? 'Registrar ese día' : 'Log that day')}</button>}
      </div>
    </section>
  );
};
