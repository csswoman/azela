// Copy for the "Para tu fase" tab and its energy-based fallback. Add a language or a string here only; components read it via pick().
import type { Effort } from '@/lib/exercise/weeklyActivity';

type Bi = { es: string; en: string };

export const pick = (b: Bi, lang: string) => (lang === 'en' ? b.en : b.es);

/** One-line reason shown on every exercise card of the phase. */
export const PHASE_WHY: Record<string, Bi> = {
  menstrual: { es: 'Movimiento suave: ayuda con la rigidez y los cólicos sin exigirte.', en: 'Gentle movement: eases stiffness and cramps without demanding much.' },
  follicular: { es: 'Buen momento para cargar más peso: tu cuerpo suele recuperar mejor ahora.', en: 'A good time to add load: your body tends to recover better now.' },
  ovulation: { es: 'Energía alta: encaja con fuerza e intensidad. Calienta bien y cuida la técnica.', en: 'High energy: fits strength and intensity. Warm up well and mind your form.' },
  luteal: { es: 'Cargas controladas: mantienes la fuerza sin sobrecargar el cuerpo.', en: 'Controlled loads: keep strength without overloading your body.' },
};

/** Fallback reason when cycle phase is unknown or unreliable, driven by today's logged energy. */
export const EFFORT_WHY: Record<Effort, Bi> = {
  gentle: {
    es: 'Según tu energía de hoy: movimiento suave y movilidad para activar el cuerpo sin exigirte.',
    en: 'Based on today’s energy: gentle movement and mobility to stay active without overdoing it.',
  },
  moderate: {
    es: 'Según tu energía de hoy: ritmo moderado y cargas cómodas para mantener la constancia.',
    en: 'Based on today’s energy: moderate pace and comfortable loads to keep consistency.',
  },
  strong: {
    es: 'Según tu energía de hoy: buen momento para fuerza e intensidad. Calienta bien y cuida la técnica.',
    en: 'Based on today’s energy: a good moment for strength and intensity. Warm up well and mind your form.',
  },
};

export const NO_PHASE_WHY: Bi = {
  es: 'Elige según cómo te sientes hoy: con SOMP importa más la constancia semanal que la fase.',
  en: 'Choose by how you feel today: with PMOS weekly consistency matters more than phase.',
};

/** Resolves the explanatory copy for a phase tab/builder, falling back to today's energy when phase is empty. */
export function resolvePhaseTabWhy(input: { phaseKey: string; effort?: Effort; hasEnergy?: boolean; lang: string }): string {
  if (input.phaseKey && PHASE_WHY[input.phaseKey]) return pick(PHASE_WHY[input.phaseKey], input.lang);
  if (input.hasEnergy && input.effort) return pick(EFFORT_WHY[input.effort], input.lang);
  return pick(NO_PHASE_WHY, input.lang);
}

export const COPY = {
  session: { es: 'Sesión sugerida', en: 'Suggested session' },
  exercises: { es: 'ejercicios', en: 'exercises' },
  addAll: { es: 'Asignar a un día', en: 'Assign to a day' },
  added: { es: 'Añadido', en: 'Added' },
  inRoutine: { es: 'en tu rutina', en: 'in your routine' },
  view: { es: 'Ver', en: 'View' },
  showMore: { es: 'Ver más ejercicios', en: 'Show more exercises' },
  showLess: { es: 'Ver menos', en: 'Show less' },
  anyLength: { es: 'Cualquier duración', en: 'Any length' },
} satisfies Record<string, Bi>;
