export type DeleteCategoryId =
  | 'daily_logs'
  | 'symptoms_skin'
  | 'habits'
  | 'workouts'
  | 'cycle_signs'
  | 'meals'
  | 'labs'
  | 'medications'
  | 'wellbeing';

export interface DeleteCategorySpec {
  id: DeleteCategoryId;
  es: string;
  en: string;
  /** Remote Supabase tables cleared by this category. */
  remoteTables: Array<{ table: string; dateColumn: string | null }>;
  /** Local Dexie store name when the category has an offline queue. */
  dexieStore?: 'dailyLogs' | 'habitLogs' | 'pcosEntries' | 'workoutLogs' | 'cycleSigns';
}

export const SELECTIVE_DELETE_CATEGORIES: DeleteCategorySpec[] = [
  {
    id: 'daily_logs',
    es: 'Registro diario (ánimo, energía, sueño, notas)',
    en: 'Daily logs (mood, energy, sleep, notes)',
    remoteTables: [{ table: 'daily_logs', dateColumn: 'date' }],
    dexieStore: 'dailyLogs',
  },
  {
    id: 'symptoms_skin',
    es: 'Síntomas y registros de piel',
    en: 'Symptoms and skin logs',
    remoteTables: [
      { table: 'pcos_symptoms', dateColumn: 'date' },
      { table: 'self_care_entries', dateColumn: 'date' },
    ],
    dexieStore: 'pcosEntries',
  },
  {
    id: 'habits',
    es: 'Registros de hábitos',
    en: 'Habit logs',
    remoteTables: [{ table: 'habit_logs', dateColumn: 'date' }],
    dexieStore: 'habitLogs',
  },
  {
    id: 'workouts',
    es: 'Entrenamientos registrados',
    en: 'Workout logs',
    remoteTables: [{ table: 'workout_logs', dateColumn: 'date' }],
    dexieStore: 'workoutLogs',
  },
  {
    id: 'cycle_signs',
    es: 'Signos del ciclo y actividad íntima',
    en: 'Cycle signs and intimate activity',
    remoteTables: [{ table: 'cycle_signs', dateColumn: 'date' }],
    dexieStore: 'cycleSigns',
  },
  {
    id: 'meals',
    es: 'Análisis de comidas',
    en: 'Meal analyses',
    remoteTables: [{ table: 'meal_analyses', dateColumn: 'created_at' }],
  },
  {
    id: 'labs',
    es: 'Resultados de laboratorio',
    en: 'Lab results',
    remoteTables: [{ table: 'lab_results', dateColumn: 'measured_at' }],
  },
  {
    id: 'medications',
    es: 'Tomas y efectos de medicación',
    en: 'Medication logs and side effects',
    remoteTables: [
      { table: 'medication_logs', dateColumn: 'date' },
      { table: 'medication_side_effects', dateColumn: 'date' },
    ],
  },
  {
    id: 'wellbeing',
    es: 'Chequeos de bienestar',
    en: 'Wellbeing check-ins',
    remoteTables: [{ table: 'wellbeing_checks', dateColumn: 'created_at' }],
  },
];

export type DateRangePreset = 'all' | '30' | '90' | 'custom';

export interface DateRangeBounds {
  from: string | null;
  to: string | null;
}

export function computeDateBounds(
  preset: DateRangePreset,
  customFrom: string,
  customTo: string,
  today: Date = new Date(),
): DateRangeBounds {
  if (preset === 'all') return { from: null, to: null };
  if (preset === 'custom') {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(customFrom) ? customFrom : null;
    const to = /^\d{4}-\d{2}-\d{2}$/.test(customTo) ? customTo : null;
    return { from, to };
  }
  const days = preset === '30' ? 30 : 90;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: fmt(start), to: fmt(today) };
}

export function isDateInBounds(dateIso: string, bounds: DateRangeBounds): boolean {
  const day = dateIso.slice(0, 10);
  if (bounds.from && day < bounds.from) return false;
  if (bounds.to && day > bounds.to) return false;
  return true;
}
