'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { useMedications } from '@/hooks/useMedications';
import type { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useScreeningOverrides } from '@/hooks/useScreeningOverrides';
import { weightSeries } from '@/lib/health/dailyMeasurements';
import { isOnMetformin } from '@/lib/pmos/metformin';
import { bloodPressureCategory } from '@/lib/pmos/metrics';
import { bmi, screeningPlan } from '@/lib/pmos/screening';
import { supabase } from '@/lib/supabase';
import { attentionHeadline, pmosAttention, type AttentionDose, type AttentionItem } from '../pmosAttention';

const MAX_ROWS = 3;
const COPY = {
    es: { error: 'No pudimos revisar tus pendientes. Revisa tu conexión.', log: 'Registrar', take: 'Marcar', all: 'Ver todos', loading: 'Revisando tus pendientes…' },
    en: { error: 'We could not check what is pending. Check your connection.', log: 'Log', take: 'Mark', all: 'See all', loading: 'Checking what is pending…' },
} as const;

interface LabRow { date: string; marker: string; value: number }

const clock = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** The conclusion and its rows, without data access. `items` null = still loading. */
export const AttentionList: React.FC<{
    items: AttentionItem[] | null; failed: boolean; dosesLater: boolean; lang: 'es' | 'en'; hideNumbers: boolean; busy: boolean;
    onTakeDose: (dose: AttentionDose) => void;
}> = ({ items, failed, dosesLater, lang, hideNumbers, busy, onTakeDose }) => {
    const c = COPY[lang];
    // Without all the data there is no conclusion to give.
    if (failed) return <p role="alert" className="text-sm text-destructive">{c.error}</p>;
    if (!items) return <p className="text-sm text-muted-foreground">{c.loading}</p>;
    const action = 'shrink-0 inline-flex items-center min-h-10 px-3.5 rounded-full bg-card text-foreground text-xs font-semibold hover:bg-segmented transition-colors';
    return (
        <div className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
                {items.length === 0 && <Icon name="check_circle" size={20} className="shrink-0 text-verde-ink" />}
                {attentionHeadline({ count: items.length, dosesLater, lang, hideNumbers })}
            </h2>
            {items.length > 0 && (
                <ul className="grid gap-2 lg:grid-cols-3">
                    {items.slice(0, MAX_ROWS).map((item) => (
                        <li key={item.key} className={`flex items-center justify-between gap-3 rounded-2xl py-1.5 pl-4 pr-1.5 text-sm ${item.tone === 'due' ? 'bg-durazno-soft text-durazno-ink' : 'bg-muted text-foreground'}`}>
                            <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{item.text}</span>
                            {item.kind === 'dose'
                                ? <button type="button" disabled={busy} onClick={() => onTakeDose(item.dose)} aria-label={`${c.take} ${item.text}`} className={`${action} cursor-pointer disabled:opacity-60`}>{c.take}</button>
                                : <Link href={item.href} aria-label={`${c.log}: ${item.text}`} className={action}>{c.log}</Link>}
                        </li>
                    ))}
                </ul>
            )}
            {items.length > MAX_ROWS && (
                <Link href="/pmos" className="self-start inline-flex items-center min-h-10 text-sm font-semibold text-vino underline underline-offset-4">{c.all}</Link>
            )}
        </div>
    );
};

/** Reads lab results and turns checks and today's doses into the dashboard's conclusion. */
export const PmosAttention: React.FC<{
    userId: string; heightCm: number | null; today: string; lang: 'es' | 'en'; hideNumbers: boolean; busy: boolean;
    meds: ReturnType<typeof useMedications>; metrics: Pick<ReturnType<typeof usePMOSMetrics>, 'entries' | 'healthWeights' | 'loading' | 'error'>;
    onTakeDose: (dose: AttentionDose) => void;
}> = ({ userId, heightCm, today, lang, hideNumbers, busy, meds, metrics, onTakeDose }) => {
    const revision = useRecordsRevision();
    const { overrides } = useScreeningOverrides();
    const [labs, setLabs] = useState<LabRow[] | null>(null);
    const [labsFailed, setLabsFailed] = useState(false);
    const [now, setNow] = useState(clock);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(clock()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const { data, error } = await supabase.from('lab_results').select('date,marker,value').eq('user_id', userId);
            if (cancelled) return;
            setLabsFailed(!!error || !data);
            setLabs(error || !data ? null : data.map((r) => ({ date: String(r.date).slice(0, 10), marker: String(r.marker), value: Number(r.value) })));
        })().catch(() => { if (!cancelled) { setLabs(null); setLabsFailed(true); } });
        return () => { cancelled = true; };
    }, [userId, revision]);

    const { entries, healthWeights } = metrics;
    const { medications } = meds;
    const plan = useMemo(() => {
        if (!labs) return null;
        const pressure = entries.filter((m) => m.systolic != null && m.diastolic != null).sort((a, b) => a.date.localeCompare(b.date));
        const latest = pressure.at(-1);
        return screeningPlan({
            labs,
            bloodPressureDates: pressure.map((m) => m.date),
            onMetformin: isOnMetformin(medications),
            risk: {
                bmi: bmi(heightCm, weightSeries(entries, healthWeights).at(-1)?.value ?? null),
                highBloodPressure: !!latest && ['stage1', 'stage2'].includes(bloodPressureCategory(Number(latest.systolic), Number(latest.diastolic))),
            },
            overrides,
        }, today);
    }, [labs, entries, healthWeights, medications, heightCm, overrides, today]);

    const pendingDoses = meds.todayDoses
        .filter((d) => !meds.isTaken(d.med.id, d.time))
        .map((d) => ({ medicationId: d.med.id, name: d.med.name, time: d.time }));
    const ready = plan && !metrics.loading && !meds.loading;
    const items = ready ? pmosAttention({ plan, pendingDoses, now, lang, hideNumbers }) : null;
    return (
        <AttentionList items={items} failed={labsFailed || !!metrics.error || meds.loadError}
            dosesLater={pendingDoses.some((d) => d.time.slice(0, 5) > now)} lang={lang} hideNumbers={hideNumbers} busy={busy} onTakeDose={onTakeDose} />
    );
};
