'use client';

import React, { useId, useState } from 'react';
import type { BodyProfile } from '@/hooks/useBodyProfile';
import { FOCUS_HABITS, type FocusHabitKey } from '@/lib/body/goals';
import { Icon } from '@/components/ui/Icon';
import { toneVars, type Tone } from '@/features/skincare/ui';

const TONE: Record<FocusHabitKey, Tone> = {
  eat_better: 'verde', cravings: 'rosa', sleep: 'lila', movement: 'durazno', stress: 'lila', hydration: 'agua',
};

/** Habits the person wants to build. Touching one turns it on or off and tells why it helps. */
export const FocusHabitsCard: React.FC<{
  isEn: boolean; selected: string[]; saveProfile: (patch: Partial<BodyProfile>) => Promise<boolean>; className?: string;
}> = ({ isEn, selected, saveProfile, className = '' }) => {
  const id = useId();
  const lang = isEn ? 'en' : 'es';
  const [last, setLast] = useState<FocusHabitKey | null>(null);
  const [failed, setFailed] = useState(false);
  const why = FOCUS_HABITS.find((h) => h.key === last)?.why[lang];

  const toggle = async (key: FocusHabitKey) => {
    setLast(key);
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
    setFailed(!(await saveProfile({ focusHabits: next })));
  };

  return (
    <section aria-labelledby={id} className={`rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-4 ${className}`}>
      <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground">{isEn ? 'Habits I want to build' : 'Hábitos que quiero construir'}</h2>
      <div role="group" aria-labelledby={id} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {FOCUS_HABITS.map((h) => {
          const on = selected.includes(h.key);
          return (
            <button
              key={h.key}
              type="button"
              aria-pressed={on}
              title={h.why[lang]}
              onClick={() => void toggle(h.key)}
              style={toneVars(TONE[h.key])}
              className={`flex min-h-28 flex-col justify-between gap-3 rounded-2xl p-3.5 text-left text-sm font-semibold leading-tight transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? `bg-[var(--c)] ${TONE[h.key] === 'lila' ? 'text-white dark:text-[#2A1A22]' : 'text-[#2A1A22]'}` : 'bg-secondary text-muted-foreground hover:bg-[var(--c1)]'}`}
            >
              <span className="flex items-start justify-between"><Icon name={h.icon} size={28} />{on && <Icon name="check" size={18} weight="bold" />}</span>
              {h.label[lang]}
            </button>
          );
        })}
      </div>
      <p role="status" className={`min-h-[3.75rem] text-sm text-pretty ${failed ? 'text-destructive' : 'text-muted-foreground'}`}>
        {failed
          ? isEn ? 'Could not save your choice. Try again.' : 'No se pudo guardar tu elección. Inténtalo de nuevo.'
          : why ?? (isEn ? 'Touch a habit to choose it or remove it, and we tell you why it helps.' : 'Toca un hábito para elegirlo o quitarlo, y te contamos por qué ayuda.')}
      </p>
    </section>
  );
};
