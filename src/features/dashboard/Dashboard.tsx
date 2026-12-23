'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { View, CyclePhase } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { useCycleOverview } from '@/hooks/useCycleOverview';
import { CycleHero, type PhaseName } from './components/CycleHero';
import { TodayNumbers } from './components/TodayNumbers';
import { TodayAgendaCard } from './components/TodayAgendaCard';
import { PhaseRecommendations } from './components/PhaseRecommendations';
import { AppointmentBanner } from './components/AppointmentBanner';
import { ProfileNudge } from './components/ProfileNudge';
import { PmosDailySummaryCard, type GuestCheckinDraft } from './components/PmosDailySummaryCard';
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
import { DifficultDayBanner } from './components/DifficultDayBanner';
import { dashboardText } from './dashboardText';
import { useCarePrefs } from '@/hooks/useCarePrefs';
import { resolveSuggestionMode } from '@/lib/carePrefs';


interface DashboardProps {
    onNavigate: (view: View) => void;
    userName?: string;
}

/** Title of one of the three blocks of the home screen. */
const BlockTitle: React.FC<{ id: string; hidden?: boolean; children: React.ReactNode }> = ({ id, hidden = false, children }) => (
    <h2 id={id} className={hidden ? 'sr-only' : 'text-foreground text-lg sm:text-xl font-semibold tracking-tight'}>{children}</h2>
);

const HEADER_LINK = 'min-h-11 inline-flex items-center gap-2 px-2 text-[13px] sm:text-sm font-semibold text-foreground hover:underline';

/**
 * Three blocks: Today (everything you log daily: how you feel, your day and your numbers),
 * Your cycle, and For you (suggestions). Other screens are reached from the menu.
 */
const Dashboard: React.FC<DashboardProps> = ({ userName }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const overview = useCycleOverview();
    const { isGuest, promptSignup } = useGuest();
    const checkin = useTodayCheckin();
    const care = useCarePrefs();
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
    }, [userId, overview.answers]);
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
    useEffect(() => setNow(new Date()), []);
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
    const logLabel = lang === 'es' ? 'Registrar cómo te sientes hoy' : 'Log how you feel today';
    const syncLabel = !online
        ? (lang === 'es' ? 'Sin conexión · tus registros guardados aquí' : 'Offline · your logs saved here')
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
    const showTodaySummary =
        !overview.paused &&
        (!customFocus ||
            isPmosMode ||
            hasFocusArea(overview.answers, 'symptoms') ||
            hasFocusArea(overview.answers, 'medications') ||
            hasFocusArea(overview.answers, 'wellbeing'));
    // Takes page space only when it matters today; otherwise the mode is one button in the header.
    const difficultDayBanner = !isGuest && (
        <DifficultDayBanner
            active={difficultDay.active}
            lang={lang}
            onEnter={() => setDifficultDay(setDifficultDayMode(userId, true, 'suggested'))}
            onExit={() => setDifficultDay(setDifficultDayMode(userId, false, 'manual'))}
        />
    );
    // No phase to lean on: say once, above both cards, what the suggestions are based on.
    const followsSymptoms = !activePhase && suggestionMode !== 'schedule' && suggestionMode !== 'manual';
    const recommendationCards = overview.paused ? 0 : Number(showMovementRecs) + Number(showNutritionRecs);

    return (
        <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 flex flex-col gap-4 sm:gap-6 pb-[calc(9rem+env(safe-area-inset-bottom))] sm:pb-36">
                <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <h1 className="text-foreground text-2xl sm:text-3xl font-semibold leading-tight tracking-tight">{text.title}</h1>
                            {syncLabel && (
                                <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-durazno-soft text-durazno-ink px-3 py-1 text-xs font-semibold">
                                    <Icon name={online ? 'sync' : 'cloud_off'} size={14} />
                                    {syncLabel}
                                </span>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-muted-foreground text-sm first-letter:uppercase">{[firstName ? text.greeting(firstName) : '', today].filter(Boolean).join(' · ')}</p>
                            {isGuest && (
                                <span className="inline-flex items-center rounded-full bg-muted border border-border px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                                    {text.sample}
                                </span>
                            )}
                        </div>
                    </div>
                    {!authReady ? (
                        <div className="min-h-11" aria-hidden="true" />
                    ) : isGuest ? (
                        overview.paused ? (
                            <Link
                                href="/log"
                                className="w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90"
                            >
                                <Icon name="edit_calendar" size={18} /> {logLabel}
                            </Link>
                        ) : null
                    ) : (
                        <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-3 -mx-2 sm:mx-0">
                            <Link href="/trends#weekly-summary" className={HEADER_LINK}>
                                <Icon name="insights" size={18} className="max-sm:hidden" /> {lang === 'es' ? 'Resumen semanal' : 'Weekly summary'}
                            </Link>
                            <Link href="/garden" prefetch={false} className={HEADER_LINK}>
                                <Icon name="local_florist" size={18} className="max-sm:hidden" /> {lang === 'es' ? 'Mi jardín' : 'My garden'}
                            </Link>
                            {!difficultDay.active && !suggestDifficultDay && (
                                <button
                                    type="button"
                                    onClick={() => setDifficultDay(setDifficultDayMode(userId, true, 'manual'))}
                                    title={lang === 'es' ? 'Si hoy cuesta más de lo normal, puedes simplificar la pantalla.' : 'If today feels heavier than usual, you can simplify this view.'}
                                    className={`${HEADER_LINK} cursor-pointer`}
                                >
                                    <Icon name="bedtime" size={18} className="max-sm:hidden" /> {lang === 'es' ? 'Modo días difíciles' : 'Difficult day mode'}
                                </button>
                            )}
                            {overview.paused && (
                                <Link href="/log" className="order-first sm:order-last w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90">
                                    <Icon name="edit_calendar" size={18} /> {logLabel}
                                </Link>
                            )}
                        </div>
                    )}
                </header>
                <section aria-labelledby="home-today" className="flex flex-col gap-4 sm:gap-6">
                    <BlockTitle id="home-today" hidden>{lang === 'es' ? 'Hoy' : 'Today'}</BlockTitle>
                    <AppointmentBanner />
                    {(difficultDay.active || suggestDifficultDay) && difficultDayBanner}
                    <div className={`grid grid-cols-1 gap-4 sm:gap-6 ${!difficultDay.active && showTodaySummary ? 'xl:grid-cols-2' : ''}`}>
                        {showTodaySummary && (
                            <PmosDailySummaryCard
                                heightCm={overview.heightCm}
                                isPmos={isPmosMode}
                                checkin={checkin}
                                guestCheckin={guestCheckin}
                                onGuestCheckinChange={setGuestCheckin}
                                onPromptSignup={promptSignup}
                            />
                        )}
                        {!difficultDay.active && (
                            <TodayNumbers
                                guestTodayEnergy={guestCheckin.energy}
                                onGuestEnergyPick={(value) => setGuestCheckin((prev) => ({ ...prev, energy: value }))}
                                phase={activePhase}
                                showEnergyPicker={!showTodaySummary}
                            />
                        )}
                    </div>
                    <TodayAgendaCard difficultDay={difficultDay.active} hideCheckin={showTodaySummary && !difficultDay.active} />
                    {!difficultDay.active && <ProfileNudge overview={overview} lang={lang} />}
                </section>
                {!difficultDay.active && (
                    <>
                        <section aria-labelledby="home-cycle" className="flex flex-col gap-4 sm:gap-6">
                            <BlockTitle id="home-cycle" hidden>
                                {overview.paused ? (lang === 'es' ? 'Tu embarazo' : 'Your pregnancy') : (lang === 'es' ? 'Tu ciclo' : 'Your cycle')}
                            </BlockTitle>
                            {overview.paused
                                ? <PregnancyHero overview={overview} lang={lang} />
                                : <CycleHero overview={overview} previewPhase={previewPhase} onPreviewPhase={setPreviewPhase} />}
                            <FertilityWindowCard overview={overview} lang={lang} />
                        </section>
                        {recommendationCards > 0 && (
                            <section aria-labelledby="home-for-you" className="flex flex-col gap-3 sm:gap-4">
                                <div className="flex flex-col gap-0.5">
                                    <BlockTitle id="home-for-you">{lang === 'es' ? 'Para ti' : 'For you'}</BlockTitle>
                                    {followsSymptoms && (
                                        <p className="text-sm text-muted-foreground text-pretty">
                                            {lang === 'es' ? 'Según tus síntomas y tu energía de hoy.' : 'Based on your symptoms and energy today.'}
                                        </p>
                                    )}
                                </div>
                                <div className={`grid gap-4 sm:gap-6 items-start ${recommendationCards > 1 ? 'lg:grid-cols-2' : ''}`}>
                                    <PhaseRecommendations
                                        phase={activePhase}
                                        answers={overview.answers}
                                        todayEnergy={isGuest ? guestCheckin.energy : checkin.log.energyLevel}
                                        showMovement={showMovementRecs}
                                        showFood={showNutritionRecs}
                                        suggestionMode={suggestionMode}
                                        order={care.moduleOrder}
                                    />
                                </div>
                            </section>
                        )}
                    </>
                )}
                <footer className="pt-2 text-center">
                    <p className="text-xs text-muted-foreground mx-auto text-pretty">{text.disclaimer}</p>
                </footer>
            </div>
        </div>
    );
};

export default Dashboard;
