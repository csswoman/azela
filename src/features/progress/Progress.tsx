'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BodyProgress } from '@/features/health/components/BodyProgress';
import ProgressPhotos from '@/features/health/pmos/ProgressPhotos';
import { CareProgressPanel } from '@/features/progress/CareProgressPanel';
import { SyncNotice } from '@/components/ui/SyncNotice';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useBodyData } from '@/hooks/useBodyData';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';

type ProgressTab = 'care' | 'body';

/** "Mi progreso" page: care progress plus weight, measurements, goals and private body photos. */
const Progress: React.FC = () => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const data = useBodyData();
  const { hideNumbers } = useDisplayPrefs();
  const showPmos = usePmosToolsVisible();
  const [tab, setTab] = useState<ProgressTab>('care');

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 flex flex-col gap-4 sm:gap-6 pb-32">
        <SyncNotice name="body_profile" language={language} />

        <div
          role="tablist"
          aria-label={isEn ? 'Progress sections' : 'Secciones de progreso'}
          className="self-start inline-flex p-1 rounded-full bg-secondary gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'care'}
            onClick={() => setTab('care')}
            className={`min-h-10 px-4 rounded-full text-sm font-semibold transition-colors ${
              tab === 'care'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {isEn ? 'Self-care' : 'Cuidado personal'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'body'}
            onClick={() => setTab('body')}
            className={`min-h-10 px-4 rounded-full text-sm font-semibold transition-colors ${
              tab === 'body'
                ? 'bg-foreground text-background'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {isEn ? 'Body & photos' : 'Cuerpo y fotos'}
          </button>
        </div>

        {tab === 'care' ? (
          <CareProgressPanel language={language} hideNumbers={hideNumbers} />
        ) : hideNumbers ? (
          <NumbersHidden isEn={isEn} showPmos={showPmos} />
        ) : (
          <BodyProgress data={data} showPmos={showPmos} />
        )}
      </div>
    </div>
  );
};

/** No-numbers mode: no weight or measurements, but photos still show change. */
const NumbersHidden: React.FC<{ isEn: boolean; showPmos: boolean }> = ({ isEn, showPmos }) => (
  <>
    <header className="flex flex-col gap-1">
      <h1 className="text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-foreground">
        {isEn ? 'My progress' : 'Mi progreso'}
      </h1>
      <p className="text-base text-muted-foreground text-pretty">
        {isEn ? 'Your energy, cycle and how your clothes fit count as progress too' : 'Tu energía, tu ciclo y cómo te queda la ropa también son progreso'}
      </p>
    </header>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
      <section className="bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-3">
        <span className="size-12 rounded-full bg-lila-soft text-lila-ink inline-flex items-center justify-center">
          <Icon name="visibility_off" size={22} />
        </span>
        <h2 className="text-foreground text-xl font-semibold tracking-tight">
          {isEn ? 'No-numbers mode is on' : 'Tienes activado el modo sin números'}
        </h2>
        <p className="text-base text-muted-foreground text-pretty">
          {isEn
            ? 'We hide your weight and measurements so you can focus on how you feel. Your private photos are still here if you want to see changes.'
            : 'Ocultamos tu peso y tus medidas para que te enfoques en cómo te sientes. Tus fotos privadas siguen aquí si quieres ver cambios.'}
        </p>
        <Link
          href="/settings#display"
          className="self-start mt-1 min-h-11 px-5 rounded-full bg-secondary text-sm font-semibold text-foreground inline-flex items-center gap-2 hover:bg-accent transition-colors"
        >
          <Icon name="settings" size={16} />
          {isEn ? 'Change in settings' : 'Cambiar en configuración'}
        </Link>
      </section>
      <ProgressPhotos lang={isEn ? 'en' : 'es'} defaultArea="abdomen" showPmos={showPmos} />
    </div>
  </>
);

export default Progress;
