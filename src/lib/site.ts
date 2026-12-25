/**
 * Public site identity used by metadata, robots.txt, sitemap.xml and the
 * social share card. Set NEXT_PUBLIC_SITE_URL to the production domain
 * (e.g. https://azela.app); on Vercel the production URL is picked up
 * automatically when it is not set.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');

  const vercelProduction = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProduction) return `https://${vercelProduction}`;

  const vercelPreview = process.env.VERCEL_URL;
  if (vercelPreview) return `https://${vercelPreview}`;

  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export const SITE_URL = resolveSiteUrl();

export const SITE_NAME = 'Azela';

export const SITE_TITLE = 'Azela · Tu SOMP, un día a la vez';

export const SITE_DESCRIPTION =
  'Registra síntomas, piel, ánimo y medicación en un mismo lugar. Mira cómo cambian junto a tu ciclo y tus rutinas, y llega a tu consulta con un informe que tú eliges.';

/** Link previews show one or two lines, so the social text is kept to about 80 characters. */
export const SHARE_DESCRIPTION =
  'Registra síntomas, ciclo y rutinas, y lleva un informe claro a tu consulta.';

export const SITE_KEYWORDS = [
  'SOMP',
  'SOP',
  'síndrome de ovario poliquístico',
  'síndrome ovárico metabólico poliendocrino',
  'registro de síntomas',
  'ciclo menstrual',
  'ciclo irregular',
  'seguimiento de salud',
  'app de salud femenina',
  'informe para consulta médica',
];

/**
 * The opengraph-image file does not reach nested pages that define their own
 * `openGraph` or `twitter`, so those pages must set it. Leave it out of the bases:
 * on `/` it would replace the file's own URL, whose hash refreshes cached previews.
 */
export const SHARE_IMAGES = [
  { url: '/opengraph-image', width: 1200, height: 630, type: 'image/jpeg', alt: SITE_TITLE },
];

/**
 * Next.js replaces (does not deep-merge) `openGraph` and `twitter` when a page
 * defines them, so pages spread these bases to keep site-wide fields.
 */
export const OPEN_GRAPH_BASE = {
  type: 'website',
  siteName: SITE_NAME,
  locale: 'es_ES',
  alternateLocale: 'en_US',
} as const;

export const TWITTER_BASE = {
  card: 'summary_large_image',
} as const;
