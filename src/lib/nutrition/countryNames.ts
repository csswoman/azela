const NAMES: Record<string, { es: string; en: string }> = {
  argentina: { es: 'Argentina', en: 'Argentina' },
  bolivia: { es: 'Bolivia', en: 'Bolivia' },
  brasil: { es: 'Brasil', en: 'Brazil' },
  chile: { es: 'Chile', en: 'Chile' },
  colombia: { es: 'Colombia', en: 'Colombia' },
  'costa-rica': { es: 'Costa Rica', en: 'Costa Rica' },
  cuba: { es: 'Cuba', en: 'Cuba' },
  ecuador: { es: 'Ecuador', en: 'Ecuador' },
  espana: { es: 'España', en: 'Spain' },
  italia: { es: 'Italia', en: 'Italy' },
  japon: { es: 'Japón', en: 'Japan' },
  mexico: { es: 'México', en: 'Mexico' },
  panama: { es: 'Panamá', en: 'Panama' },
  paraguay: { es: 'Paraguay', en: 'Paraguay' },
  peru: { es: 'Perú', en: 'Peru' },
  'republica-dominicana': { es: 'República Dominicana', en: 'Dominican Republic' },
  uruguay: { es: 'Uruguay', en: 'Uruguay' },
  venezuela: { es: 'Venezuela', en: 'Venezuela' },
};
/** Display name for a country slug; unknown slugs fall back to a capitalized form. */
export const countryLabel = (slug: string, lang: 'es' | 'en') =>
  NAMES[slug]?.[lang] ?? slug.charAt(0).toUpperCase() + slug.slice(1).replace(/-/g, ' ');
export const COUNTRY_SLUGS = Object.keys(NAMES);
