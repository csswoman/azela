'use client';
import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { useMedications } from '@/hooks/useMedications';
import { useWeeklySummary } from '@/hooks/useWeeklySummary';
import type { CycleOverview } from '@/hooks/useCycleOverview';
import { DashTabs } from './DashTabs';
import { TodayPlanCard } from './TodayPlanCard';
import { TodayChecklist } from './TodayChecklist';
import { WeekActivity } from './HabitsProgress';
import HealthConnectWidget from './HealthConnectWidget';
import { QuickCheckin } from './QuickCheckin';
import { SideRings } from './TodayRings';
import { CycleStatsCard } from './CycleStatsCard';
import { WeeklySummaryCard } from './WeeklySummaryCard';

const COPY = {
    es: { today: 'Hoy', plan: 'Plan', pending: 'Registro', habits: 'Hábitos', body: 'Cuerpo', week: 'Semana', cycle: 'Mi ciclo', summary: 'Resumen semanal', trackTitle: 'Seguimiento', titles: { today: 'Tu día hoy', week: 'Esta semana' } as Record<string, string>, trackSub: 'Hábitos, pasos, sueño y actividad.', refresh: 'Actualizar datos', sample: 'Datos de ejemplo ·', signup: 'Crear cuenta' },
    en: { today: 'Today', plan: 'Plan', pending: 'Log', habits: 'Habits', body: 'Body', week: 'Week', cycle: 'My cycle', summary: 'Weekly summary', trackTitle: 'Tracking', titles: { today: 'Your day today', week: 'This week' } as Record<string, string>, trackSub: 'Habits, steps, sleep and activity.', refresh: 'Refresh data', sample: 'Sample data ·', signup: 'Create account' },
};
const useCopy = () => COPY[useLanguage().language === 'es' ? 'es' : 'en'];

/** Today's plan and the log/medication checklist as two tabs; the badge counts doses still to take. */
export const TodayTabs: React.FC<{ guide?: React.ReactNode; header?: React.ReactNode | ((activeId: string) => React.ReactNode) }> = ({ guide, header }) => {
    const c = useCopy();
    const { todayDoses, isTaken, loading } = useMedications();
    const left = todayDoses.filter((d) => !isTaken(d.med.id, d.time)).length;
    return (
        <DashTabs
            label={c.today}
            storageKey="dash-tab-today-v3"
            header={header}
            stretch
            tabs={[
                { id: 'plan', label: c.plan, content: <TodayPlanCard embedded /> },
                { id: 'today', label: c.today, badge: !loading && left > 0 ? String(left) : undefined, content: <div className="flex flex-col gap-2">{guide}<TodayChecklist embedded /></div> },
            ]}
        />
    );
};

/** "Tu día hoy": body rings (steps, sleep, activity), small habit and energy rings, and the check-in strip underneath. */
const TodayView: React.FC = () => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const checkin = useTodayCheckin();
    return (
        <div className="flex flex-col gap-3">
            <div className="grid sm:grid-cols-[3fr_2fr] gap-3">
                <HealthConnectWidget bare />
                <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-col sm:gap-3"><SideRings checkin={checkin} lang={lang} /></div>
            </div>
            <div id="checkin-strip"><QuickCheckin state={checkin} lang={lang} strip /></div>
        </div>
    );
};
/** Today's rings and the weekly bars as two tabs in one card. */
export const TrackingCard: React.FC = () => {
    const c = useCopy();
    const { isGuest, promptSignup } = useGuest();
    return (
        <section aria-labelledby="tracking-title" className="bg-card rounded-2xl sm:rounded-3xl border border-border shadow-sm p-4 sm:p-5 flex flex-col gap-3">
            <DashTabs
                label={c.trackTitle}
                storageKey="dash-tab-tracking" stretch
                header={(id) => (
                    <div className="flex items-center gap-1 min-w-0 flex-wrap">
                        <h2 id="tracking-title" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight">{c.titles[id] ?? c.trackTitle}</h2>
                        {id === 'today' && !isGuest && (
                            <button
                                type="button"
                                onClick={() => window.dispatchEvent(new Event('health:refresh'))}
                                aria-label={c.refresh}
                                title={c.refresh}
                                className="grid place-items-center size-9 sm:size-8 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
                            >
                                <Icon name="sync" size={18} />
                            </button>
                        )}
                        {id === 'today' && isGuest && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary/60 px-3 min-h-8 text-xs text-foreground/80">
                                {c.sample}
                                <button type="button" onClick={promptSignup} className="font-semibold text-blossom hover:underline cursor-pointer">{c.signup}</button>
                            </span>
                        )}
                    </div>
                )}
                tabs={[
                    { id: 'today', label: c.today, content: <TodayView /> },
                    { id: 'week', label: c.week, content: <WeekActivity /> },
                ]}
            />
        </section>
    );
};
/** Cycle numbers and the weekly summary (only offered once it has data) as tabs in one card. */
export const InsightsCard: React.FC<{ overview: CycleOverview; showCycle: boolean }> = ({ overview, showCycle }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const { summary, loading } = useWeeklySummary(lang);
    const hasSummary = !loading && !!summary && summary.loggedDays >= 3;
    const tabs = [
        ...(showCycle ? [{ id: 'cycle', label: c.cycle, content: <CycleStatsCard overview={overview} lang={lang} embedded /> }] : []),
        ...(hasSummary ? [{ id: 'summary', label: c.summary, content: <WeeklySummaryCard embedded /> }] : []),
    ];
    if (tabs.length === 0) return null;
    return (
        <section className="bg-card rounded-2xl sm:rounded-3xl border border-border shadow-sm p-4 sm:p-6">
            {tabs.length === 1 ? tabs[0].content : <DashTabs tabs={tabs} label={c.cycle} storageKey="dash-tab-insights" stretch />}
        </section>
    );
};
