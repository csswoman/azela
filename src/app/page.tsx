import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Landing from '@/features/landing/Landing';
import { OPEN_GRAPH_BASE, SHARE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL, TWITTER_BASE } from '@/lib/site';

const title = 'Azela · App de seguimiento de SOMP: síntomas, ciclo y consultas';
const description =
  'Acompaña tu día a día con SOMP: registra síntomas, piel, ánimo y medicación; mira cómo cambian con tu ciclo, alimentación y rutinas, y prepara tus consultas con un informe que tú eliges.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  openGraph: { ...OPEN_GRAPH_BASE, title: SITE_TITLE, description: SHARE_DESCRIPTION, url: '/' },
  twitter: { ...TWITTER_BASE, title: SITE_TITLE, description: SHARE_DESCRIPTION },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description,
      inLanguage: 'es',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512x512.png`,
    },
    {
      '@type': 'WebApplication',
      name: SITE_NAME,
      url: SITE_URL,
      description,
      applicationCategory: 'HealthApplication',
      operatingSystem: 'Web',
      browserRequirements: 'Requiere un navegador moderno con JavaScript',
      inLanguage: ['es', 'en'],
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
};

export default async function RootPage() {
  // The landing page is for visitors; authenticated users go straight to the app.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

  if (user) {
    redirect('/dashboard');
  }

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify output is escaped for `<` so it cannot close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <Landing />
    </>
  );
}
