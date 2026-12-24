'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { AfterTab } from './AfterTab';
import { DuringTab } from './DuringTab';
import { HistoryTab } from './HistoryTab';
import { PrepareTab } from './PrepareTab';
import { ReportSheet } from './ReportSheet';
import { useReport } from './useReport';
import { useVisit } from './useVisit';
import { cardBtn, useToast, type Lang } from './ui';

const TABS = [
  { id: 'prepare', es: 'Preparar', en: 'Prepare' },
  { id: 'during', es: 'Durante', en: 'During' },
  { id: 'after', es: 'Después', en: 'After' },
  { id: 'history', es: 'Historial', en: 'History' },
] as const;
type Tab = (typeof TABS)[number]['id'];
/** Other views link to the notes saved for the visit. */
const NOTES_HASH = '#visit-observations';

export function VisitView({ userId, lang, onTab }: { userId: string; lang: Lang; onTab: () => void }) {
  const es = lang === 'es';
  const { data } = usePMOSOverview();
  const showPmos = usePmosToolsVisible();
  const { notify, toast } = useToast(lang);
  const visit = useVisit({ userId, lang, data, showPmos, notify });
  const report = useReport(visit);
  const [tab, setTab] = useState<Tab>('prepare');
  const [sheet, setSheet] = useState(false);
  const todo = visit.tasks.filter((t) => !t.done).length;

  useEffect(() => {
    const follow = () => {
      const { hash } = window.location;
      const target = hash === NOTES_HASH ? 'after' : TABS.find((t) => `#${t.id}` === hash)?.id;
      if (target) setTab(target);
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  // Wait for what loads above the notes, or the page would move after scrolling to them.
  const settled = visit.observations.status !== 'loading' && !visit.appointmentsLoading;
  const scrolled = useRef(false);
  useEffect(() => {
    if (tab !== 'after' || !settled || scrolled.current || window.location.hash !== NOTES_HASH) return;
    scrolled.current = true;
    document.getElementById('visit-observations')?.scrollIntoView({ block: 'start' });
  }, [tab, settled]);

  const goTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}${next === 'prepare' ? '' : `#${next}`}`);
    onTab();
  };
  const onTabKey = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.findIndex((t) => t.id === tab) + step + TABS.length) % TABS.length].id;
    goTab(next);
    document.getElementById(`visit-tab-${next}`)?.focus();
  };

  // Panels stay mounted, so what she is writing survives a change of tab.
  const panel = (id: Tab, content: React.ReactNode) => (
    <div role="tabpanel" id={`visit-panel-${id}`} aria-labelledby={`visit-tab-${id}`} className={tab === id ? 'tab-panel-in' : 'hidden'}>{content}</div>
  );

  return (
    <>
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 lg:grid-cols-[1fr_auto_1fr] lg:gap-6">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">{es ? 'Consulta' : 'Visit'}</h1>
        <div role="tablist" aria-label={es ? 'Etapas de la consulta' : 'Visit stages'} onKeyDown={onTabKey}
          className="col-span-2 row-start-2 flex rounded-full bg-card p-1.5 sm:gap-1 sm:justify-self-start lg:col-span-1 lg:col-start-2 lg:row-start-1">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`visit-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`visit-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => goTab(t.id)}
              className={`max-sm:flex-auto inline-flex items-center justify-center gap-1.5 min-h-11 px-2 sm:px-5 rounded-full text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${tab === t.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
              {t[lang]}
              {t.id === 'after' && todo > 0 && (
                <span className={`grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-xs ${tab === t.id ? 'bg-background text-foreground' : 'bg-rosa-soft text-vino'}`}>
                  {todo}<span className="sr-only">{es ? ' tareas pendientes' : ' tasks to do'}</span>
                </span>
              )}
            </button>
          ))}
        </div>
        {(showPmos || (data?.labs.length ?? 0) > 0) && (
          <Link href="/pmos?tab=labs" className={`${cardBtn} col-start-2 row-start-1 justify-self-end lg:col-start-3`}>{es ? 'Ver análisis' : 'View labs'}</Link>
        )}
      </header>
      {panel('prepare', <PrepareTab visit={visit} report={report} onOpenReport={() => setSheet(true)} onOpenTasks={() => goTab('after')} />)}
      {panel('during', <DuringTab visit={visit} onFinish={() => goTab('after')} />)}
      {panel('after', <AfterTab visit={visit} report={report} onOpenReport={() => setSheet(true)} />)}
      {panel('history', <HistoryTab visit={visit} onPrepare={() => goTab('prepare')} />)}
      {sheet && <Dialog title={es ? 'Informe para tu médica' : 'Report for your doctor'} onClose={() => setSheet(false)}><ReportSheet visit={visit} report={report} bare /></Dialog>}
      {toast}
    </>
  );
}
