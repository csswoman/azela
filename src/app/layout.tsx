import type { Metadata, Viewport } from 'next';
import { Instrument_Sans } from 'next/font/google';
import Providers from './providers';
import { SerwistProvider } from './serwist-provider';
import '@/styles/globals.css';

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-instrument-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  applicationName: 'Azela',
  title: {
    default: 'Azela - Salud Integral',
    template: '%s | Azela',
  },
  description: 'Sincroniza tu ciclo, tu nutrición y tu bienestar. Salud integral para ciclos regulares, irregulares y PMOS.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Azela',
  },
  icons: {
    icon: '/favicon.svg',
    apple: '/icons/apple-touch-icon.png',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F2F3' },
    { media: '(prefers-color-scheme: dark)', color: '#17131B' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-astryx-theme / data-theme are set here for SSR so tokens resolve on
    // first paint; the Astryx <Theme> keeps them in sync on the client.
    <html lang="es" data-astryx-theme="neutral" data-theme="dark" className={instrumentSans.variable} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme')==='light'?'light':'dark';var d=document.documentElement;d.dataset.theme=t;d.classList.toggle('dark',t==='dark');}catch(e){}})();`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={`${instrumentSans.className} font-display selection:bg-primary selection:text-white`} suppressHydrationWarning>
        <SerwistProvider swUrl="/serwist/sw.js">
          <Providers>{children}</Providers>
        </SerwistProvider>
      </body>
    </html>
  );
}
