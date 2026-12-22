'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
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
        close: 'Cerrar',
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
        close: 'Close',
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

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [onClose]);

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

    return createPortal(
        <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="post-workout-feel-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-lg max-h-[90dvh] bg-card border border-border rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            >
                <header className="flex items-start justify-between gap-3 p-4 sm:p-6 border-b border-border">
                    <div className="min-w-0 flex flex-col gap-1">
                        <h2 id="post-workout-feel-title" className="text-lg sm:text-xl font-semibold text-foreground leading-tight">
                            {tx.title}
                        </h2>
                        <p className="text-sm text-muted-foreground text-pretty">{workout.title}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={tx.close}
                        className="size-10 -mr-2 grid place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
                    >
                        <Icon name="close" size={20} />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-5">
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

                    <div className="flex items-center justify-end gap-2 pt-1">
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
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default PostWorkoutFeelModal;
