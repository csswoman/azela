'use client';

import React from 'react';
import { Glyph, ProgressRing, TINT, card, linkBtn, onSolid, primaryBtn, roundBtn, type Tint } from './ui';

export type QuickActivity = 'walk' | 'bike' | 'yoga' | 'strength';
export const QUICK_ACTIVITIES: { id: QuickActivity; es: string; en: string; icon: string; tint: Tint }[] = [
  { id: 'walk', es: 'Caminata', en: 'Walk', icon: 'directions_walk', tint: 'verde' },
  { id: 'bike', es: 'Bici', en: 'Bike', icon: 'directions_bike', tint: 'agua' },
  { id: 'yoga', es: 'Yoga', en: 'Yoga', icon: 'self_improvement', tint: 'rosa' },
  { id: 'strength', es: 'Fuerza', en: 'Strength', icon: 'fitness_center', tint: 'lila' },
];

interface Props {
  isEs: boolean;
  activity: QuickActivity;
  minutes: number;
  saving: boolean;
  onActivity: (a: QuickActivity) => void;
  onMinutes: (m: number) => void;
  onSave: () => void;
  onDetail: () => void;
}

/** Logs a walk, a ride, yoga or strength in two taps. */
export const QuickLogCard: React.FC<Props> = ({ isEs, activity, minutes, saving, onActivity, onMinutes, onSave, onDetail }) => {
  const current = QUICK_ACTIVITIES.find((a) => a.id === activity)!;
  return (
    <section aria-labelledby="quick-title" className={`${card} flex flex-col justify-between gap-5 min-w-0`}>
      <h2 id="quick-title" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? '¿Ya te moviste hoy?' : 'Did you move today?'}</h2>
      <div role="group" aria-label={isEs ? 'Tipo de actividad' : 'Activity type'} className="grid grid-cols-4 gap-2">
        {QUICK_ACTIVITIES.map((a) => {
          const on = a.id === activity;
          return (
            <button key={a.id} type="button" aria-pressed={on} onClick={() => onActivity(a.id)} className={`flex flex-col items-center gap-1.5 py-3.5 px-0.5 rounded-3xl text-sm font-semibold cursor-pointer transition-colors ${on ? `${TINT[a.tint].solid} ${onSolid}` : `${TINT[a.tint].soft} ${TINT[a.tint].ink}`}`}>
              <Glyph name={a.icon} className="!text-[28px]" />
              {isEs ? a.es : a.en}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-center gap-4">
        <button type="button" aria-label={isEs ? '5 minutos menos' : '5 minutes less'} onClick={() => onMinutes(Math.max(5, minutes - 5))} className={roundBtn}><Glyph name="remove" /></button>
        <ProgressRing value={minutes} goal={60} stroke={TINT[current.tint].stroke} className="size-32">
          <span aria-live="polite" className="text-[2.625rem] font-semibold tracking-tighter tabular-nums">{minutes}</span>
          <span className="text-xs text-muted-foreground mt-1">{isEs ? 'minutos' : 'minutes'}</span>
        </ProgressRing>
        <button type="button" aria-label={isEs ? '5 minutos más' : '5 minutes more'} onClick={() => onMinutes(Math.min(300, minutes + 5))} className={roundBtn}><Glyph name="add" /></button>
      </div>
      <div className="flex flex-col items-center gap-1">
        <button type="button" onClick={onSave} disabled={saving} className={`${primaryBtn} w-full min-h-12`}>
          {saving ? (isEs ? 'Guardando…' : 'Saving…') : `${isEs ? 'Registrar' : 'Log'} ${(isEs ? current.es : current.en).toLowerCase()}`}
        </button>
        <button type="button" onClick={onDetail} className={linkBtn}>{isEs ? 'Añadir más detalle' : 'Add more detail'}</button>
      </div>
    </section>
  );
};
