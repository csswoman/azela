'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useMedications, localDateString } from '@/hooks/useMedications';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { loadDay, type MealEntry } from '@/services/plannerService';
import { scoresFromEntry, symptomLabel } from '@/lib/pmos/symptomCatalog';
import { dashboardText } from '../dashboardText';
import { summarizePostMealGlucoseToday } from '../todaySummary';

const COPY = {
    es: {
        region: 'Resumen diario de SOMP',
        symptomsTitle: 'Síntomas y piel hoy',
        guestSymptoms: 'Fatiga leve · piel estable',
        noSymptoms: 'Sin molestias en los síntomas evaluados',
        unrated: 'Síntomas sin evaluar',
        edit: 'Editar síntomas',
        rate: 'Registrar síntomas',
        markDose: (name: string, time: string) => `Marcar ${name} (${time})`,
        allTaken: 'Todas las tomas de hoy listas',
        sampleMeds: 'Ejemplo: 1 de 2 tomas hechas',
        medError: 'No se pudo guardar la toma.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Abrir checklist de medicación',
        addMed: 'Añadir medicación',
        glucoseTitle: 'Glucosa tras comidas',
        guestGlucose: 'Ejemplo: 112 mg/dL · Desayuno',
        guestGlucoseHidden: 'Ejemplo: registrada · Desayuno',
        dosesLeft: 'Quedan tomas por marcar',
        sampleMedsHidden: 'Ejemplo: quedan tomas por marcar',
        andMore: ' y más',
        glucoseView: 'Ver lecturas',
        glucoseLog: 'Registrar glucosa',
        pmosKit: 'SOMP',
    },
    en: {
        region: 'Daily PMOS summary',
        symptomsTitle: 'Symptoms & skin today',
        guestSymptoms: 'Mild fatigue · stable skin',
        noSymptoms: 'No symptoms among those rated',
        unrated: 'Symptoms not rated',
        edit: 'Edit symptoms',
        rate: 'Log symptoms',
        markDose: (name: string, time: string) => `Take ${name} (${time})`,
        allTaken: 'All doses taken today',
        sampleMeds: 'Sample: 1 of 2 doses taken',
        medError: 'Could not save dose.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Open medication checklist',
        addMed: 'Add medication',
        glucoseTitle: 'Post-meal glucose',
        guestGlucose: 'Sample: 112 mg/dL · Breakfast',
        guestGlucoseHidden: 'Sample: logged · Breakfast',
        dosesLeft: 'Doses left to mark',
        sampleMedsHidden: 'Sample: doses left to mark',
        andMore: ' and more',
        glucoseView: 'View readings',
        glucoseLog: 'Log glucose',
        pmosKit: 'PMOS',
    },
} as const;

export const PmosTodayBar: React.FC<{ onOpenGuestCheckin?: () => void }> = ({ onOpenGuestCheckin }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const c = COPY[lang];
    const { isGuest } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
    const { todayEntry, loading: symLoading } = usePMOSSymptoms(14);
    const meds = useMedications();
    const { entries: metricEntries, loading: metricsLoading } = usePMOSMetrics();
    const recordsRevision = useRecordsRevision();
    const today = localDateString();
    const [doneMeals, setDoneMeals] = useState<MealEntry[]>([]);
    const [busyDose, setBusyDose] = useState(false);
    const [doseErr, setDoseErr] = useState(false);

    useEffect(() => {
        if (isGuest) { setDoneMeals([]); return; }
        let live = true;
        const load = () => {
            void loadDay(today)
                .then((d) => { if (live) setDoneMeals(d.meals.filter((m) => m.done)); })
                .catch(() => { if (live) setDoneMeals([]); });
        };
        load();
        window.addEventListener(TODAY_CHANGED_EVENT, load);
        return () => {
            live = false;
            window.removeEventListener(TODAY_CHANGED_EVENT, load);
        };
    }, [isGuest, today, recordsRevision]);

    const scores = useMemo(() => scoresFromEntry(todayEntry ?? {}), [todayEntry]);
    const activeSymptoms = useMemo(() => {
        return Object.entries(scores)
            .filter(([, v]) => typeof v === 'number' && v > 0)
            .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
            .map(([k]) => symptomLabel(k, lang));
    }, [scores, lang]);

    const takenCount = useMemo(
        () => meds.todayDoses.filter((d) => meds.isTaken(d.med.id, d.time)).length,
        [meds],
    );
    const nextDose = useMemo(
        () => meds.todayDoses.find((d) => !meds.isTaken(d.med.id, d.time)) ?? null,
        [meds],
    );

    const glucoseSummary = useMemo(
        () => summarizePostMealGlucoseToday(metricEntries, today, lang, doneMeals, hideNumbers),
        [metricEntries, today, lang, doneMeals, hideNumbers],
    );

    const handleMarkNext = async () => {
        if (!nextDose || busyDose) return;
        setBusyDose(true);
        setDoseErr(false);
        try {
            await meds.setTaken(nextDose.med.id, nextDose.time, true);
        } catch {
            setDoseErr(true);
        } finally {
            setBusyDose(false);
        }
    };

    const hasRatings = Object.keys(scores).length > 0;
    const symptomSummary = isGuest
        ? c.guestSymptoms
        : symLoading
            ? '…'
            : activeSymptoms.length > 0
                ? `${activeSymptoms.slice(0, 2).join(' · ')}${activeSymptoms.length > 2 ? (hideNumbers ? c.andMore : ` +${activeSymptoms.length - 2}`) : ''}`
                : hasRatings ? c.noSymptoms : c.unrated;

    return (
        <section aria-label={c.region} className="bg-card rounded-[28px] border border-border px-4 py-3.5 sm:px-6 sm:py-4 grid grid-cols-1 lg:grid-cols-3 gap-3.5 lg:gap-5">
            <div className="flex items-center justify-between gap-3 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="size-10 rounded-full bg-rosa-soft text-vino flex items-center justify-center shrink-0" aria-hidden="true">
                        <Icon name="monitor_heart" size={18} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{c.symptomsTitle}</p>
                        <p className="text-sm font-semibold text-foreground truncate">{symptomSummary}</p>
                    </div>
                </div>
                {isGuest ? (
                    <button
                        type="button"
                        onClick={onOpenGuestCheckin}
                        className="shrink-0 inline-flex items-center min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented cursor-pointer transition-colors"
                    >
                        {text.logCta}
                    </button>
                ) : (
                    <Link
                        href="/log#log-card-symptoms"
                        className="shrink-0 inline-flex items-center min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
                    >
                        {hasRatings ? c.edit : c.rate}
                    </Link>
                )}
            </div>

            <div className="flex items-center justify-between gap-2.5 min-w-0 lg:border-l lg:border-border-separator lg:pl-5">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="size-10 rounded-full bg-verde-soft text-verde-ink flex items-center justify-center shrink-0" aria-hidden="true">
                        <Icon name="medication" size={18} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{text.medsTitle}</p>
                        <p className="text-sm font-semibold text-foreground truncate tabular-nums">
                            {isGuest
                                ? (hideNumbers ? c.sampleMedsHidden : c.sampleMeds)
                                : meds.loading
                                    ? '…'
                                    : meds.todayDoses.length === 0
                                        ? text.medsNone
                                        : takenCount === meds.todayDoses.length
                                            ? c.allTaken
                                            : hideNumbers ? c.dosesLeft : text.medsProgress(takenCount, meds.todayDoses.length)}
                        </p>
                        {doseErr && <p role="alert" className="text-xs text-destructive">{c.medError}</p>}
                    </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    {isGuest ? (
                        <Link
                            href="/pmos"
                            className="inline-flex items-center min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
                        >
                            {c.pmosKit}
                        </Link>
                    ) : nextDose ? (
                        <>
                            <button
                                type="button"
                                onClick={handleMarkNext}
                                disabled={busyDose}
                                className="inline-flex items-center gap-1 min-h-10 px-3 rounded-full bg-verde-soft text-verde-ink text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer transition-opacity max-w-[9.5rem]"
                            >
                                <Icon name="check" size={15} />
                                <span className="truncate">{c.markDose(nextDose.med.name, nextDose.time)}</span>
                            </button>
                            <Link
                                href="/log?tab=meds"
                                aria-label={c.medChecklistAria}
                                className="inline-flex items-center min-h-10 px-3 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
                            >
                                {c.medChecklist}
                            </Link>
                        </>
                    ) : (
                        <Link
                            href="/log?tab=meds"
                            className="inline-flex items-center min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
                        >
                            {meds.todayDoses.length === 0 ? c.addMed : c.medChecklist}
                        </Link>
                    )}
                </div>
            </div>

            <div className="flex items-center justify-between gap-3 min-w-0 lg:border-l lg:border-border-separator lg:pl-5">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="size-10 rounded-full bg-durazno-soft text-durazno-ink flex items-center justify-center shrink-0" aria-hidden="true">
                        <Icon name="glucose" size={18} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-xs font-medium text-muted-foreground">{c.glucoseTitle}</p>
                        <p className="text-sm font-semibold text-foreground truncate tabular-nums">
                            {isGuest
                                ? (hideNumbers ? c.guestGlucoseHidden : c.guestGlucose)
                                : metricsLoading
                                    ? '…'
                                    : glucoseSummary.summary}
                        </p>
                    </div>
                </div>
                <Link
                    href="/pmos?tab=labs"
                    className="shrink-0 inline-flex items-center min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-segmented transition-colors"
                >
                    {isGuest || glucoseSummary.hasReadings ? c.glucoseView : c.glucoseLog}
                </Link>
            </div>
        </section>
    );
};
