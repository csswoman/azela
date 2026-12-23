'use client';

import { AccountScope } from '@/components/AccountScope';
import { useLanguage } from '@/i18n/LanguageContext';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import DoctorQuestions from '@/features/health/pmos/DoctorQuestions';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

function Visit() {
  const router = useRouter();
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const { data } = usePMOSOverview();
  const showPmos = usePmosToolsVisible();
  const hasHistoricalLabs = (data?.labs.length ?? 0) > 0;
  return (
    <div className="flex-1 overflow-y-auto h-full">
      <div className="max-w-page mx-auto flex flex-col gap-6 px-4 sm:px-6 lg:px-8 py-6 pb-32">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em]">{lang === 'es' ? 'Consulta' : 'Visit'}</h1>
          {(showPmos || hasHistoricalLabs) && (
            <Link href="/pmos?tab=labs" className="inline-flex min-h-10 items-center text-sm font-semibold text-vino hover:underline">
              {lang === 'es' ? 'Ver análisis' : 'View lab results'}
            </Link>
          )}
        </header>
        <DoctorQuestions lang={lang} data={data} showPmos={showPmos} onOpenLabs={() => router.push('/pmos?tab=labs')} />
      </div>
    </div>
  );
}

export default function VisitPage() {
  return <AccountScope>{(userId) => userId ? <Visit /> : null}</AccountScope>;
}
