'use client';

import { useCallback, useRef } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { VisitView } from '@/features/health/visit/VisitView';
import { useLanguage } from '@/i18n/LanguageContext';

export default function VisitPage() {
  const { language } = useLanguage();
  const scroller = useRef<HTMLDivElement>(null);
  const toTop = useCallback(() => scroller.current?.scrollTo({ top: 0 }), []);
  return (
    <div ref={scroller} className="flex-1 overflow-y-auto h-full">
      <div className="max-w-page mx-auto flex flex-col gap-5 px-4 sm:px-6 lg:px-8 py-6 pb-32">
        <AccountScope>{(userId) => userId ? <VisitView userId={userId} lang={language === 'es' ? 'es' : 'en'} onTab={toTop} /> : null}</AccountScope>
      </div>
    </div>
  );
}
