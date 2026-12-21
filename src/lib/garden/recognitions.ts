/**
 * Optional, non-punitive recognitions for Mi jardín (Phase 7 · P3).
 * Celebrates learnings, visit preparation, self-care, rest and difficult-day logs.
 * Never penalizes breaks, never compares against other users, no streaks.
 */

export type RecognitionCategory =
  | 'learning'
  | 'visit_prep'
  | 'self_care'
  | 'rest'
  | 'difficult_day';

export interface GardenRecognitionSignals {
  /** Saved discoveries or reflections count. */
  learnings: number;
  /** Prepared doctor questions or visit notes count. */
  visitPreps: number;
  /** Self-care entries logged (e.g. skin routine, gentle care). */
  selfCareDays: number;
  /** Rest/sleep entries logged. */
  restDays: number;
  /** Entries or check-ins made during difficult days. */
  difficultDayLogs: number;
}

export interface GardenRecognition {
  id: RecognitionCategory;
  icon: string;
  earned: boolean;
  label: { es: string; en: string };
  description: { es: string; en: string };
}

export function evaluateGardenRecognitions(signals: GardenRecognitionSignals): GardenRecognition[] {
  return [
    {
      id: 'learning',
      icon: 'menu_book',
      earned: signals.learnings > 0,
      label: { es: 'Aprendizajes', en: 'Learnings' },
      description: {
        es: 'Guardaste un hallazgo o hiciste una pausa para entender tus cambios.',
        en: 'You saved a finding or paused to understand your patterns.',
      },
    },
    {
      id: 'visit_prep',
      icon: 'assignment',
      earned: signals.visitPreps > 0,
      label: { es: 'Consultas preparadas', en: 'Prepared visits' },
      description: {
        es: 'Anotaste preguntas o contexto útil para llevar a consulta.',
        en: 'You noted questions or useful context for an appointment.',
      },
    },
    {
      id: 'self_care',
      icon: 'spa',
      earned: signals.selfCareDays > 0,
      label: { es: 'Autocuidado', en: 'Self-care' },
      description: {
        es: 'Dedicaste un momento a tu cuidado personal a tu propio ritmo.',
        en: 'You took a moment for self-care at your own pace.',
      },
    },
    {
      id: 'rest',
      icon: 'bedtime',
      earned: signals.restDays > 0,
      label: { es: 'Descanso', en: 'Rest' },
      description: {
        es: 'Registraste tu descanso. Parar también forma parte de cuidarte.',
        en: 'You logged your rest. Pausing is part of caring for yourself.',
      },
    },
    {
      id: 'difficult_day',
      icon: 'favorite',
      earned: signals.difficultDayLogs > 0,
      label: { es: 'Días difíciles', en: 'Difficult days' },
      description: {
        es: 'Anotaste lo justo en un día exigente. Aquí no hay rachas que perder.',
        en: 'You logged just enough on a tough day. There are no streaks to lose here.',
      },
    },
  ];
}
