import type { ProductCategory, SkinProduct } from '@/lib/skincare/skincare';

/** One example cycle. Every landing graphic reads from it, so they all agree on a given day. */
export type SamplePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';
export const PHASES: { key: SamplePhase; from: number; to: number; color: string }[] = [
  { key: 'menstrual', from: 1, to: 5, color: 'var(--rosa)' },
  { key: 'follicular', from: 6, to: 13, color: 'var(--verde)' },
  { key: 'ovulation', from: 14, to: 16, color: 'var(--ovulation)' },
  { key: 'luteal', from: 17, to: 30, color: 'var(--durazno)' },
];
export const DAYS = 30;
export const TODAY = 21;
export const phaseOf = (day: number) => PHASES.find((p) => day <= p.to) ?? PHASES[PHASES.length - 1];

/** From 1 to 10, as the daily log records it. */
export const ENERGY = [3.2, 2.8, 3.4, 4.1, 4.6, 5.6, 6.1, 5.8, 6.7, 7.2, 7.0, 7.7, 8.1, 8.6, 8.4, 7.9, 7.5, 6.8, 7.0, 6.3, 5.7, 5.9, 5.1, 4.8, 5.2, 4.4, 4.0, 4.3, 3.6, 3.3];
export const SLEEP = [8, 8.5, 7.5, 7.5, 7, 7.5, 7, 7.5, 7, 7, 7.5, 7, 6.5, 7, 7, 6.5, 7, 7.5, 7, 6.5, 6.5, 7, 6, 6.5, 7, 6, 6, 6.5, 6, 7.5];

/** Intensity per day: 0 none, 1 mild, 2 medium, 3 strong. Names live in `landingContent`, in this order. */
export const SYMPTOM_DAYS = [
  '332100000000010000000000000112',
  '110000000000000011021222132333',
  '232110010000000000101121223232',
  '211000000000001100112011222321',
].map((days) => [...days].map(Number));

/** One recipe picture per day, from the app's own catalog. Names live in `landingContent`, in this order. */
export const PLATES = [
  'bowl-de-lentejas-y-aguacate',
  'salmon-al-horno-con-esparragos',
  'shakshuka-verde-con-huevos-pochados',
  'crema-de-zapallo-con-pollo-deshilachado',
  'bibimbap-saludable-con-carne-magra-y-verduras-salteadas',
  'ensalada-de-quinua-con-pollo',
  'avena-con-platano-y-canela',
].map((file) => `/recipes/thumbs/${file}.webp`);

type Step = Pick<SkinProduct, 'remaining_amount'> & { category: ProductCategory };
/** Names live in `landingContent`, in this order. */
export const ROUTINE: Record<'morning' | 'evening', Step[]> = {
  morning: [
    { category: 'cleanser', remaining_amount: 'medium' }, { category: 'treatment', remaining_amount: 'full' },
    { category: 'hydration', remaining_amount: 'medium' }, { category: 'sunscreen', remaining_amount: 'low' },
  ],
  evening: [
    { category: 'cleanser', remaining_amount: 'medium' }, { category: 'exfoliant', remaining_amount: 'full' },
    { category: 'hydration', remaining_amount: 'medium' }, { category: 'night', remaining_amount: 'full' },
  ],
};

/** Fasting glucose, mg/dL. Months live in `landingContent`, in this order. */
export const GLUCOSE = [104, 101, 97, 94];

/** Session suggested up to each energy level. Names live in `landingContent`, in this order. */
export const EFFORT = [
  { upTo: 4.5, color: 'var(--verde)' },
  { upTo: 7, color: 'var(--agua)' },
  { upTo: 10, color: 'var(--lila)' },
];
