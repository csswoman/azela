'use client';

import React, { useState } from 'react';
import type { Exercise } from '@/types/exercises';
import type { Effort } from '@/lib/exercise/weeklyActivity';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import { formatTargetLocalized } from '../RoutinesComponents';
import { ExercisePicture, Glyph, TINT, onSolid, primaryBtn, softBtn, stage, useReducedMotion, type Tint } from './ui';

const EFFORTS: { id: Effort; es: string; en: string; icon: string; tint: Tint; sets: number; reps: number }[] = [
  { id: 'gentle', es: 'Suave', en: 'Gentle', icon: 'eco', tint: 'verde', sets: 2, reps: 10 },
  { id: 'moderate', es: 'Moderada', en: 'Moderate', icon: 'bolt', tint: 'rosa', sets: 3, reps: 12 },
  { id: 'strong', es: 'Intensa', en: 'Intense', icon: 'local_fire_department', tint: 'durazno', sets: 4, reps: 10 },
];

interface Props {
  isEs: boolean;
  loading: boolean;
  eyebrow: string;
  title: string;
  description: string;
  /** Extra line for guests. */
  note?: string;
  effort: Effort;
  onEffort: (e: Effort) => void;
  exercises: Exercise[];
  minutes: number;
  shortMode: boolean;
  onToggleShort: () => void;
  isDone: (ex: Exercise) => boolean;
  onMarkDone: (ex: Exercise) => void;
  onStart: () => void;
  onSwap: () => void;
  onInfo: (ex: Exercise) => void;
}

/** Today's suggested session: the exercise in motion beside what to do and how hard. */
export const TodaySession: React.FC<Props> = (p) => {
  const { isEs } = p;
  const lang = isEs ? 'es' : 'en';
  const reduced = useReducedMotion();
  const [picked, setPicked] = useState(0);
  const [stopped, setStopped] = useState(false);
  const idx = Math.min(picked, Math.max(0, p.exercises.length - 1));
  const current = p.exercises[idx];
  const plan = EFFORTS.find((e) => e.id === p.effort)!;
  const moving = !stopped && !reduced;
  const name = current ? exerciseDisplayName(current, lang) : '';
  const done = !!current && p.isDone(current);

  const mark = () => {
    if (!current || done) return;
    p.onMarkDone(current);
    const next = p.exercises.findIndex((e) => e.id !== current.id && !p.isDone(e));
    if (next >= 0) setPicked(next);
  };

  return (
    <section aria-labelledby="today-session" className="bg-card rounded-[32px] overflow-hidden grid lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className={`relative grid place-items-center min-h-72 lg:min-h-[29rem] lg:order-2 text-[#4A1B30] ${stage}`}>
        {current && (
          <>
            <div className="size-64 sm:size-80 lg:size-[23rem] max-lg:mb-14 max-lg:mt-2 lg:mb-10">
              <ExercisePicture key={current.id} exercise={current} alt={name} animated={moving} contain />
            </div>
            <button type="button" onClick={() => p.onInfo(current)} aria-label={`${isEs ? 'Ver cómo se hace' : 'See how to do'} ${name}`} className="absolute top-3.5 right-3.5 size-11 rounded-full bg-white grid place-items-center cursor-pointer">
              <Glyph name="info" />
            </button>
            {!reduced && (
              <button type="button" onClick={() => setStopped((v) => !v)} aria-label={stopped ? (isEs ? 'Reproducir el movimiento' : 'Play the movement') : (isEs ? 'Pausar el movimiento' : 'Pause the movement')} className="absolute bottom-3.5 right-3.5 size-11 rounded-full bg-white grid place-items-center cursor-pointer">
                <Glyph name={stopped ? 'play_arrow' : 'pause'} />
              </button>
            )}
            <p className="absolute left-5 right-20 bottom-4 text-sm text-[#4A1B30]">
              <span className="block text-lg font-semibold leading-tight tracking-tight">{name}</span>
              {plan.sets} {isEs ? 'series de' : 'sets of'} {plan.reps}, {formatTargetLocalized(current.target, lang).toLowerCase()}
            </p>
          </>
        )}
      </div>

      <div className="p-5 sm:p-8 flex flex-col justify-center gap-5 min-w-0">
        <div>
          <p className="text-sm font-semibold text-verde-ink">{p.eyebrow}</p>
          <h2 id="today-session" className="text-3xl lg:text-[2.375rem] font-semibold tracking-tight leading-tight text-foreground mt-1">{p.title}</h2>
          <p className="text-[15px] text-muted-foreground mt-1.5 max-w-prose">{p.description}</p>
          {p.note && <p className="text-sm text-muted-foreground mt-1">{p.note}</p>}
        </div>

        <div role="group" aria-label={isEs ? 'Intensidad de la sesión' : 'Session intensity'} className="grid grid-cols-3 gap-2">
          {EFFORTS.map((e) => {
            const on = p.effort === e.id;
            return (
              <button key={e.id} type="button" aria-pressed={on} onClick={() => { p.onEffort(e.id); setPicked(0); }} className={`flex flex-col items-center gap-0.5 py-3 px-1 rounded-3xl text-[15px] font-semibold text-foreground cursor-pointer transition-colors ${on ? `${TINT[e.tint].soft} ring-2 ring-inset ${TINT[e.tint].ring}` : 'bg-secondary hover:bg-segmented'}`}>
                <Glyph name={e.icon} className={`!text-[26px] ${TINT[e.tint].ink}`} />
                {isEs ? e.es : e.en}
                <span className="text-xs font-normal text-muted-foreground tabular-nums">{e.sets} × {e.reps}</span>
              </button>
            );
          })}
        </div>

        {p.loading ? (
          <div aria-hidden className="grid grid-cols-5 gap-2 max-w-lg">{[0, 1, 2, 3].map((i) => <span key={i} className="aspect-square rounded-[20px] bg-secondary animate-pulse" />)}</div>
        ) : p.exercises.length === 0 ? (
          <p className="text-sm text-muted-foreground">{isEs ? 'Tus preferencias excluyen todos los ejercicios de esta sesión. Cambia las palabras que evitas o elige otra intensidad.' : 'Your preferences exclude every exercise of this session. Change the words you avoid or pick another intensity.'}</p>
        ) : (
          <>
            <ol aria-label={isEs ? 'Ejercicios de la sesión' : 'Session exercises'} className="grid grid-cols-5 gap-2 max-w-lg">
              {p.exercises.map((ex, i) => {
                const label = exerciseDisplayName(ex, lang);
                const ok = p.isDone(ex);
                return (
                  <li key={ex.id}>
                    <button type="button" aria-current={i === idx ? 'step' : undefined} aria-label={ok ? `${label}, ${isEs ? 'hecho' : 'done'}` : label} onClick={() => setPicked(i)} className={`relative block w-full aspect-square rounded-[20px] cursor-pointer transition-shadow ${i === idx ? 'ring-[3px] ring-rosa ring-offset-[3px] ring-offset-card' : ''}`}>
                      <ExercisePicture exercise={ex} />
                      {ok && <span aria-hidden className="absolute inset-0 rounded-[inherit] grid place-items-center bg-[#4F6B3A]/65 text-white"><Glyph name="check" className="!text-2xl" /></span>}
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-foreground leading-snug">{name}</p>
                <p className="text-sm text-muted-foreground tabular-nums">{isEs ? `Ejercicio ${idx + 1} de ${p.exercises.length}` : `Exercise ${idx + 1} of ${p.exercises.length}`}</p>
              </div>
              <button type="button" aria-pressed={done} onClick={mark} className={`shrink-0 inline-flex items-center gap-1.5 min-h-11 pl-3 pr-4 rounded-full text-sm font-semibold ${done ? `bg-verde ${onSolid} cursor-default` : 'bg-secondary text-foreground hover:bg-segmented cursor-pointer'}`}>
                <Glyph name="check" className="!text-lg" />
                {done ? (isEs ? 'Hecho' : 'Done') : (isEs ? 'Ya lo hice' : 'I did it')}
              </button>
            </div>
          </>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={p.onStart} disabled={p.loading || p.exercises.length === 0} className={`${primaryBtn} basis-full min-h-[3.25rem] !text-base`}>
            <Glyph name="play_arrow" />
            {isEs ? 'Comenzar' : 'Start'}{p.loading || p.exercises.length === 0 ? '' : `, ${p.minutes} min`}
          </button>
          <button type="button" onClick={p.onToggleShort} aria-pressed={p.shortMode} className={`${softBtn} flex-1 !px-3 ${p.shortMode ? '!bg-rosa-soft !text-vino' : ''}`}>
            <Glyph name="schedule" className="!text-lg" />
            {p.shortMode ? (isEs ? 'Duración normal' : 'Full length') : (isEs ? 'Tengo menos tiempo' : 'Less time')}
          </button>
          <button type="button" onClick={p.onSwap} className={`${softBtn} flex-1 !px-3`}>
            <Glyph name="swap_horiz" className="!text-lg" />
            {isEs ? 'Cambiar' : 'Swap'}
          </button>
        </div>
      </div>
    </section>
  );
};
