import React from 'react';
import { Mood } from '@/types';
import { focusRing, MoodFace } from './logVisuals';

interface MoodSelectorProps {
  selectedMood: Mood | null;
  onMoodSelect: (mood: Mood | null) => void;
  lang?: 'es' | 'en';
  isToday?: boolean;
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

const MOODS = [Mood.ROUGH, Mood.DOWN, Mood.OKAY, Mood.GOOD, Mood.GREAT] as const;

/** Five faces. They stay as outlines; only the chosen one grows and takes its color. */
export const MoodSelector: React.FC<MoodSelectorProps> = ({ selectedMood, onMoodSelect, lang = 'en', isToday = true, statusSlot }) => {
  const es = lang === 'es';
  const chosen = selectedMood && MOOD_LABELS[lang][selectedMood].toLowerCase();
  const title = chosen
    ? `${isToday ? (es ? 'Hoy' : 'Today') : (es ? 'Ese día' : 'That day')}: ${chosen}`
    : isToday ? (es ? '¿Cómo te sientes hoy?' : 'How are you feeling today?') : (es ? '¿Cómo te sentiste?' : 'How did you feel?');
  const hint = chosen
    ? (es ? 'Toca otra carita para cambiarla, o la misma para quitarla.' : 'Tap another face to change it, or the same one to clear it.')
    : (es ? 'Toca una carita. Puedes cambiarla después.' : 'Tap a face. You can change it later.');

  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5">
          <h2 id="log-mood-title" aria-live="polite" className="text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] text-foreground sm:text-[30px]">{title}</h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        {statusSlot}
      </div>
      <div role="group" aria-label={es ? 'Ánimo' : 'Mood'} className="grid grid-cols-5">
        {MOODS.map((mood) => {
          const active = selectedMood === mood;
          return (
            <button key={mood} type="button" aria-pressed={active} onClick={() => onMoodSelect(active ? null : mood)}
              className={`flex cursor-pointer flex-col items-center justify-end gap-2 rounded-2xl py-1 ${focusRing} ${active ? 'text-vino' : 'text-muted-foreground hover:text-foreground'}`}>
              <span className="grid h-[58px] items-end sm:h-[62px]">
                <MoodFace mood={mood} filled={active} className={`transition-[width,height] duration-200 motion-reduce:transition-none ${active ? 'size-[58px] sm:size-[62px]' : 'size-11 sm:size-12'}`} />
              </span>
              <span className={`text-[13px] leading-tight tracking-[-0.01em] sm:text-sm ${active ? 'font-semibold' : 'font-medium text-foreground'}`}>{MOOD_LABELS[lang][mood]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
