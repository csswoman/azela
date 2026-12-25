import { EXERCISE_MEDIA_BASE } from '@/services/exercisesService';

export type BodyZone = 'shoulders' | 'chest' | 'arms' | 'core' | 'back' | 'glutes' | 'legs' | 'calves' | 'cardio';

/** Body parts a person picks from, each shown with one exercise of the catalog that works it. */
export const BODY_ZONES: { id: BodyZone; es: string; en: string; media: string; /** Zoom into the working area. */ zoom?: string }[] = [
  { id: 'shoulders', es: 'Hombros', en: 'Shoulders', media: '0334-DsgkuIt', zoom: 'scale-[1.6] origin-[50%_0%]' },
  { id: 'chest', es: 'Pecho', en: 'Chest', media: '0188-xLYSdtg', zoom: 'scale-[1.45] origin-[50%_0%]' },
  { id: 'arms', es: 'Brazos', en: 'Arms', media: '0031-25GPyDY', zoom: 'scale-[1.3] origin-[50%_10%]' },
  { id: 'core', es: 'Abdomen', en: 'Core', media: '0262-rbu5UUb' },
  { id: 'back', es: 'Espalda', en: 'Back', media: '0293-BJ0Hz5L' },
  { id: 'glutes', es: 'Glúteos', en: 'Glutes', media: '1009-kuMiR2T' },
  { id: 'legs', es: 'Piernas', en: 'Legs', media: '0534-ZA8b5hc', zoom: 'scale-[1.3] origin-[50%_100%]' },
  { id: 'calves', es: 'Pantorrillas', en: 'Calves', media: '1373-bJYHBIN', zoom: 'scale-[1.7] origin-[36%_100%]' },
  { id: 'cardio', es: 'Cardio', en: 'Cardio', media: '0685-oLrKqDH' },
];

/** Muscle names of the catalog and of the programs, by body part. */
const ZONE_OF_MUSCLE: Record<string, BodyZone> = {
  delts: 'shoulders', deltoids: 'shoulders', shoulders: 'shoulders',
  pectorals: 'chest', chest: 'chest', 'serratus anterior': 'chest',
  biceps: 'arms', triceps: 'arms', forearms: 'arms',
  abs: 'core', obliques: 'core',
  lats: 'back', 'upper back': 'back', back: 'back', traps: 'back', spine: 'back', 'levator scapulae': 'back', neck: 'back',
  glutes: 'glutes', abductors: 'glutes',
  quads: 'legs', hamstrings: 'legs', adductors: 'legs',
  calves: 'calves',
  'cardiovascular system': 'cardio', cardiovascular: 'cardio',
};

export const zoneOfMuscle = (muscle: string): BodyZone | null => ZONE_OF_MUSCLE[muscle.toLowerCase()] ?? null;

export const zonesOfMuscles = (muscles: string[] = []): BodyZone[] =>
  [...new Set(muscles.map(zoneOfMuscle).filter((z): z is BodyZone => z !== null))];

/** Catalog targets that belong to a body part, to filter exercises by it. */
export const targetsOfZone = (zone: BodyZone): string[] =>
  Object.keys(ZONE_OF_MUSCLE).filter((m) => ZONE_OF_MUSCLE[m] === zone);

export const zoneImage = (media: string) => `${EXERCISE_MEDIA_BASE}images/${media}.jpg`;

/** The catalog keeps a still picture beside each animation: same name, other folder. */
export const stillOf = (gifUrl: string | null | undefined): string | null =>
  gifUrl?.startsWith(EXERCISE_MEDIA_BASE) && gifUrl.endsWith('.gif')
    ? gifUrl.replace(`${EXERCISE_MEDIA_BASE}videos/`, `${EXERCISE_MEDIA_BASE}images/`).replace(/\.gif$/, '.jpg')
    : null;
