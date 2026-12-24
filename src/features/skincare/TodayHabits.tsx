'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { qualitativeHabitStatus } from '@/features/dashboard/todaySummary';
import { evaluateHabitOnDate, resolveTrackingMode, type DerivedActivitySources } from '@/lib/habits/habits';
import { routineHabitTime, type RoutineTime } from '@/lib/skincare/skincare';
import type { useHabits } from '@/hooks/useHabits';
import type { Habit } from '@/types';
import type { QuickHabitLog } from './useQuickHabitLog';
import type { RoutineLog } from './useRoutineLog';
import { card, dashed, softBtn, title, toneVars, type Lang, type Tone } from './ui';

const LOOK: Record<Habit['type'], { icon: string; tone: Tone }> = {
  water: { icon: 'water_drop', tone: 'agua' },
  sleep: { icon: 'bedtime', tone: 'lila' },
  mindfulness: { icon: 'plant', tone: 'verde' },
  custom: { icon: 'star', tone: 'rosa' },
};

const STANDARD = {
  es: { names: { water: 'Agua', sleep: 'Sueño', mindfulness: 'Mindfulness' }, units: { glasses: 'vasos', hours: 'h', minutes: 'min', times: 'veces' } },
  en: { names: { water: 'Water', sleep: 'Sleep', mindfulness: 'Mindfulness' }, units: { glasses: 'glasses', hours: 'h', minutes: 'min', times: 'times' } },
} as const;

const STATUS_LABEL = {
  es: { pending: 'Pendiente', partial: 'A medias', done: 'Hecho', skipped: 'Omitido', rest: 'Descanso', unlogged: 'Sin registro' },
  en: { pending: 'Pending', partial: 'Partial', done: 'Done', skipped: 'Skipped', rest: 'Rest', unlogged: 'Not logged' },
} as const;

/** Today's habits as circles: tap to mark or add one. The ring shows how far a quantity has got. */
export default function TodayHabits({ lang, habits, quick, routines, derivedSources, onEdit, onAdd }: {
  lang: Lang; habits: ReturnType<typeof useHabits>; quick: QuickHabitLog; routines: Record<RoutineTime, RoutineLog>;
  derivedSources?: DerivedActivitySources; onEdit: (habit: Habit) => void; onAdd: () => void;
}) {
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const [editing, setEditing] = useState(false);
  const { habits: list, loading, today } = habits;

  const items = list.map((habit) => {
    const routine = [routines.morning, routines.evening].find((r) => r.habit?.id === habit.id);
    const ev = evaluateHabitOnDate(habit, today, quick.logs, derivedSources, today);
    // A routine is as done as its bottles on the shelf.
    return { habit, routine, ev: routine && ev.status !== 'rest' ? { ...ev, completed: routine.state === 'done', status: routine.state === 'none' ? 'pending' as const : routine.state } : ev };
  });
  const done = items.filter((x) => x.ev.completed).length;
  const summary = list.length === 0
    ? (es ? 'Añade uno cuando quieras.' : 'Add one whenever you like.')
    : editing
      ? (es ? 'Toca el hábito que quieras cambiar.' : 'Tap the habit you want to change.')
      : done === list.length
        ? (es ? 'Todos hechos por hoy.' : 'All done for today.')
        : `${hideNumbers ? '' : es ? `${done} de ${list.length} hechos. ` : `${done} of ${list.length} done. `}${es ? 'Pequeños pasos, sin rachas que castigan.' : 'Small steps, no streaks that punish.'}`;

  return (
    <section id="habits" className={`${card} scroll-mt-6 flex flex-col gap-5`} aria-labelledby="today-habits-title">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 id="today-habits-title" className={title}>{es ? 'Tus hábitos de hoy' : 'Today’s habits'}</h2>
            <InfoTooltip label={es ? 'Sobre tus hábitos' : 'About your habits'}>
              <p>{es ? 'Toca un hábito para marcarlo o sumar uno. Los que dicen «auto» se llenan solos con lo que registras en otras partes de Azela.' : 'Tap a habit to mark it or add one. Those that say “auto” fill in by themselves from what you log elsewhere in Azela.'}</p>
            </InfoTooltip>
          </div>
          <p className="text-sm text-muted-foreground">{loading ? (es ? 'Cargando…' : 'Loading…') : summary}</p>
        </div>
        {list.length > 0 && (
          <button type="button" aria-pressed={editing} aria-label={editing ? undefined : (es ? 'Editar hábitos' : 'Edit habits')} onClick={() => setEditing((v) => !v)} className={`${softBtn} max-sm:!px-3.5`}>
            {editing ? (es ? 'Listo' : 'Done') : <><Icon name="edit" size={18} /><span className="max-sm:hidden">{es ? 'Editar' : 'Edit'}</span></>}
          </button>
        )}
      </div>

      <ul className="grid grid-cols-3 gap-x-1.5 gap-y-5 sm:grid-cols-[repeat(auto-fit,minmax(116px,1fr))]">
        {loading ? [0, 1, 2].map((i) => <li key={i} className="mx-auto size-[76px] rounded-full bg-secondary animate-pulse" />) : items.map(({ habit: h, routine, ev }) => {
          const mode = resolveTrackingMode(h);
          const goal = ev.goal || 1;
          const { value, completed } = ev;
          const time = routine?.time ?? routineHabitTime(h.name);
          const look: { icon: string; tone: Tone } = time
            ? { icon: time === 'morning' ? 'wb_sunny' : 'nightlight', tone: time === 'morning' ? 'durazno' : 'lila' }
            : LOOK[h.type];
          const name = routineHabitTime(h.name)
            ? (time === 'morning' ? (es ? 'Rutina de mañana' : 'Morning routine') : (es ? 'Rutina de noche' : 'Evening routine'))
            : h.type !== 'custom' ? STANDARD[lang].names[h.type] : h.name;
          const unit = STANDARD[lang].units[h.unit as keyof (typeof STANDARD)['es']['units']] ?? h.unit ?? '';
          const toggle = Boolean(routine) || mode === 'boolean' || mode === 'avoid' || mode === 'routine' || goal <= 1;
          const derived = ev.source === 'derived';

          const sub = ev.status === 'rest' || ev.status === 'skipped'
            ? STATUS_LABEL[lang][ev.status]
            : mode === 'weekly' && ev.weeklyTarget
              ? (hideNumbers ? STATUS_LABEL[lang][ev.status] : `${ev.weeklyDoneDays ?? 0}/${ev.weeklyTarget} ${es ? 'días/sem' : 'd/wk'}`)
              : toggle
                ? STATUS_LABEL[lang][ev.status]
                : hideNumbers ? qualitativeHabitStatus(value, goal, lang) : `${value} ${es ? 'de' : 'of'} ${goal} ${unit}`;

          const add = (delta: 1 | -1) => {
            const next = Math.max(0, value + delta);
            void quick.log(h.id, today, next, next >= goal, { status: next >= goal ? 'done' : next > 0 ? 'partial' : 'pending' });
          };
          const act = () => {
            if (editing) onEdit(h);
            else if (routine) routine.toggleAll();
            else if (toggle) void quick.log(h.id, today, completed ? 0 : 1, !completed, { status: completed ? 'pending' : 'done' });
            else add(1);
          };
          const progress = completed ? 0 : routine ? (routine.state === 'partial' ? 0.5 : 0) : toggle ? 0 : Math.min(1, value / goal);
          const label = editing
            ? `${es ? 'Editar' : 'Edit'} ${name}`
            : derived
              ? `${name}: ${sub}`
              : toggle
                ? `${name}: ${completed ? (es ? 'marcar pendiente' : 'mark pending') : (es ? 'marcar hecho' : 'mark done')}`
                : hideNumbers ? `${name}: ${es ? 'sumar' : 'add'}` : `${name}: +1`;

          return (
            <li key={h.id} className="relative flex min-w-0 flex-col items-center text-center" style={toneVars(look.tone)}>
              <button type="button" onClick={act} disabled={derived && !editing} aria-label={label} aria-pressed={!editing && toggle ? completed : undefined}
                className={`relative mb-2.5 grid size-[76px] place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary enabled:cursor-pointer ${completed ? 'bg-[var(--c)] text-white dark:text-[#2A1A22]' : 'bg-[var(--c1)] text-[var(--ct)]'} ${ev.status === 'rest' ? 'opacity-60' : ''}`}>
                {progress > 0 && (
                  <svg viewBox="0 0 88 88" aria-hidden="true" className="absolute -inset-1.5 size-[88px] -rotate-90">
                    <circle cx="44" cy="44" r="41" fill="none" stroke="var(--c)" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray={`${progress * 100} 200`} className="transition-[stroke-dasharray] duration-300 motion-reduce:transition-none" />
                  </svg>
                )}
                <Icon name={h.icon || look.icon} size={30} />
                {(editing || completed) && (
                  <span className="absolute -right-1.5 -top-1 grid size-[30px] place-items-center rounded-full bg-foreground text-background">
                    <Icon name={editing ? 'edit' : 'check'} size={16} weight="bold" />
                  </span>
                )}
              </button>
              {!editing && !derived && !toggle && value > 0 && (
                <button type="button" onClick={() => add(-1)} aria-label={hideNumbers ? `${name}: ${es ? 'quitar' : 'remove'}` : `${name}: -1`}
                  className="absolute left-[calc(50%+16px)] top-[38px] grid size-11 place-items-center rounded-full cursor-pointer">
                  <span className="grid size-8 place-items-center rounded-full bg-foreground text-background"><Icon name="remove" size={16} weight="bold" /></span>
                </button>
              )}
              <span className="max-w-full text-[15px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{name}</span>
              <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">{sub}{derived ? ', auto' : ''}</span>
            </li>
          );
        })}
        <li className="flex flex-col items-center text-center">
          <button type="button" onClick={onAdd} aria-label={es ? 'Añadir hábito' : 'Add habit'} className={`mb-2.5 grid size-[76px] place-items-center rounded-full ${dashed}`}><Icon name="add" size={28} /></button>
          <span aria-hidden className="text-[15px] font-semibold leading-tight text-foreground">{es ? 'Añadir hábito' : 'Add habit'}</span>
        </li>
      </ul>
    </section>
  );
}
