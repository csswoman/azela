import type { Habit } from '@/types';
import type { Tone } from './ui';

export const HABIT_LOOK: Record<Habit['type'], { icon: string; tone: Tone }> = {
  water: { icon: 'water_drop', tone: 'agua' },
  sleep: { icon: 'bedtime', tone: 'lila' },
  mindfulness: { icon: 'plant', tone: 'verde' },
  custom: { icon: 'star', tone: 'rosa' },
};

export const HABIT_WORDS = {
  es: { names: { water: 'Agua', sleep: 'Sueño', mindfulness: 'Mindfulness' }, units: { glasses: 'vasos', hours: 'h', minutes: 'min', times: 'veces' } },
  en: { names: { water: 'Water', sleep: 'Sleep', mindfulness: 'Mindfulness' }, units: { glasses: 'glasses', hours: 'h', minutes: 'min', times: 'times' } },
} as const;

/** Built-in habits are stored with an English name; they are shown in the person's language. */
export const habitName = (habit: Pick<Habit, 'type' | 'name'>, lang: 'es' | 'en') =>
  habit.type === 'custom' ? habit.name : HABIT_WORDS[lang].names[habit.type];
