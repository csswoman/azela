import type { Metadata } from 'next';
import { OPEN_GRAPH_BASE, SHARE_IMAGES, SITE_NAME, SITE_URL, TWITTER_BASE } from '@/lib/site';
import { PrivacyContent } from './PrivacyContent';

const description =
  'Cómo Azela protege y gestiona tus datos de salud, ciclo y SOMP. How Azela protects and manages your health, cycle, and PMOS data.';

export const metadata: Metadata = {
  title: 'Política de privacidad · Privacy Policy',
  description,
  alternates: { canonical: '/privacy' },
  openGraph: {
    ...OPEN_GRAPH_BASE,
    images: SHARE_IMAGES,
    title: 'Política de privacidad · Privacy Policy · Azela',
    description,
    url: '/privacy',
  },
  twitter: {
    ...TWITTER_BASE,
    images: SHARE_IMAGES,
    title: 'Política de privacidad · Privacy Policy · Azela',
    description,
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${SITE_URL}/privacy#webpage`,
  url: `${SITE_URL}/privacy`,
  name: `Política de privacidad · Privacy Policy | ${SITE_NAME}`,
  description,
  inLanguage: ['es', 'en'],
  isPartOf: { '@id': `${SITE_URL}/#website` },
};

export default function PrivacyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <PrivacyContent />
    </>
  );
}
