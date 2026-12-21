import type { DailyLog, HabitLog } from '@/types';

export const plants = [
  [
    'Agua',
    'Water',
    'Margarita',
    'Daisy',
    '/dashboard',
    'Registra agua en tus hábitos.',
    'Log water in your habits.',
  ],
  ['Movimiento', 'Movement', 'Tulipán', 'Tulip', '/routines', 'Guarda un entrenamiento.', 'Save a workout.'],
  [
    'Descanso',
    'Rest',
    'Cerezo',
    'Cherry blossom',
    '/log',
    'Registra tu sueño o importa tus horas de descanso.',
    'Log or import your sleep.',
  ],
  [
    'Ánimo',
    'Mood',
    'Lavanda',
    'Lavender',
    '/log',
    'Anota cómo te sientes o registra una pausa de mindfulness.',
    'Log your mood or mindfulness.',
  ],
  [
    'Diario',
    'Journal',
    'Girasol',
    'Sunflower',
    '/log',
    'Completa un registro diario.',
    'Make a journal entry.',
  ],
  [
    'Cuidado',
    'Self-care',
    'Peonía',
    'Peony',
    '/skincare',
    'Añade un producto a tu rutina de piel.',
    'Add a product to your skin routine.',
  ],
  [
    'Seguimiento',
    'Tracking',
    'Orquídea',
    'Orchid',
    '/tracking',
    'Inicia o termina un seguimiento personal.',
    'Start or finish a personal tracking period.',
  ],
  [
    'Reflexión',
    'Reflection',
    'Magnolia',
    'Magnolia',
    '/trends#weekly-summary',
    'Revisa tu semana y marca aquí tu pausa de reflexión.',
    'Review your week and mark your reflection here.',
  ],
] as const;

export const palette = ['#fff8d8', '#f48164', '#ffa6bf', '#ad8ee0', '#ffbf36', '#ed5d87', '#d56ab6', '#fff1f4'];
export const indices = plants.map((_, i) => i);
export type Activity = {
  diary: DailyLog[];
  habits: Pick<HabitLog, 'date' | 'habit_id' | 'completed' | 'value'>[];
  types: Record<string, string>;
  workouts: string[];
  care: string[];
  tracking: string[];
  reflections: string[];
};

export function daysByPlant(data: Activity, from: string, to: string) {
  const days = plants.map(() => new Set<string>());
  function mark(index: number, date: string) {
    if (date >= from && date <= to) days[index].add(date);
  }
  for (const row of data.diary) {
    if (row.sleep_hours != null || row.sleep_quality) mark(2, row.date);
    if (row.mood) mark(3, row.date);
    if (
      !row.health_sleep_only &&
      (row.mood ||
        row.energy_level != null ||
        row.sleep_hours != null ||
        row.sleep_quality ||
        row.stress != null ||
        row.symptoms?.length ||
        row.notes?.trim() ||
        row.cravings?.length ||
        row.motivation != null)
    )
      mark(4, row.date);
  }
  for (const row of data.habits) {
    if (!row.completed && !(Number(row.value) > 0)) continue;
    const type = data.types[row.habit_id];
    if (type === 'water') mark(0, row.date);
    if (type === 'sleep') mark(2, row.date);
    if (type === 'mindfulness') mark(3, row.date);
  }
  data.workouts.forEach((d) => mark(1, d));
  data.care.forEach((d) => mark(5, d));
  data.tracking.forEach((d) => mark(6, d));
  data.reflections.forEach((d) => mark(7, d));
  return days;
}

export type Archive = Record<string, number[]>;
export function growth(archive: Archive, month: string, counts: number[]) {
  // Only cosmetic progress survives edits. Never retain raw records or dates of activity.
  const earned = counts.map((count, i) => Math.max(archive[month]?.[i] ?? 0, Math.min(count, 31)));
  const next = { ...archive, [month]: earned };
  const totals = indices.map((i) =>
    Object.entries(next).reduce((n, [key, values]) => (key <= month ? n + values[i] : n), 0),
  );
  const stages = totals.map((n) => (n >= 60 ? 5 : n >= 21 ? 4 : n >= 7 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0));
  return { next, stages, unlocked: totals.reduce((a, b) => a + b, 0) };
}

export function parseArchive(raw: unknown): Archive {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(
    Object.entries(raw).filter(
      ([key, values]) =>
        /^\d{4}-(0[1-9]|1[0-2])$/.test(key) &&
        Array.isArray(values) &&
        values.length === plants.length &&
        values.every((n) => Number.isInteger(n) && n >= 0 && n <= 31),
    ),
  );
}

export function shiftMonth(month: string, step: number) {
  const [year, m] = month.split('-').map(Number);
  const date = new Date(year, m - 1 + step, 1);
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0');
}
