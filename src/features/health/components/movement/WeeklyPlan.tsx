'use client';

import React from 'react';
import type { Routine } from '@/types/exercises';
import { routineDays } from '@/lib/exercise/routineDays';
import { ExercisePicture, Glyph, card } from './ui';

interface Props {
  isEs: boolean;
  routines: Routine[];
  /** 0 = Monday. */
  todayWeekday: number;
  onAssign: (weekday: number, routineId: string | null) => void;
}

/** Seven days with their routine; each one opens the list of routines. */
export const WeeklyPlan: React.FC<Props> = ({ isEs, routines, todayWeekday, onAssign }) => {
  const names = isEs ? ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const empty = routines.length === 0;
  return (
    <section aria-labelledby="plan-title" className={card}>
      <h2 id="plan-title" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Tu plan semanal' : 'Your weekly plan'}</h2>
      <p className="text-sm text-muted-foreground mt-1">{empty ? (isEs ? 'Crea una rutina para asignarla a un día.' : 'Create a routine to assign it to a day.') : (isEs ? 'Toca un día para elegir su rutina.' : 'Tap a day to pick its routine.')}</p>
      <ul className="mt-4 grid sm:grid-cols-7 gap-2">
        {names.map((name, i) => {
          const r = routines.find((x) => routineDays(x).includes(i));
          return (
            <li key={name} className={`relative rounded-3xl flex sm:flex-col items-center gap-3 sm:gap-2 px-3.5 py-2 sm:px-1.5 sm:py-3.5 sm:min-h-36 sm:text-center focus-within:ring-2 focus-within:ring-primary ${r ? 'bg-rosa-soft' : 'bg-secondary'} ${i === todayWeekday ? 'ring-2 ring-inset ring-foreground' : ''}`}>
              <span className={`text-sm font-semibold max-sm:w-9 ${r ? 'text-vino' : 'text-foreground'}`}>{name}</span>
              <span aria-hidden className="size-12 shrink-0 rounded-full grid place-items-center bg-card text-muted-foreground">
                {r?.exercises[0] ? <ExercisePicture exercise={r.exercises[0]} /> : <Glyph name={r ? 'fitness_center' : 'bedtime'} />}
              </span>
              <span className="min-w-0 max-sm:flex-1 text-sm sm:text-xs leading-tight text-muted-foreground line-clamp-2 [overflow-wrap:anywhere]">{r?.name ?? (isEs ? 'Descanso' : 'Rest')}</span>
              {!empty && <Glyph name="expand_more" className="!text-lg text-muted-foreground sm:hidden" />}
              <select
                aria-label={`${isEs ? 'Rutina del' : 'Routine for'} ${name}`}
                value={r?.id ?? ''}
                disabled={empty}
                onChange={(e) => onAssign(i, e.target.value || null)}
                className="absolute inset-0 size-full opacity-0 text-base cursor-pointer disabled:cursor-default"
              >
                <option value="">{isEs ? 'Descanso' : 'Rest'}</option>
                {routines.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
