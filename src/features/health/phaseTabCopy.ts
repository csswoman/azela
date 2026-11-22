// Copy for the "Para tu fase" tab. Add a language or a string here only; components read it via pick().
type Bi = { es: string; en: string };

export const pick = (b: Bi, lang: string) => (lang === 'en' ? b.en : b.es);

/** One-line reason shown on every exercise card of the phase. */
export const PHASE_WHY: Record<string, Bi> = {
  menstrual: { es: 'Movimiento suave: ayuda con la rigidez y los cólicos sin exigirte.', en: 'Gentle movement: eases stiffness and cramps without demanding much.' },
  follicular: { es: 'Buen momento para cargar más peso: tu cuerpo suele recuperar mejor ahora.', en: 'A good time to add load: your body tends to recover better now.' },
  ovulation: { es: 'Energía alta: encaja con fuerza e intensidad. Calienta bien y cuida la técnica.', en: 'High energy: fits strength and intensity. Warm up well and mind your form.' },
  luteal: { es: 'Cargas controladas: mantienes la fuerza sin sobrecargar el cuerpo.', en: 'Controlled loads: keep strength without overloading your body.' },
};

export const COPY = {
  session: { es: 'Sesión sugerida', en: 'Suggested session' },
  exercises: { es: 'ejercicios', en: 'exercises' },
  addAll: { es: 'Añadir todo a mi rutina', en: 'Add all to my routine' },
  added: { es: 'Añadido', en: 'Added' },
  inRoutine: { es: 'en tu rutina', en: 'in your routine' },
  view: { es: 'Ver', en: 'View' },
  showMore: { es: 'Ver más ejercicios', en: 'Show more exercises' },
  showLess: { es: 'Ver menos', en: 'Show less' },
  anyLength: { es: 'Cualquier duración', en: 'Any length' },
} satisfies Record<string, Bi>;
