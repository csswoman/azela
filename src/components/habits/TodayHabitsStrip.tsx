'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { qualitativeHabitStatus } from '@/features/dashboard/todaySummary';
import { evaluateHabitOnDate, resolveTrackingMode, type DerivedActivitySources } from '@/lib/habits/habits';
import { routineHabitTime } from '@/lib/skincare/skincare';
import type { useHabits } from '@/hooks/useHabits';
import type { Habit } from '@/types';

type Lang = 'es' | 'en';
type Habits = ReturnType<typeof useHabits>;

const card = 'rounded-[28px] bg-card border border-border';

const HABIT_LOOK: Record<Habit['type'], { icon: string; tone: string }> = {
  water: { icon: 'water_drop', tone: 'text-agua-ink' },
  sleep: { icon: 'bedtime', tone: 'text-lila-ink' },
  mindfulness: { icon: 'plant', tone: 'text-verde-ink' },
  custom: { icon: 'star', tone: 'text-vino' },
};

const STANDARD = {
  es: { names: { water: 'Agua', sleep: 'Sueño', mindfulness: 'Mindfulness' }, units: { glasses: 'vasos', hours: 'h', minutes: 'min', times: 'veces' } },
  en: { names: { water: 'Water', sleep: 'Sleep', mindfulness: 'Mindfulness' }, units: { glasses: 'glasses', hours: 'h', minutes: 'min', times: 'times' } },
} as const;

const STATUS_LABEL = {
  es: { pending: 'Pendiente', partial: 'Parcial', done: 'Hecho', skipped: 'Omitido', rest: 'Descanso', unlogged: 'Sin registro' },
  en: { pending: 'Pending', partial: 'Partial', done: 'Done', skipped: 'Skipped', rest: 'Rest', unlogged: 'Not logged' },
} as const;

export default function TodayHabitsStrip({
  lang,
  habits,
  derivedSources,
  onEditHabit,
}: {
  lang: Lang;
  habits: Habits;
  derivedSources?: DerivedActivitySources;
  onEditHabit?: (habit: Habit) => void;
}) {
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const { habits: list, loading, weekLogs, today, logHabit } = habits;
  const evaluated = list.map((h) => ({
    habit: h,
    ev: evaluateHabitOnDate(h, today, weekLogs, derivedSources, today),
  }));
  const done = evaluated.filter((x) => x.ev.completed).length;
  const pct = list.length ? done / list.length : 0;
  const dateLabel = new Date(`${today}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const r = 30;

  return (
    <section className={`${card} p-4 sm:p-5 flex flex-col gap-4`} aria-label={es ? 'Hábitos de hoy' : 'Today’s habits'}>
      <div className="flex items-center gap-4">
        <div className="relative size-[64px] shrink-0">
          <svg viewBox="0 0 72 72" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="36" cy="36" r={r} fill="none" strokeWidth="6" className="stroke-rosa-soft" />
            <circle
              cx="36"
              cy="36"
              r={r}
              fill="none"
              strokeWidth="6"
              strokeLinecap="round"
              className="stroke-rosa transition-[stroke-dashoffset] duration-500"
              strokeDasharray={2 * Math.PI * r}
              strokeDashoffset={2 * Math.PI * r * (1 - pct)}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-base font-bold tabular-nums text-foreground">
            {loading ? '…' : hideNumbers ? <Icon name={list.length > 0 && done === list.length ? 'check' : 'eco'} size={22} className="text-rosa" /> : `${done}/${list.length}`}
          </span>
        </div>
        <div>
          <p className="text-lg font-semibold text-foreground">{es ? 'Hoy' : 'Today'}</p>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{dateLabel}</p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2].map((i) => <div key={i} className="h-[84px] rounded-3xl bg-muted animate-pulse" />)}
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          {es ? 'No tienes hábitos activos. Añade uno cuando quieras.' : 'No active habits yet. Add one whenever you like.'}
        </p>
      ) : (
        <ul className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {evaluated.map(({ habit: h, ev }) => {
            const mode = resolveTrackingMode(h);
            const value = ev.value;
            const goal = ev.goal || 1;
            const complete = ev.completed;
            const routine = routineHabitTime(h.name);
            const defaultLook = routine
              ? { icon: routine === 'morning' ? 'wb_sunny' : 'nightlight', tone: routine === 'morning' ? 'text-rosa' : 'text-vino' }
              : HABIT_LOOK[h.type];
            const iconName = h.icon || defaultLook.icon;
            const name = routine
              ? (es ? (routine === 'morning' ? 'Rutina de mañana' : 'Rutina de noche') : (routine === 'morning' ? 'Morning routine' : 'Evening routine'))
              : h.type !== 'custom'
                ? STANDARD[lang].names[h.type]
                : h.name;
            const unit = STANDARD[lang].units[h.unit as keyof (typeof STANDARD)['es']['units']] ?? h.unit ?? '';
            const toggle = mode === 'boolean' || mode === 'avoid' || mode === 'routine' || goal <= 1;
            const isDerived = ev.source === 'derived';

            const sub = ev.status === 'rest' || ev.status === 'skipped'
              ? STATUS_LABEL[lang][ev.status]
              : mode === 'weekly' && ev.weeklyTarget
                ? (hideNumbers
                  ? STATUS_LABEL[lang][ev.status]
                  : `${ev.weeklyDoneDays ?? 0}/${ev.weeklyTarget} ${es ? 'días/sem' : 'd/wk'}`)
                : toggle
                  ? STATUS_LABEL[lang][ev.status]
                  : hideNumbers
                    ? qualitativeHabitStatus(value, goal, lang)
                    : `${value} / ${goal} ${unit}`;

            const act = () => {
              if (isDerived) return;
              if (toggle) {
                return logHabit(h.id, complete ? 0 : 1, !complete, { status: complete ? 'pending' : 'done' });
              }
              const next = value + 1;
              return logHabit(h.id, next, next >= goal, { status: next >= goal ? 'done' : 'partial' });
            };

            return (
              <li
                key={h.id}
                className={`flex items-center gap-2 rounded-3xl p-3 pl-4 min-h-[84px] min-w-0 transition-colors ${complete ? 'bg-rosa-soft' : 'bg-muted'}`}
              >
                <Icon name={iconName} size={22} className={`${defaultLook.tone} shrink-0`} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground leading-tight truncate">{name}</p>
                    {onEditHabit && (
                      <button
                        type="button"
                        onClick={() => onEditHabit(h)}
                        aria-label={`${es ? 'Editar' : 'Edit'} ${name}`}
                        className="size-6 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-card/70"
                      >
                        <Icon name="edit" size={13} />
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground tabular-nums truncate">
                    {sub}
                    {isDerived ? ` · ${es ? 'auto' : 'auto'}` : ''}
                  </p>
                </div>
                {!isDerived && !toggle && value > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, value - 1);
                      void logHabit(h.id, next, next >= goal, { status: next >= goal ? 'done' : next > 0 ? 'partial' : 'pending' });
                    }}
                    aria-label={hideNumbers ? `${name}: ${es ? 'quitar' : 'remove'}` : `${name}: -1`}
                    className="size-10 shrink-0 rounded-full flex items-center justify-center bg-card text-muted-foreground hover:text-foreground hover:bg-segmented transition-colors cursor-pointer"
                  >
                    <Icon name="remove" size={18} />
                  </button>
                )}
                {!isDerived && (
                  <button
                    type="button"
                    onClick={() => void act()}
                    aria-label={toggle
                      ? `${name}: ${complete ? (es ? 'marcar pendiente' : 'mark pending') : (es ? 'marcar hecha' : 'mark done')}`
                      : hideNumbers
                        ? `${name}: ${es ? 'sumar' : 'add'}`
                        : `${name}: +1`}
                    aria-pressed={toggle ? complete : undefined}
                    className={`size-11 shrink-0 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${toggle && complete ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-segmented'}`}
                  >
                    <Icon name={toggle ? (complete ? 'check' : 'radio_button_unchecked') : 'add'} size={20} weight={toggle && complete ? 'bold' : 'regular'} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
