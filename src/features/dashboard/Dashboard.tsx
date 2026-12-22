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
    FOCUS_AREA_ICONS,
    getEffectiveFocusAreas,
    hasCustomFocus,
    hasFocusArea,
    resolveHomeSummaryMode,
    usesHormonalContraception,
    type FocusArea,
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

/**
 * Hierarchy: the cycle hero leads, then today's ritual, then a Tracking card (habits/body/week tabs), then phase
 * suggestions beside the cycle numbers and the weekly summary. Without data
 * (guests, new accounts) a phase explorer takes the place of the personal
 * sections so the page still teaches something. Catalog content
 * (articles, recipes, videos) lives on its own pages.
 */
const QUICK_ACTION_META: Record<FocusArea, { href: string; es: string; en: string }> = {
    cycle: { href: '/period-history', es: 'Historial de ciclo', en: 'Cycle history' },
    pmos: { href: '/pmos', es: 'Kit SOMP', en: 'PMOS kit' },
    symptoms: { href: '/log#log-card-symptoms', es: 'Síntomas', en: 'Symptoms' },
    medications: { href: '/medications', es: 'Medicación', en: 'Medication' },
    appointments: { href: '/visit', es: 'Mi consulta', en: 'My visit' },
    nutrition: { href: '/nutrition', es: 'Alimentación', en: 'Nutrition' },
    activity: { href: '/routines', es: 'Actividad física', en: 'Activity' },
    skin: { href: '/skincare', es: 'Mi piel', en: 'My skin' },
    wellbeing: { href: '/log', es: 'Bienestar hoy', en: 'Wellbeing' },
};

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
    const focusToCareModule = (area: FocusArea) =>
        area === 'nutrition' ? 'nutrition' : area === 'activity' ? 'movement' : area === 'skin' ? 'skin' : null;
    const activeFocusAreas = customFocus
        ? getEffectiveFocusAreas(overview.answers).filter((area) => {
            const mod = focusToCareModule(area);
            return !mod || care.getModule(mod).enabled;
        })
        : [];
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
    const modeLinks: Record<HomeSummaryMode, Array<{ href: string; icon: string; es: string; en: string }>> = {
        pmos: [
            { href: '/medications', icon: 'medication', es: 'Tratamientos', en: 'Treatments' },
            { href: '/trends', icon: 'monitoring', es: 'Evolución', en: 'Trends' },
            { href: '/pmos#screening', icon: 'event_available', es: 'Controles', en: 'Controls' },
        ],
        exploring: [
            { href: '/visit', icon: 'help', es: 'Preguntas para consulta', en: 'Visit questions' },
            { href: '/log#log-card-symptoms', icon: 'vital_signs', es: 'Registrar síntomas', en: 'Log symptoms' },
        ],
        variable: [
            { href: '/period-history', icon: 'calendar_month', es: 'Fechas observadas', en: 'Observed dates' },
            { href: '/log', icon: 'bolt', es: 'Energía y síntomas', en: 'Energy & symptoms' },
        ],
        predictable: [
            { href: '/period-history', icon: 'event_available', es: 'Intervalo estimado', en: 'Estimated window' },
            { href: '/trends', icon: 'insights', es: 'Síntomas habituales', en: 'Usual symptoms' },
        ],
        empty: [
            { href: '/log', icon: 'edit_calendar', es: 'Primer registro', en: 'First check-in' },
            { href: '/period-history', icon: 'history', es: 'Añadir historial', en: 'Add history' },
        ],
    };

    return (
        <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-[calc(9rem+env(safe-area-inset-bottom))] sm:pb-36">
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
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <Link href="/trends#weekly-summary" className="min-h-11 inline-flex items-center gap-2 px-2 text-sm font-semibold text-foreground hover:underline">
                                <Icon name="insights" size={18} /> {lang === 'es' ? 'Resumen semanal' : 'Weekly summary'}
                            </Link>
                            <Link href="/garden" prefetch={false} className="min-h-11 inline-flex items-center gap-2 px-2 text-sm font-semibold text-foreground hover:underline">
                                <Icon name="local_florist" size={18} /> {lang === 'es' ? 'Mi jardín' : 'My garden'}
                            </Link>
                            {overview.paused && (
                                <Link href="/log" className="order-first sm:order-last w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90">
                                    <Icon name="edit_calendar" size={18} /> {logLabel}
                                </Link>
                            )}
                        </div>
                    )}
                </header>
                <AppointmentBanner />
                {!isGuest && (
                    <DifficultDayBanner
                        active={difficultDay.active}
                        suggested={suggestDifficultDay}
                        lang={lang}
                        onEnter={(source) => setDifficultDay(setDifficultDayMode(userId, true, source))}
                        onExit={() => setDifficultDay(setDifficultDayMode(userId, false, 'manual'))}
                    />
                )}
                {!difficultDay.active && <ProfileNudge overview={overview} lang={lang} />}
                {!difficultDay.active && customFocus && activeFocusAreas.length > 0 && (
                    <nav
                        aria-label={lang === 'es' ? 'Accesos rápidos' : 'Quick actions'}
                        className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5"
                    >
                        {activeFocusAreas.map((area) => {
                            const item = QUICK_ACTION_META[area];
                            return (
                                <Link
                                    key={area}
                                    href={item.href}
                                    className="shrink-0 inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-card border border-border text-sm font-medium text-foreground hover:bg-segmented transition-colors"
                                >
                                    <Icon name={FOCUS_AREA_ICONS[area]} size={18} className="text-primary" />
                                    <span className="whitespace-nowrap">{item[lang]}</span>
                                </Link>
                            );
                        })}
                        <Link
                            href="/settings#customize"
                            className="shrink-0 inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        >
                            <Icon name="tune" size={16} />
                            <span className="whitespace-nowrap">{lang === 'es' ? 'Personalizar' : 'Customize'}</span>
                        </Link>
                    </nav>
                )}
                {!difficultDay.active && !customFocus && !overview.paused && (
                    <nav
                        aria-label={lang === 'es' ? 'Accesos según tu perfil' : 'Quick links for your profile'}
                        className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5"
                    >
                        {modeLinks[homeMode].map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className="shrink-0 inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-card border border-border text-sm font-medium text-foreground hover:bg-segmented transition-colors"
                            >
                                <Icon name={item.icon} size={18} className="text-primary" />
                                <span className="whitespace-nowrap">{item[lang]}</span>
                            </Link>
                        ))}
                        <Link
                            href="/settings#customize"
                            className="shrink-0 inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                        >
                            <Icon name="tune" size={16} />
                            <span className="whitespace-nowrap">{lang === 'es' ? 'Personalizar' : 'Customize'}</span>
                        </Link>
                    </nav>
                )}
                {showTodaySummary && (
                    <PmosDailySummaryCard
                        heightCm={overview.heightCm}
                        userName={firstName}
                        isPmos={isPmosMode}
                        checkin={checkin}
                        guestCheckin={guestCheckin}
                        onGuestCheckinChange={setGuestCheckin}
                        onPromptSignup={promptSignup}
                    />
                )}
                <TodayAgendaCard difficultDay={difficultDay.active} />
                {!difficultDay.active && (
                    <>
                        <div className="grid gap-6 lg:grid-cols-2">
                            <div className="flex flex-col gap-6 min-w-0 [&>*:first-child]:flex-1">
                                {overview.paused
                                    ? <PregnancyHero overview={overview} lang={lang} />
                                    : <CycleHero overview={overview} previewPhase={previewPhase} onPreviewPhase={setPreviewPhase} />}
                                <FertilityWindowCard overview={overview} lang={lang} />
                            </div>
                            <TodayNumbers
                                guestTodayEnergy={guestCheckin.energy}
                                onGuestEnergyPick={(value) => setGuestCheckin((prev) => ({ ...prev, energy: value }))}
                                phase={activePhase}
                            />
                        </div>
                        {!overview.paused && (showMovementRecs || showNutritionRecs) && (
                            <div className="grid gap-6 lg:grid-cols-2">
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
