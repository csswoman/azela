'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { View, CyclePhase } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { useCycleOverview } from '@/hooks/useCycleOverview';
import { CycleHero, CycleStrip, type PhaseName } from './components/CycleHero';
import { TodayNumbers } from './components/TodayNumbers';
import { TodayAgendaCard } from './components/TodayAgendaCard';
import { PhaseRecommendations } from './components/PhaseRecommendations';
import { AppointmentBanner } from './components/AppointmentBanner';
import { PmosTodayBar } from './components/PmosTodayBar';
import { GlucoseReminder } from './components/GlucoseReminder';
import { ProfileNudge } from './components/ProfileNudge';
import { CheckinBand, type GuestCheckinDraft } from './components/CheckinBand';
import { EnergyWeekCard } from './components/EnergyWeekCard';
import { DifficultDayView } from './components/DifficultDayView';
import { FertilityWindowCard, PregnancyHero } from '@/features/pregnancy/PregnancyCards';
import { useGuest } from '@/hooks/useGuest';
import { getPendingSyncCount } from '@/lib/offlineHelpers';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { TODAY_CHANGED_EVENT, useTodayCheckin } from '@/hooks/useTodayCheckin';
import { useAppStore } from '@/stores/appStore';
import {
    hasCustomFocus,
    hasFocusArea,
    resolveHomeSummaryMode,
    usesHormonalContraception,
    type HomeSummaryMode,
} from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import {
    DIFFICULT_DAY_EVENT,
    readDifficultDayState,
    setDifficultDayMode,
    shouldSuggestDifficultDay,
    type DifficultDayState,
} from '@/lib/today/difficultDayMode';
import { readHormonalHistory, shouldSuppressPhaseEstimates } from '@/lib/medications/hormonal';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { dashboardText } from './dashboardText';
import { greetingFor } from './homeSummary';
import { useLocalToday } from '@/hooks/useLocalToday';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { resolveSuggestionMode } from '@/lib/carePrefs';


interface DashboardProps {
    onNavigate: (view: View) => void;
    userName?: string;
}

/**
 * Home: how you feel, what comes next beside your cycle, suggestions, and today's numbers beside
 * your week. On a difficult day all of it gives way to DifficultDayView.
 */
const Dashboard: React.FC<DashboardProps> = ({ userName }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const overview = useCycleOverview();
    const { isGuest, promptSignup } = useGuest();
    const checkin = useTodayCheckin();
    const care = useCarePrefs();
    const localToday = useLocalToday();
    const userId = useAppStore((s) => s.user?.id);
    const authReady = useAppStore((s) => s.authReady);
    const [previewPhase, setPreviewPhase] = useState<PhaseName | null>(null);
    const [guestCheckin, setGuestCheckin] = useState<GuestCheckinDraft>({ mood: null, energy: null });
    const [online, setOnline] = useState(true);
    const [pendingSync, setPendingSync] = useState(0);
    const [difficultDay, setDifficultDay] = useState<DifficultDayState>({ active: false, source: null, updatedAt: '' });
    const [hormonalSuppressed, setHormonalSuppressed] = useState(false);
    useEffect(() => {
        const refreshModes = () => {
            setDifficultDay(readDifficultDayState(userId));
            const sup = shouldSuppressPhaseEstimates(
                readHormonalHistory(userId),
                toISODate(new Date()),
                usesHormonalContraception(overview.answers),
            );
            setHormonalSuppressed(sup.suppressed);
        };
        refreshModes();
        window.addEventListener(DIFFICULT_DAY_EVENT, refreshModes);
        return () => window.removeEventListener(DIFFICULT_DAY_EVENT, refreshModes);
        // localToday: difficult day mode ends when the date changes, even with the page left open.
    }, [userId, overview.answers, localToday]);
    const suggestDifficultDay = shouldSuggestDifficultDay({
        energy: isGuest ? guestCheckin.energy : checkin.log.energyLevel,
        mood: isGuest ? guestCheckin.mood : checkin.log.mood,
    });
    // Guests see the sample luteal phase; signed-in accounts without a reliable phase get symptom/energy guidance instead.
    const phaseReliable = !!overview.info && !overview.paused && !overview.predictionsDisabled && !hormonalSuppressed && !phaseIsUnreliable({
        ...overview.info,
        hormonal: usesHormonalContraception(overview.answers) || hormonalSuppressed,
    });
    const phase = overview.info?.phase ?? (isGuest ? CyclePhase.LUTEAL : null);
    const suggestionMode = resolveSuggestionMode({
        carePrefs: care.prefs,
        phaseReliable,
        predictionsDisabled: overview.predictionsDisabled,
        paused: overview.paused,
        hormonalSuppressed,
    });
    const activePhase = previewPhase ?? (suggestionMode === 'phase' || (isGuest && care.prefs.cycleSuggestions) ? phase : null);
    // Formatted after mount: server and client timezones differ, which caused hydration error #418.
    const [now, setNow] = useState<Date | null>(null);
    useEffect(() => setNow(new Date()), [localToday]);
    const todayISO = toISODate(now ?? new Date());
    const showMovementRecs = care.isModuleActive('movement', todayISO);
    const showNutritionRecs = care.isModuleActive('nutrition', todayISO);
    useEffect(() => {
        const refresh = () => {
            setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
            if (!userId) { setPendingSync(0); return; }
            void getPendingSyncCount(userId).then(setPendingSync).catch(() => {});
        };
        refresh();
        window.addEventListener('online', refresh);
        window.addEventListener('offline', refresh);
        window.addEventListener(RECORDS_REFRESH_EVENT, refresh);
        window.addEventListener(TODAY_CHANGED_EVENT, refresh);
        return () => {
            window.removeEventListener('online', refresh);
            window.removeEventListener('offline', refresh);
            window.removeEventListener(RECORDS_REFRESH_EVENT, refresh);
            window.removeEventListener(TODAY_CHANGED_EVENT, refresh);
        };
    }, [userId]);
    const firstName = userName?.trim().split(/\s+/)[0];
    const today = now ? new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(now) : '';
    const syncLabel = !online
        ? (lang === 'es' ? 'Sin conexión, tus registros se guardan aquí' : 'Offline, your logs are saved here')
        : pendingSync > 0
            ? (lang === 'es' ? `${pendingSync} ${pendingSync === 1 ? 'registro tuyo pendiente' : 'registros tuyos pendientes'} de subir` : `${pendingSync} of your ${pendingSync === 1 ? 'log' : 'logs'} pending upload`)
            : null;

    const customFocus = hasCustomFocus(overview.answers);
    const homeMode: HomeSummaryMode = resolveHomeSummaryMode(overview.answers, {
        hasCycleData: overview.hasHistory,
        isIrregular: overview.info?.irregular,
        isHormonal: usesHormonalContraception(overview.answers),
    });
    const isPmosMode = homeMode === 'pmos';
    const showCheckin =
        overview.paused ||
        !customFocus ||
        isPmosMode ||
        hasFocusArea(overview.answers, 'symptoms') ||
        hasFocusArea(overview.answers, 'medications') ||
        hasFocusArea(overview.answers, 'wellbeing');
    const setDifficult = (active: boolean, source: 'manual' | 'suggested' = 'manual') => {
        setDifficultDay(setDifficultDayMode(userId, active, source));
    };
    const recommendationCards = overview.paused ? 0 : Number(showMovementRecs) + Number(showNutritionRecs);

    const es = lang === 'es';
    const checkinProps = { checkin, guestCheckin, onGuestCheckinChange: setGuestCheckin };
    const agenda = <TodayAgendaCard difficultDay={difficultDay.active} />;
    const quietLink = 'inline-flex items-center min-h-10 text-[15px] font-semibold text-vino underline underline-offset-4';

    return (
        <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-3 sm:gap-4 pb-[calc(9rem+env(safe-area-inset-bottom))] sm:pb-36">
                <header className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex flex-col gap-1">
                        <h1 className="text-foreground text-[26px] sm:text-[32px] leading-tight tracking-tight">
                            {now ? greetingFor(now.getHours(), lang, firstName) : text.title}
                        </h1>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-h-6">
                            <p className="text-muted-foreground text-base sm:text-[17px] first-letter:uppercase">{today}</p>
                            {isGuest && <span className="rounded-full bg-card px-3 py-0.5 text-sm text-muted-foreground">{text.sample}</span>}
                            {syncLabel && (
                                <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-durazno-soft text-durazno-ink px-3 py-0.5 text-sm font-medium">
                                    <Icon name={online ? 'sync' : 'wifi_off'} size={14} />
                                    {syncLabel}
                                </span>
                            )}
                        </div>
                    </div>
                    {authReady && (
                        <button
                            type="button"
                            onClick={() => setDifficult(!difficultDay.active)}
                            className={`shrink-0 inline-flex items-center gap-2.5 min-h-11 sm:min-h-12 px-4 sm:px-5 rounded-full text-[15px] sm:text-base font-medium transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${difficultDay.active ? 'bg-foreground text-background hover:opacity-90' : 'bg-card text-foreground hover:bg-muted'}`}
                        >
                            <Icon name={difficultDay.active ? 'overview' : 'heart'} size={22} />
                            {difficultDay.active ? (es ? 'Ver todo' : 'See everything') : (es ? 'Día difícil' : 'Difficult day')}
                        </button>
                    )}
                </header>

                <AppointmentBanner />

                {difficultDay.active ? (
                    <DifficultDayView
                        lang={lang}
                        checkin={<CheckinBand {...checkinProps} plain />}
                        agenda={agenda}
                        cycle={<CycleStrip overview={overview} />}
                    />
                ) : (
                    <>
                        {showCheckin && <CheckinBand {...checkinProps} />}
                        {isPmosMode && <PmosTodayBar onOpenGuestCheckin={promptSignup} />}
                        {isPmosMode && userId && <GlucoseReminder userId={userId} heightCm={overview.heightCm} today={localToday} lang={lang} />}
                        {suggestDifficultDay && (
                            <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[28px] bg-lila-soft px-5 py-3">
                                <p className="text-base text-foreground">
                                    {es ? 'Parece un día intenso. Podemos dejar solo lo esencial.' : 'It looks like an intense day. We can keep only the essentials.'}
                                </p>
                                <button type="button" onClick={() => setDifficult(true, 'suggested')} className="min-h-11 px-5 rounded-full bg-card text-[15px] font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer">
                                    {es ? 'Dejar lo esencial' : 'Keep the essentials'}
                                </button>
                            </div>
                        )}
                        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.41fr)] gap-3 sm:gap-4">
                            {agenda}
                            {overview.paused
                                ? <PregnancyHero overview={overview} lang={lang} />
                                : <CycleHero overview={overview} previewPhase={previewPhase} onPreviewPhase={setPreviewPhase} />}
                        </div>
                        <FertilityWindowCard overview={overview} lang={lang} />
                        <ProfileNudge overview={overview} lang={lang} />

                        {recommendationCards > 0 && (
                            <section aria-labelledby="home-for-you" className="flex flex-col gap-3 pt-2">
                                <h2 id="home-for-you" className="text-foreground text-xl sm:text-2xl tracking-tight">{es ? 'Para ti' : 'For you'}</h2>
                                <div className={`grid gap-3 sm:gap-4 ${recommendationCards > 1 ? 'xl:grid-cols-2' : ''}`}>
                                    <PhaseRecommendations
                                        phase={activePhase}
                                        currentPhase={suggestionMode === 'phase' ? phase : null}
                                        answers={overview.answers}
                                        todayEnergy={isGuest ? guestCheckin.energy : checkin.log.energyLevel}
                                        showMovement={showMovementRecs}
                                        showFood={showNutritionRecs}
                                        order={care.moduleOrder}
                                    />
                                </div>
                            </section>
                        )}

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-4">
                            <TodayNumbers />
                            <EnergyWeekCard checkin={checkin} guestEnergy={guestCheckin.energy} />
                        </div>
                    </>
                )}

                <footer className="pt-2 flex flex-wrap items-center justify-between gap-x-8 gap-y-2">
                    <p className="text-[15px] text-muted-foreground max-w-[70ch]">{text.disclaimer}</p>
                    {authReady && !isGuest && !difficultDay.active && (
                        <div className="flex flex-wrap gap-x-6">
                            <Link href="/trends#weekly-summary" className={quietLink}>{es ? 'Resumen semanal' : 'Weekly summary'}</Link>
                            <Link href="/garden" prefetch={false} className={quietLink}>{es ? 'Mi jardín' : 'My garden'}</Link>
                            <Link href="/log" className={quietLink}>{es ? 'Registro completo' : 'Full log'}</Link>
                        </div>
                    )}
                </footer>
            </div>
        </div>
    );
};

export default Dashboard;
