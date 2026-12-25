import type { ProductCategory, SkinProduct } from '@/lib/skincare/skincare';

/** One example cycle of 30 days. Every graphic of the landing reads from it. */
export const PHASES = [
  { name: 'Menstrual', from: 1, to: 5, color: 'var(--rosa)' },
  { name: 'Folicular', from: 6, to: 13, color: 'var(--verde)' },
  { name: 'Ovulación', from: 14, to: 16, color: 'var(--ovu)' },
  { name: 'Lútea', from: 17, to: 30, color: 'var(--durazno)' },
] as const;
export const DAYS = 30;
export const TODAY = 21;
export const phaseOf = (day: number) => PHASES.find((p) => day <= p.to)!;

/** From 1 to 10, as the daily log records it. */
export const ENERGY = [3.2, 2.8, 3.4, 4.1, 4.6, 5.6, 6.1, 5.8, 6.7, 7.2, 7.0, 7.7, 8.1, 8.6, 8.4, 7.9, 7.5, 6.8, 7.0, 6.3, 5.7, 5.9, 5.1, 4.8, 5.2, 4.4, 4.0, 4.3, 3.6, 3.3];
export const SLEEP = [8, 8.5, 7.5, 7.5, 7, 7.5, 7, 7.5, 7, 7, 7.5, 7, 6.5, 7, 7, 6.5, 7, 7.5, 7, 6.5, 6.5, 7, 6, 6.5, 7, 6, 6, 6.5, 6, 7.5];

/** 0 none, 1 mild, 2 medium, 3 strong. */
export const SYMPTOMS = [
  { name: 'Cólicos', days: '332100000000010000000000000112' },
  { name: 'Antojos', days: '110000000000000011021222132333' },
  { name: 'Cansancio', days: '232110010000000000101121223232' },
  { name: 'Acné', days: '211000000000001100112011222321' },
].map((s) => ({ ...s, days: [...s.days].map(Number) }));
export const LEVELS = ['sin síntoma', 'leve', 'medio', 'fuerte'];

const pic = (f: string) => `/recipes/thumbs/${f}.webp`;
export const PLATES = [
  { day: 'Lunes', name: 'Bowl de lentejas y aguacate', img: pic('bowl-de-lentejas-y-aguacate') },
  { day: 'Martes', name: 'Salmón con espárragos', img: pic('salmon-al-horno-con-esparragos') },
  { day: 'Miércoles', name: 'Shakshuka verde', img: pic('shakshuka-verde-con-huevos-pochados') },
  { day: 'Jueves', name: 'Crema de zapallo con pollo', img: pic('crema-de-zapallo-con-pollo-deshilachado') },
  { day: 'Viernes', name: 'Bibimbap con carne magra', img: pic('bibimbap-saludable-con-carne-magra-y-verduras-salteadas') },
  { day: 'Sábado', name: 'Ensalada de quinua con pollo', img: pic('ensalada-de-quinua-con-pollo') },
  { day: 'Domingo', name: 'Avena con plátano y canela', img: pic('avena-con-platano-y-canela') },
];

type Step = { name: string; category: ProductCategory; remaining_amount: SkinProduct['remaining_amount'] };
export const ROUTINE: Record<'Mañana' | 'Noche', Step[]> = {
  Mañana: [
    { name: 'Limpiador', category: 'cleanser', remaining_amount: 'medium' }, { name: 'Sérum', category: 'treatment', remaining_amount: 'full' },
    { name: 'Hidratante', category: 'hydration', remaining_amount: 'medium' }, { name: 'Solar', category: 'sunscreen', remaining_amount: 'low' },
  ],
  Noche: [
    { name: 'Limpiador', category: 'cleanser', remaining_amount: 'medium' }, { name: 'Azelaico', category: 'exfoliant', remaining_amount: 'full' },
    { name: 'Hidratante', category: 'hydration', remaining_amount: 'medium' }, { name: 'Crema', category: 'night', remaining_amount: 'full' },
  ],
};

export const GLUCOSE = [{ when: 'mar', value: 104 }, { when: 'jun', value: 101 }, { when: 'sep', value: 97 }, { when: 'dic', value: 94 }];
