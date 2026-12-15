'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { View, CyclePhase } from '@/types';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { useCycleOverview } from '@/hooks/useCycleOverview';
import { CycleHero, type PhaseName } from './components/CycleHero';
import { TodayNumbers } from './components/TodayNumbers';
import { PhaseRecommendations } from './components/PhaseRecommendations';
import { AppointmentBanner } from './components/AppointmentBanner';
import { ProfileNudge } from './components/ProfileNudge';
import { PmosDailySummaryCard } from './components/PmosDailySummaryCard';
import { FertilityWindowCard, PregnancyHero } from '@/features/pregnancy/PregnancyCards';
import { PhaseExplorer } from './components/PhaseExplorer';
import { useGuest } from '@/hooks/useGuest';
import { getPendingSyncCount } from '@/lib/offlineHelpers';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { useAppStore } from '@/stores/appStore';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { dashboardText } from './dashboardText';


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
const GUEST_CHECKIN_COPY = {
    es: {
        title: 'Registro rápido de prueba',
        subtitle: 'Prueba cómo se siente registrar tu día; se guarda solo en esta sesión.',
        moodLabel: 'Ánimo',
        moods: ['Tranquila', 'Con energía', 'Cansada', 'Sensible'],
        energyLabel: 'Energía hoy',
        energies: [
            { label: 'Baja', value: 3 },
            { label: 'Media', value: 6 },
            { label: 'Alta', value: 9 },
        ],
        save: 'Guardar prueba',
        cancel: 'Cancelar',
        saved: (mood: string, energyLabel: string) => `Prueba guardada en esta sesión (${mood} · energía ${energyLabel.toLowerCase()}).`,
        createAccount: 'Crear cuenta para guardar tu historial',
    },
    en: {
        title: 'Quick sample check-in',
        subtitle: 'Try logging how you feel today; saved in memory for this session only.',
        moodLabel: 'Mood',
        moods: ['Calm', 'Energized', 'Tired', 'Sensitive'],
        energyLabel: 'Energy today',
        energies: [
            { label: 'Low', value: 3 },
            { label: 'Medium', value: 6 },
            { label: 'High', value: 9 },
        ],
        save: 'Save sample',
        cancel: 'Cancel',
        saved: (mood: string, energyLabel: string) => `Sample saved for this session (${mood} · ${energyLabel.toLowerCase()} energy).`,
        createAccount: 'Create account to keep your history',
    },
} as const;

const Dashboard: React.FC<DashboardProps> = ({ userName }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const gc = GUEST_CHECKIN_COPY[lang];
    const overview = useCycleOverview();
    const { isGuest, promptSignup } = useGuest();
    const userId = useAppStore((s) => s.user?.id);
    const [previewPhase, setPreviewPhase] = useState<PhaseName | null>(null);
    const [guestCheckinOpen, setGuestCheckinOpen] = useState(false);
    const [draftMood, setDraftMood] = useState<string>(gc.moods[0]);
    const [draftEnergy, setDraftEnergy] = useState<number>(6);
    const [guestSaved, setGuestSaved] = useState<{ mood: string; energy: number; energyLabel: string } | null>(null);
    const [online, setOnline] = useState(true);
    const [pendingSync, setPendingSync] = useState(0);
    // Guests see the sample luteal phase; signed-in accounts without a reliable phase get symptom/energy guidance instead.
    const phaseReliable = !!overview.info && !overview.paused && !phaseIsUnreliable({
        ...overview.info,
        hormonal: usesHormonalContraception(overview.answers),
    });
    const phase = overview.info?.phase ?? (isGuest ? CyclePhase.LUTEAL : null);
    const activePhase = previewPhase ?? (phaseReliable || isGuest ? phase : null);
    const explore = !overview.loading && !overview.paused && !overview.info;
    // Formatted after mount: server and client timezones differ, which caused hydration error #418.
    const [now, setNow] = useState<Date | null>(null);
    useEffect(() => setNow(new Date()), []);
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
                    {isGuest ? (
                        <button type="button" onClick={() => setGuestCheckinOpen((value) => !value)}
                          className="w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90">
                            <Icon name="edit_calendar" size={18} /> {logLabel}
                        </button>
                    ) : (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <Link href="/trends#weekly-summary" className="min-h-11 inline-flex items-center gap-2 px-2 text-sm font-semibold text-foreground hover:underline">
                                <Icon name="insights" size={18} /> {lang === 'es' ? 'Resumen semanal' : 'Weekly summary'}
                            </Link>
                            <Link href="/log" className="order-first sm:order-last w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90">
                                <Icon name="edit_calendar" size={18} /> {logLabel}
                            </Link>
                        </div>
                    )}
                </header>
                {isGuest && guestCheckinOpen && (
                    <section aria-label={gc.title} className="bg-card rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 border border-border">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h2 className="text-foreground text-base font-semibold">{gc.title}</h2>
                                <p className="text-xs text-muted-foreground mt-0.5">{gc.subtitle}</p>
                            </div>
                            <button type="button" onClick={() => setGuestCheckinOpen(false)} aria-label={gc.cancel} className="grid place-items-center size-10 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer">
                                <Icon name="close" size={18} />
                            </button>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-4">
                            <div className="flex-1 flex flex-col gap-2">
                                <span className="text-xs font-medium text-muted-foreground">{gc.moodLabel}</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {gc.moods.map((m) => (
                                        <button key={m} type="button" aria-pressed={draftMood === m} onClick={() => setDraftMood(m)}
                                            className={`min-h-10 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${draftMood === m ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-segmented'}`}>
                                            {m}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="flex flex-col gap-2">
                                <span className="text-xs font-medium text-muted-foreground">{gc.energyLabel}</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {gc.energies.map((e) => (
                                        <button key={e.value} type="button" aria-pressed={draftEnergy === e.value} onClick={() => setDraftEnergy(e.value)}
                                            className={`min-h-10 px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${draftEnergy === e.value ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-segmented'}`}>
                                            {e.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                            <button type="button" onClick={() => setGuestCheckinOpen(false)} className="min-h-10 px-4 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer">{gc.cancel}</button>
                            <button type="button" onClick={() => {
                                const energyLabel = gc.energies.find((x) => x.value === draftEnergy)?.label ?? gc.energies[1].label;
                                setGuestSaved({ mood: draftMood, energy: draftEnergy, energyLabel });
                                setGuestCheckinOpen(false);
                            }} className="min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer">
                                {gc.save}
                            </button>
                        </div>
                    </section>
                )}
                {isGuest && guestSaved && !guestCheckinOpen && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 text-xs text-foreground border border-border">
                        <span>{gc.saved(guestSaved.mood, guestSaved.energyLabel)}</span>
                        <button type="button" onClick={promptSignup} className="min-h-10 px-2 font-semibold text-vino-light hover:underline cursor-pointer">
                            {gc.createAccount}
                        </button>
                    </div>
                )}
                <AppointmentBanner />
                <ProfileNudge overview={overview} lang={lang} />
                {!overview.paused && <PmosDailySummaryCard heightCm={overview.heightCm} onOpenGuestCheckin={() => setGuestCheckinOpen(true)} />}
                <div className="grid gap-6 lg:grid-cols-2">
                    <div className="flex flex-col gap-6 min-w-0 [&>*:first-child]:flex-1">
                        {overview.paused
                            ? <PregnancyHero overview={overview} lang={lang} />
                            : <CycleHero overview={overview} previewPhase={previewPhase} onPreviewPhase={setPreviewPhase} />}
                        <FertilityWindowCard overview={overview} lang={lang} />
                    </div>
                    <TodayNumbers guestTodayEnergy={guestSaved?.energy ?? null} phase={activePhase} />
                </div>
                {!overview.paused && (
                    <div className="grid gap-6 lg:grid-cols-2">
                        <PhaseRecommendations phase={activePhase} answers={overview.answers} todayEnergy={guestSaved?.energy ?? null} />
                    </div>
                )}
                {explore && <PhaseExplorer answers={overview.answers} showRecommendations={false} />}
                <footer className="pt-2 text-center">
                    <p className="text-xs text-muted-foreground mx-auto text-pretty">{text.disclaimer}</p>
                </footer>
            </div>
        </div>
    );
};

export default Dashboard;
