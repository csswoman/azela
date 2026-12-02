import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import Landing from '@/features/landing/Landing';

export const metadata: Metadata = {
  title: 'Azela - PMOS, registro de salud y hábitos diarios',
  description:
    'Acompaña tu día a día con PMOS: registra síntomas, medicación y análisis; organiza tu alimentación, ejercicio, cuidado de la piel y hábitos, y prepara tus consultas.',
  alternates: { languages: { es: '/', en: '/?lang=en' } },
};

export default async function RootPage() {
  // The landing page is for visitors; authenticated users go straight to the app.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));

  if (user) {
    redirect('/dashboard');
  }

  return <Landing />;
}
