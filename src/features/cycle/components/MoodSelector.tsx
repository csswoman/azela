import React from 'react';
import { Mood } from '@/types';

interface MoodSelectorProps {
  selectedMood: Mood | null;
  onMoodSelect: (mood: Mood | null) => void;
  lang?: 'es' | 'en';
  statusSlot?: React.ReactNode;
}

export const MOOD_LABELS: Record<'es' | 'en', Record<Mood, string>> = {
  es: {
    [Mood.ROUGH]: 'Difícil',
    [Mood.DOWN]: 'Baja',
    [Mood.OKAY]: 'Normal',
    [Mood.GOOD]: 'Bien',
    [Mood.GREAT]: 'Muy bien',
  },
  en: {
    [Mood.ROUGH]: 'Rough',
    [Mood.DOWN]: 'Down',
    [Mood.OKAY]: 'Okay',
    [Mood.GOOD]: 'Good',
    [Mood.GREAT]: 'Great',
  },
};

const MOOD_OPTIONS = [
  { type: Mood.ROUGH, icon: 'sentiment_very_dissatisfied' },
  { type: Mood.DOWN, icon: 'sentiment_dissatisfied' },
  { type: Mood.OKAY, icon: 'sentiment_neutral' },
  { type: Mood.GOOD, icon: 'sentiment_satisfied' },
  { type: Mood.GREAT, icon: 'sentiment_very_satisfied' },
] as const;

/** Mood picker rendered as five soft tiles inside the daily check-in card. */
export const MoodSelector: React.FC<MoodSelectorProps> = ({ selectedMood, onMoodSelect, lang = 'en', statusSlot }) => {
  const es = lang === 'es';
  const title = es ? '¿Cómo te sientes hoy?' : 'How are you feeling today?';
  const hint = es ? 'Toca una opción; puedes cambiarla después' : 'Tap an option; you can change it later';

  return (
    <section className="flex flex-col gap-4" aria-labelledby="log-mood-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="log-mood-title" className="text-lg font-semibold text-foreground tracking-[-0.015em]">
            {title}
          </h2>
          <span className="text-xs text-text-tertiary">{hint}</span>
        </div>
        {statusSlot}
      </div>
      <div role="group" aria-labelledby="log-mood-title" className="grid grid-cols-5 gap-2 sm:gap-3">
        {MOOD_OPTIONS.map((option) => {
          const active = selectedMood === option.type;
          const label = MOOD_LABELS[lang][option.type];
          return (
            <button
              key={option.type}
              type="button"
              aria-pressed={active}
              onClick={() => onMoodSelect(active ? null : option.type)}
              className={`min-h-[76px] sm:min-h-[82px] rounded-2xl border-[1.5px] flex flex-col items-center justify-center gap-1.5 px-1.5 sm:px-3 py-3 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                active
                  ? 'bg-rosa-soft border-rosa text-vino'
                  : 'bg-muted border-transparent text-foreground hover:bg-segmented'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[24px] leading-none ${
                  active ? 'text-rosa' : 'text-foreground/80'
                }`}
                aria-hidden="true"
              >
                {option.icon}
              </span>
              <span
                className={`text-xs sm:text-sm leading-tight text-center ${
                  active ? 'font-semibold text-vino' : 'font-medium text-foreground'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
