'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { formatNotesWithEnergy } from '@/lib/exercise/adaptiveMovement';
import { saveWorkoutLogOffline } from '@/lib/offlineHelpers';
import { syncAll } from '@/hooks/useOfflineSync';
import { supabase } from '@/lib/supabase';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import type { WorkoutEntry } from '@/services/plannerService';

interface Props {
    isEs: boolean;
    workout: WorkoutEntry;
    /** Pre-filled from today's check-in when available (1-10). */
    initialEnergyBefore?: number | null;
    phase?: string | null;
    /** When provided, delegates saving to the caller (e.g. RoutinePlayer) instead of inserting a duplicate log. */
    onSubmitFeel?: (payload: { feeling: number; energyBefore: number | null; energyAfter: number | null }) => Promise<void>;
    onClose: () => void;
    onSaved?: () => void;
}

const FEELINGS = [
    { value: 1, es: 'Agotada', en: 'Drained', icon: 'sentiment_very_dissatisfied' },
    { value: 2, es: 'Cansada', en: 'Tired', icon: 'sentiment_dissatisfied' },
    { value: 3, es: 'Bien', en: 'Okay', icon: 'sentiment_neutral' },
    { value: 4, es: 'Con energía', en: 'Energized', icon: 'sentiment_satisfied' },
    { value: 5, es: 'Genial', en: 'Great', icon: 'sentiment_very_satisfied' },
];

const COPY = {
    es: {
        title: '¿Cómo te sentiste?',
        subtitle: 'Opcional. Ayuda a ver qué actividades suelen sentarte mejor.',
        skip: 'Omitir',
        save: 'Guardar',
        saving: 'Guardando…',
        energyBefore: 'Energía antes (opcional)',
        energyAfter: 'Energía después (opcional)',
        scaleHint: '1 = muy baja · 10 = muy alta',
        error: 'No se pudo guardar. Inténtalo de nuevo.',
    },
    en: {
        title: 'How did you feel?',
        subtitle: 'Optional. Helps notice which activities tend to feel best for you.',
        skip: 'Skip',
        save: 'Save',
        saving: 'Saving…',
        energyBefore: 'Energy before (optional)',
        energyAfter: 'Energy after (optional)',
        scaleHint: '1 = very low · 10 = very high',
        error: 'Could not save. Please try again.',
    },
};

export const PostWorkoutFeelModal: React.FC<Props> = ({
    isEs,
    workout,
    initialEnergyBefore = null,
    phase = null,
    onSubmitFeel,
    onClose,
    onSaved,
}) => {
    const lang = isEs ? 'es' : 'en';
    const tx = COPY[lang];
    const [feeling, setFeeling] = useState<number>(3);
    const [energyBefore, setEnergyBefore] = useState<number | null>(initialEnergyBefore);
    const [energyAfter, setEnergyAfter] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const save = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            if (onSubmitFeel) {
                await onSubmitFeel({ feeling, energyBefore, energyAfter });
                onSaved?.();
                onClose();
                return;
            }
            const { data: { session } } = await supabase.auth.getSession();
            const userId = session?.user?.id;
            if (!userId) {
                onClose();
                return;
            }
            const notes = formatNotesWithEnergy(null, energyBefore, energyAfter);
            await saveWorkoutLogOffline({
                userId,
                date: workout.date,
                exercise: workout.title,
                sets: null,
                weightKg: null,
                durationMinutes: workout.durationMinutes,
                feeling,
                notes,
                phase,
                source: workout.kind === 'video' ? 'video' : 'quick',
                refId: workout.videoId,
                refName: workout.title,
            });
            if (navigator.onLine) await syncAll();
            window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
            window.dispatchEvent(new Event(TODAY_CHANGED_EVENT));
            onSaved?.();
            onClose();
        } catch {
            setError(tx.error);
        } finally {
            setBusy(false);
        }
    };

    const renderScale = (value: number | null, onChange: (n: number | null) => void, label: string) => (
        <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">{label}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{value != null ? `${value}/10` : tx.scaleHint}</span>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5" role="group" aria-label={label}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
                    const active = value === n;
                    return (
                        <button
                            key={n}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChange(active ? null : n)}
                            className={`min-h-10 rounded-xl text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                                active
                                    ? 'bg-rosa-soft text-vino border-[1.5px] border-rosa'
                                    : 'bg-muted text-foreground border border-transparent hover:border-rosa/40'
                            }`}
                        >
                            {n}
                        </button>
                    );
                })}
            </div>
        </div>
    );

    return (
        <Dialog
            title={tx.title}
            description={workout.title}
            onClose={onClose}
            bodyClassName="flex flex-col gap-5"
            footer={
                <div className="flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                    >
                        {tx.skip}
                    </button>
                    <button
                        type="button"
                        disabled={busy}
                        onClick={save}
                        className="min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50"
                    >
                        {busy ? tx.saving : tx.save}
                    </button>
                </div>
            }
        >
            <p className="text-sm text-muted-foreground text-pretty">{tx.subtitle}</p>

            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label={tx.title}>
                {FEELINGS.map((f) => {
                    const active = feeling === f.value;
                    return (
                        <button
                            key={f.value}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setFeeling(f.value)}
                            className={`flex flex-col items-center justify-center gap-1 min-h-16 px-1 py-2 rounded-2xl transition-colors cursor-pointer ${
                                active
                                    ? 'bg-rosa-soft text-vino border-[1.5px] border-rosa'
                                    : 'bg-muted text-muted-foreground border border-transparent hover:text-foreground'
                            }`}
                        >
                            <Icon name={f.icon} size={24} />
                            <span className="text-xs font-medium leading-tight text-center">{isEs ? f.es : f.en}</span>
                        </button>
                    );
                })}
            </div>

            {renderScale(energyBefore, setEnergyBefore, tx.energyBefore)}
            {renderScale(energyAfter, setEnergyAfter, tx.energyAfter)}

            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </Dialog>
    );
};

export default PostWorkoutFeelModal;
