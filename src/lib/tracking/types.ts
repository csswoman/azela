import type { SymptomKey } from '@/lib/pmos/symptomCatalog';

export const TRACKING_TEMPLATE_IDS = [
  'acne',
  'fatigue',
  'bloating',
  'treatment',
  'menstrual_pain',
  'facial_hair',
  'hair_loss',
  'cravings',
  'rest',
  'mood',
  'metabolic_health',
  'irregular_bleeding',
  'custom',
] as const;

export type TrackingTemplateId = (typeof TRACKING_TEMPLATE_IDS)[number];

export type TrackingDurationUnit = 'days' | 'weeks' | 'cycles';

export type TrackingDataSource =
  | 'symptoms'
  | 'photos'
  | 'skincare'
  | 'energy'
  | 'sleep'
  | 'activity'
  | 'meals'
  | 'medications'
  | 'side_effects'
  | 'bleeding'
  | 'interference';

export type TrackingStatus = 'active' | 'completed' | 'archived';

export interface CustomTracking {
  id: string;
  templateId: TrackingTemplateId;
  title: string;
  symptomKeys: SymptomKey[];
  dataSources: TrackingDataSource[];
  durationValue: number;
  durationUnit: TrackingDurationUnit;
  /** ISO YYYY-MM-DD */
  startDate: string;
  status: TrackingStatus;
  createdAt: string;
  completedAt?: string;
  /** When true, only the core symptoms/sources are highlighted for quicker daily logging. */
  reducedLog?: boolean;
  /** Optional treatment change label (new medication, dose change, or method change). */
  changeKind?: 'start' | 'dose' | 'method';
}

export interface TrackingTemplate {
  id: Exclude<TrackingTemplateId, 'custom'>;
  title: { es: string; en: string };
  description: { es: string; en: string };
  defaultDurationValue: number;
  defaultDurationUnit: TrackingDurationUnit;
  symptomKeys: SymptomKey[];
  dataSources: TrackingDataSource[];
  icon: string;
}

export const DATA_SOURCE_LABELS: Record<TrackingDataSource, { es: string; en: string }> = {
  symptoms: { es: 'Síntomas', en: 'Symptoms' },
  photos: { es: 'Fotografías', en: 'Photos' },
  skincare: { es: 'Rutina de piel', en: 'Skincare routine' },
  energy: { es: 'Energía', en: 'Energy' },
  sleep: { es: 'Sueño', en: 'Sleep' },
  activity: { es: 'Actividad', en: 'Activity' },
  meals: { es: 'Comidas registradas', en: 'Logged meals' },
  medications: { es: 'Tomas', en: 'Medication logs' },
  side_effects: { es: 'Efectos secundarios', en: 'Side effects' },
  bleeding: { es: 'Sangrado', en: 'Bleeding' },
  interference: { es: 'Interferencia diaria', en: 'Daily interference' },
};

export const DURATION_UNIT_LABELS: Record<
  TrackingDurationUnit,
  { singular: { es: string; en: string }; plural: { es: string; en: string } }
> = {
  days: { singular: { es: 'día', en: 'day' }, plural: { es: 'días', en: 'days' } },
  weeks: { singular: { es: 'semana', en: 'week' }, plural: { es: 'semanas', en: 'weeks' } },
  cycles: { singular: { es: 'ciclo', en: 'cycle' }, plural: { es: 'ciclos', en: 'cycles' } },
};

export const TRACKING_TEMPLATES: TrackingTemplate[] = [
  {
    id: 'acne',
    title: { es: 'Evolución del acné', en: 'Acne evolution' },
    description: {
      es: 'Observa cambios en la piel junto con tu rutina y tus fotos privadas.',
      en: 'Track skin changes alongside your routine and private photos.',
    },
    defaultDurationValue: 8,
    defaultDurationUnit: 'weeks',
    symptomKeys: ['acne', 'oily_skin', 'skin_irritation', 'post_acne_marks'],
    dataSources: ['symptoms', 'photos', 'skincare'],
    icon: 'face_retouching_natural',
  },
  {
    id: 'fatigue',
    title: { es: 'Cansancio frecuente', en: 'Frequent fatigue' },
    description: {
      es: 'Relaciona energía, descanso y actividad durante unos días.',
      en: 'Review energy, sleep, and activity over a set window.',
    },
    defaultDurationValue: 14,
    defaultDurationUnit: 'days',
    symptomKeys: ['fatigue', 'sleep_difficulty', 'brain_fog'],
    dataSources: ['symptoms', 'energy', 'sleep', 'activity'],
    icon: 'bolt',
  },
  {
    id: 'bloating',
    title: { es: 'Hinchazón', en: 'Bloating' },
    description: {
      es: 'Observa síntomas digestivos junto con tus comidas registradas.',
      en: 'Observe digestive symptoms alongside your logged meals.',
    },
    defaultDurationValue: 21,
    defaultDurationUnit: 'days',
    symptomKeys: ['bloating', 'constipation', 'diarrhea', 'cravings'],
    dataSources: ['symptoms', 'meals'],
    icon: 'restaurant',
  },
  {
    id: 'treatment',
    title: { es: 'Tratamiento, dosis o método', en: 'Treatment, dose or method' },
    description: {
      es: 'Reúne tomas y efectos secundarios tras iniciar un tratamiento o cambiar dosis o método.',
      en: 'Gather intakes and side effects after starting a treatment or changing dose or method.',
    },
    defaultDurationValue: 30,
    defaultDurationUnit: 'days',
    symptomKeys: ['bloating', 'headache', 'fatigue', 'mood_swings'],
    dataSources: ['symptoms', 'medications', 'side_effects'],
    icon: 'medication',
  },
  {
    id: 'menstrual_pain',
    title: { es: 'Dolor menstrual', en: 'Menstrual pain' },
    description: {
      es: 'Observa dolor, sangrado e interferencia diaria a lo largo de varios ciclos.',
      en: 'Track pain, bleeding, and daily interference across cycles.',
    },
    defaultDurationValue: 3,
    defaultDurationUnit: 'cycles',
    symptomKeys: ['cramps', 'pelvic_pain', 'headache'],
    dataSources: ['symptoms', 'bleeding', 'interference'],
    icon: 'water_drop',
  },
  {
    id: 'facial_hair',
    title: { es: 'Vello facial', en: 'Facial hair' },
    description: {
      es: 'Observa cambios en el vello facial con fotos privadas opcionales a tu ritmo.',
      en: 'Observe facial hair changes with optional private photos at your own pace.',
    },
    defaultDurationValue: 8,
    defaultDurationUnit: 'weeks',
    symptomKeys: ['hirsutism'],
    dataSources: ['symptoms', 'photos'],
    icon: 'face',
  },
  {
    id: 'hair_loss',
    title: { es: 'Caída del cabello', en: 'Hair loss' },
    description: {
      es: 'Sigue la densidad y evolución del cabello con fotos privadas opcionales.',
      en: 'Follow hair shedding and evolution with optional private photos.',
    },
    defaultDurationValue: 12,
    defaultDurationUnit: 'weeks',
    symptomKeys: ['hair_loss'],
    dataSources: ['symptoms', 'photos'],
    icon: 'spa',
  },
  {
    id: 'cravings',
    title: { es: 'Antojos', en: 'Cravings' },
    description: {
      es: 'Observa cuándo aparecen antojos junto con comidas y descanso.',
      en: 'Notice when cravings appear alongside meals and rest.',
    },
    defaultDurationValue: 14,
    defaultDurationUnit: 'days',
    symptomKeys: ['cravings', 'bloating', 'fatigue'],
    dataSources: ['symptoms', 'meals', 'sleep'],
    icon: 'cookie',
  },
  {
    id: 'rest',
    title: { es: 'Descanso', en: 'Rest' },
    description: {
      es: 'Sigue la calidad del sueño y cómo acompaña tu energía diaria.',
      en: 'Follow sleep quality alongside your daily energy.',
    },
    defaultDurationValue: 21,
    defaultDurationUnit: 'days',
    symptomKeys: ['sleep_difficulty', 'fatigue', 'brain_fog'],
    dataSources: ['symptoms', 'sleep', 'energy'],
    icon: 'bedtime',
  },
  {
    id: 'mood',
    title: { es: 'Ánimo', en: 'Mood' },
    description: {
      es: 'Registra cambios de ánimo, ansiedad o baja energía sin puntuaciones.',
      en: 'Log mood shifts, anxiety, or low energy without scores.',
    },
    defaultDurationValue: 28,
    defaultDurationUnit: 'days',
    symptomKeys: ['mood_swings', 'low_mood', 'anxiety'],
    dataSources: ['symptoms', 'sleep', 'energy'],
    icon: 'mood',
  },
  {
    id: 'metabolic_health',
    title: { es: 'Salud metabólica', en: 'Metabolic health' },
    description: {
      es: 'Reúne energía, antojos, comidas, actividad y tomas para preparar consulta.',
      en: 'Gather energy, cravings, meals, activity, and intakes to prepare for a visit.',
    },
    defaultDurationValue: 90,
    defaultDurationUnit: 'days',
    symptomKeys: ['cravings', 'fatigue', 'bloating'],
    dataSources: ['symptoms', 'meals', 'activity', 'medications'],
    icon: 'monitor_heart',
  },
  {
    id: 'irregular_bleeding',
    title: { es: 'Sangrados irregulares', en: 'Irregular bleeding' },
    description: {
      es: 'Registra manchados, fechas de sangrado y molestias asociadas entre ciclos.',
      en: 'Log spotting, bleeding dates, and associated discomfort between cycles.',
    },
    defaultDurationValue: 3,
    defaultDurationUnit: 'cycles',
    symptomKeys: ['cramps', 'pelvic_pain'],
    dataSources: ['bleeding', 'symptoms', 'medications'],
    icon: 'calendar_month',
  },
];

export const ALL_DATA_SOURCES: TrackingDataSource[] = [
  'symptoms',
  'photos',
  'skincare',
  'energy',
  'sleep',
  'activity',
  'meals',
  'medications',
  'side_effects',
  'bleeding',
  'interference',
];

export function formatDuration(value: number, unit: TrackingDurationUnit, lang: 'es' | 'en'): string {
  const labels = DURATION_UNIT_LABELS[unit];
  return `${value} ${value === 1 ? labels.singular[lang] : labels.plural[lang]}`;
}

export function sanitizeTrackingList(raw: unknown): CustomTracking[] {
  if (!Array.isArray(raw)) return [];
  const validUnits = new Set<string>(['days', 'weeks', 'cycles']);
  const validStatuses = new Set<string>(['active', 'completed', 'archived']);
  const validTemplates = new Set<string>(TRACKING_TEMPLATE_IDS);
  const validChangeKinds = new Set<string>(['start', 'dose', 'method']);
  const validSources = new Set<string>(ALL_DATA_SOURCES);
  const out: CustomTracking[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.id !== 'string' || !o.id) continue;
    if (typeof o.title !== 'string' || !o.title.trim()) continue;
    if (typeof o.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.startDate)) continue;
    const durationValue =
      typeof o.durationValue === 'number' && Number.isFinite(o.durationValue)
        ? Math.max(1, Math.min(365, Math.round(o.durationValue)))
        : 14;
    const durationUnit = validUnits.has(String(o.durationUnit))
      ? (o.durationUnit as TrackingDurationUnit)
      : 'days';
    const status = validStatuses.has(String(o.status)) ? (o.status as TrackingStatus) : 'active';
    const templateId = validTemplates.has(String(o.templateId))
      ? (o.templateId as TrackingTemplateId)
      : 'custom';
    const symptomKeys = Array.isArray(o.symptomKeys)
      ? o.symptomKeys.filter((k): k is SymptomKey => typeof k === 'string')
      : [];
    const dataSources: TrackingDataSource[] = Array.isArray(o.dataSources)
      ? o.dataSources.filter((s): s is TrackingDataSource => typeof s === 'string' && validSources.has(s))
      : ['symptoms'];
    out.push({
      id: o.id,
      templateId,
      title: o.title.trim().slice(0, 80),
      symptomKeys: Array.from(new Set(symptomKeys)),
      dataSources: dataSources.length > 0 ? Array.from(new Set(dataSources)) : ['symptoms'],
      durationValue,
      durationUnit,
      startDate: o.startDate,
      status,
      createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date().toISOString(),
      completedAt: typeof o.completedAt === 'string' ? o.completedAt : undefined,
      reducedLog: typeof o.reducedLog === 'boolean' ? o.reducedLog : undefined,
      changeKind: validChangeKinds.has(String(o.changeKind))
        ? (o.changeKind as CustomTracking['changeKind'])
        : undefined,
    });
  }
  return out;
}
