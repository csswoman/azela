import type { Metadata } from 'next';
import { OPEN_GRAPH_BASE, SHARE_IMAGES, SITE_NAME, SITE_URL, TWITTER_BASE } from '@/lib/site';
import { TermsContent } from './TermsContent';

const description =
  'Condiciones de uso, responsabilidades y derechos en Azela. Terms of use, responsibilities, and user rights in Azela.';

export const metadata: Metadata = {
  title: 'Términos del servicio · Terms of Service',
  description,
  alternates: { canonical: '/terms' },
  openGraph: {
    ...OPEN_GRAPH_BASE,
    images: SHARE_IMAGES,
    title: 'Términos del servicio · Terms of Service · Azela',
    description,
    url: '/terms',
  },
  twitter: {
    ...TWITTER_BASE,
    images: SHARE_IMAGES,
    title: 'Términos del servicio · Terms of Service · Azela',
    description,
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${SITE_URL}/terms#webpage`,
  url: `${SITE_URL}/terms`,
  name: `Términos del servicio · Terms of Service | ${SITE_NAME}`,
  description,
  inLanguage: ['es', 'en'],
  isPartOf: { '@id': `${SITE_URL}/#website` },
};

export default function TermsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <TermsContent />
    </>
  );
}
