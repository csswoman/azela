import type { Metadata } from 'next';
import { OPEN_GRAPH_BASE, SHARE_IMAGES, TWITTER_BASE } from '@/lib/site';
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

export default function TermsPage() {
  return <TermsContent />;
}
