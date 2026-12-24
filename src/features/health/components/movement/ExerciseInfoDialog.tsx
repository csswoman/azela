'use client';

import React from 'react';
import type { Exercise } from '@/types/exercises';
import { Dialog } from '@/components/ui/Dialog';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import { formatEquipmentLocalized } from '@/services/exercisesService';
import { formatTargetLocalized } from '../RoutinesComponents';
import { ExercisePicture, Glyph, primaryBtn, stage, useReducedMotion } from './ui';

/** How an exercise is done: the movement, what it works and its steps. */
export const ExerciseInfoDialog: React.FC<{ exercise: Exercise; isEs: boolean; note?: string; onAssign?: () => void; onClose: () => void }> = ({ exercise, isEs, note, onAssign, onClose }) => {
  const lang = isEs ? 'es' : 'en';
  const reduced = useReducedMotion();
  const name = exerciseDisplayName(exercise, lang);
  return (
    <Dialog
      title={name}
      size="lg"
      onClose={onClose}
      bodyClassName="grid sm:grid-cols-2 gap-5 content-start"
      footer={onAssign && <button type="button" onClick={onAssign} className={`${primaryBtn} w-full sm:w-auto sm:float-right`}><Glyph name="event_upcoming" />{isEs ? 'Asignar a un día' : 'Assign to a day'}</button>}
    >
      <div className={`rounded-card overflow-hidden aspect-square ${stage}`}><ExercisePicture exercise={exercise} alt={name} animated={!reduced} contain /></div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <span className="px-3.5 py-2 rounded-full bg-rosa-soft text-vino">{formatTargetLocalized(exercise.target, lang)}</span>
          {exercise.equipment && <span className="px-3.5 py-2 rounded-full bg-secondary text-foreground">{formatEquipmentLocalized(exercise.equipment, lang)}</span>}
        </div>
        {note && <p className="text-sm text-foreground">{note}</p>}
        <ol className="flex flex-col gap-3">
          {exercise.instructions.map((s, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-2.5 text-sm text-foreground leading-relaxed">
              <span aria-hidden className="size-7 rounded-full grid place-items-center bg-verde-soft-alt text-verde-ink text-sm font-semibold tabular-nums">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </Dialog>
  );
};
