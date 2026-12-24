'use client';

import React from 'react';
import type { Routine } from '@/types/exercises';
import { routineDays } from '@/lib/exercise/routineDays';
import { ExercisePicture, Glyph, TINT, primaryBtn, slideRow, type Tint } from './ui';

const TINTS: Tint[] = ['durazno', 'verde', 'lila', 'agua'];
const DAYS_ES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DAYS_EN = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** "lunes, jueves y sábado". */
export const joinDays = (days: number[], isEs: boolean) =>
  new Intl.ListFormat(isEs ? 'es' : 'en', { type: 'conjunction' }).format(days.map((d) => (isEs ? DAYS_ES : DAYS_EN)[d]));

interface Props {
  isEs: boolean;
  routines: Routine[];
  loading: boolean;
  onStart: (r: Routine) => void;
  onEdit: (r: Routine) => void;
  onCreate: () => void;
}

/** Saved routines as colored cards, plus the card that starts a new one. */
export const RoutineCards: React.FC<Props> = ({ isEs, routines, loading, onStart, onEdit, onCreate }) => (
  <ul className={`sm:grid sm:grid-cols-2 xl:grid-cols-3 sm:gap-4 ${slideRow}`}>
    {loading && routines.length === 0
      ? [0, 1].map((i) => <li key={i} aria-hidden className="h-52 rounded-card bg-card animate-pulse" />)
      : routines.map((r, i) => {
        const days = routineDays(r);
        const tint = TINT[TINTS[i % TINTS.length]];
        const n = r.exercises.length;
        return (
          <li key={r.id} className={`rounded-card p-5 flex flex-col justify-between gap-4 ${tint.soft}`}>
            <div className="flex" aria-hidden>
              {r.exercises.slice(0, 4).map((e, k) => (
                <span key={`${e.id}-${k}`} className={`block size-16 rounded-full shrink-0 ring-4 ring-card ${k ? '-ml-3.5' : ''}`}><ExercisePicture exercise={e} /></span>
              ))}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold tracking-tight text-foreground leading-snug line-clamp-2">{r.name}</h3>
              <p className="text-sm text-muted-foreground mt-0.5">
                {n} {n === 1 ? (isEs ? 'ejercicio' : 'exercise') : (isEs ? 'ejercicios' : 'exercises')}, {n * 5} min. {days.length ? `${isEs ? (days.length > 1 ? 'Los ' : 'El ') : 'On '}${joinDays(days, isEs)}.` : (isEs ? 'Sin día fijo.' : 'No fixed day.')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => onStart(r)} aria-label={`${isEs ? 'Empezar' : 'Start'} ${r.name}`} className={`${primaryBtn} flex-1`}><Glyph name="play_arrow" />{isEs ? 'Empezar' : 'Start'}</button>
              <button type="button" onClick={() => onEdit(r)} aria-label={`${isEs ? 'Editar' : 'Edit'} ${r.name}`} className="size-11 shrink-0 rounded-full grid place-items-center bg-card text-foreground hover:bg-segmented cursor-pointer"><Glyph name="edit" /></button>
            </div>
          </li>
        );
      })}
    <li>
      <button type="button" onClick={onCreate} className="w-full h-full min-h-48 rounded-card p-5 flex flex-col justify-center items-start gap-3 text-left ring-2 ring-inset ring-border-separator hover:ring-primary/50 transition-shadow cursor-pointer">
        <span aria-hidden className="size-14 rounded-full grid place-items-center bg-primary text-primary-foreground"><Glyph name="add" className="!text-2xl" /></span>
        <span>
          <span className="block text-lg font-semibold tracking-tight text-foreground">{isEs ? 'Crear una rutina' : 'Create a routine'}</span>
          <span className="block text-sm text-muted-foreground mt-0.5">{isEs ? 'Elige los ejercicios por parte del cuerpo y te sugerimos series, descanso y peso.' : 'Pick exercises by body part and we suggest sets, rest and weight.'}</span>
        </span>
      </button>
    </li>
  </ul>
);
