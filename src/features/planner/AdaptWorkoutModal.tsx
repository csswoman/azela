'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { addDays, parseISODate } from '@/lib/planner/week';
import {
    buildRestWorkout,
    buildShortenedWorkout,
    pickLighterAlternative,
    pickMobilityAlternative,
    recommendSessionVersion,
    type AdaptiveTarget,
    type DailyStateCheck,
} from '@/lib/exercise/adaptiveMovement';
import { fetchWorkoutVideos } from '@/services/exercisesService';
import type { WorkoutEntry } from '@/services/plannerService';
import type { WorkoutVideo } from '@/types/exercises';

interface Props {
    isEs: boolean;
    workout: WorkoutEntry;
    onApply: (next: AdaptiveTarget) => Promise<void>;
    onMove: (targetDate: string) => Promise<void>;
    onClose: () => void;
}

const COPY = {
    es: {
        title: 'Adaptar entrenamiento',
        subtitle: 'Tu plan se ajusta a cómo estás hoy. Cualquier opción está bien.',
        close: 'Cerrar',
        keep: 'Mantener entrenamiento',
        keepSub: 'Seguir con lo programado tal cual.',
        shorten: 'Reducir duración',
        shortenSub: (from: number | null, to: number) =>
            from ? `De ${from} min a unos ${to} min a tu ritmo.` : `Versión corta de unos ${to} min.`,
        lighter: 'Alternativa de menor intensidad',
        mobility: 'Sustituir por movilidad',
        move: 'Mover a otro día',
        moveSub: 'Pasa este entrenamiento a otro día y deja hoy libre.',
        moveAction: 'Mover a este día',
        rest: 'Descansar',
        restSub: 'Descansar también es parte del cuidado. No se penaliza.',
        saving: 'Guardando…',
        error: 'No se pudo actualizar el plan. Inténtalo de nuevo.',
        tomorrow: 'Mañana',
    },
    en: {
        title: 'Adapt workout',
        subtitle: 'Your plan adjusts to how you feel today. Every option is valid.',
        close: 'Close',
        keep: 'Keep workout',
        keepSub: 'Stick with what is scheduled.',
        shorten: 'Shorten duration',
        shortenSub: (from: number | null, to: number) =>
            from ? `From ${from} min to about ${to} min at your pace.` : `Short version of about ${to} min.`,
        lighter: 'Lower-intensity alternative',
        mobility: 'Swap for mobility',
        move: 'Move to another day',
        moveSub: 'Reschedule this workout and leave today open.',
        moveAction: 'Move to this day',
        rest: 'Rest',
        restSub: 'Rest is part of care too. It is never penalized.',
        saving: 'Saving…',
        error: 'Could not update the plan. Please try again.',
        tomorrow: 'Tomorrow',
    },
};

export const AdaptWorkoutModal: React.FC<Props> = ({ isEs, workout, onApply, onMove, onClose }) => {
    const lang = isEs ? 'es' : 'en';
    const tx = COPY[lang];
    const [videos, setVideos] = useState<WorkoutVideo[]>([]);
    const [showMove, setShowMove] = useState(false);
    const [targetDate, setTargetDate] = useState(() => addDays(workout.date, 1));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dailyState, setDailyState] = useState<DailyStateCheck>({
        energy: 'medium',
        pain: 'none',
        rested: true,
        availableMinutes: workout.durationMinutes,
    });
    const recommendation = useMemo(() => recommendSessionVersion(dailyState), [dailyState]);

    useEffect(() => {
        fetchWorkoutVideos().then(setVideos).catch(() => setVideos([]));
    }, []);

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

    const shortened = useMemo(() => buildShortenedWorkout(workout), [workout]);
    const lighter = useMemo(() => pickLighterAlternative(workout, videos, lang), [workout, videos, lang]);
    const mobility = useMemo(() => pickMobilityAlternative(workout, videos, lang), [workout, videos, lang]);
    const rest = useMemo(() => buildRestWorkout(lang), [lang]);

    const upcomingDays = useMemo(() => {
        return Array.from({ length: 6 }, (_, i) => {
            const iso = addDays(workout.date, i + 1);
            const d = parseISODate(iso);
            const label = i === 0
                ? tx.tomorrow
                : d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' });
            return { iso, label };
        });
    }, [workout.date, lang, tx.tomorrow]);

    const run = async (fn: () => Promise<void>) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await fn();
            onClose();
        } catch {
            setError(tx.error);
        } finally {
            setBusy(false);
        }
    };

    const optionCls =
        'w-full flex items-center gap-3 rounded-2xl border border-border bg-muted/60 hover:bg-rosa-soft/60 hover:border-rosa/40 px-4 py-3 text-left transition-colors cursor-pointer disabled:opacity-50 min-h-[56px]';

    return createPortal(
        <div
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="adapt-workout-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-lg max-h-[90dvh] bg-card border border-border rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            >
                <header className="flex items-start justify-between gap-3 p-4 sm:p-6 border-b border-border">
                    <div className="min-w-0 flex flex-col gap-1">
                        <h2 id="adapt-workout-title" className="text-lg sm:text-xl font-semibold text-foreground leading-tight">
                            {tx.title}
                        </h2>
                        <p className="text-sm text-muted-foreground text-pretty">
                            {workout.title}
                            {workout.durationMinutes ? ` · ${workout.durationMinutes} min` : ''}
                        </p>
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

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-2.5">
                    <p className="text-sm text-muted-foreground pb-1 text-pretty">{tx.subtitle}</p>

                    <details className="rounded-2xl border border-border bg-secondary/50 px-3.5 py-2.5 text-xs">
                        <summary className="cursor-pointer font-semibold text-foreground min-h-8 flex items-center justify-between gap-2">
                            <span>{isEs ? 'Ajustar según energía, dolor, descanso y tiempo' : 'Adjust for energy, pain, rest & time'}</span>
                            <span className="rounded-full bg-rosa-soft text-vino px-2.5 py-0.5 font-semibold">
                                {recommendation.label[lang]}
                            </span>
                        </summary>
                        <div className="mt-2.5 flex flex-col gap-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="w-16 font-semibold text-muted-foreground">{isEs ? 'Energía' : 'Energy'}</span>
                                {(['low', 'medium', 'high'] as const).map((level) => (
                                    <button
                                        key={level}
                                        type="button"
                                        aria-pressed={dailyState.energy === level}
                                        onClick={() => setDailyState((s) => ({ ...s, energy: level }))}
                                        className={`min-h-8 px-2.5 rounded-full font-semibold border ${dailyState.energy === level ? 'bg-rosa-soft text-vino border-rosa' : 'bg-card text-foreground border-border'}`}
                                    >
                                        {level === 'low' ? (isEs ? 'Baja' : 'Low') : level === 'medium' ? (isEs ? 'Media' : 'Medium') : (isEs ? 'Alta' : 'High')}
                                    </button>
                                ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="w-16 font-semibold text-muted-foreground">{isEs ? 'Dolor' : 'Pain'}</span>
                                {(['none', 'mild', 'high'] as const).map((level) => (
                                    <button
                                        key={level}
                                        type="button"
                                        aria-pressed={dailyState.pain === level}
                                        onClick={() => setDailyState((s) => ({ ...s, pain: level }))}
                                        className={`min-h-8 px-2.5 rounded-full font-semibold border ${dailyState.pain === level ? 'bg-rosa-soft text-vino border-rosa' : 'bg-card text-foreground border-border'}`}
                                    >
                                        {level === 'none' ? (isEs ? 'No' : 'None') : level === 'mild' ? (isEs ? 'Leve' : 'Mild') : (isEs ? 'Intenso' : 'High')}
                                    </button>
                                ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="w-16 font-semibold text-muted-foreground">{isEs ? 'Descanso' : 'Rest'}</span>
                                <button
                                    type="button"
                                    aria-pressed={dailyState.rested}
                                    onClick={() => setDailyState((s) => ({ ...s, rested: true }))}
                                    className={`min-h-8 px-2.5 rounded-full font-semibold border ${dailyState.rested ? 'bg-rosa-soft text-vino border-rosa' : 'bg-card text-foreground border-border'}`}
                                >
                                    {isEs ? 'Dormí bien' : 'Rested'}
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={!dailyState.rested}
                                    onClick={() => setDailyState((s) => ({ ...s, rested: false }))}
                                    className={`min-h-8 px-2.5 rounded-full font-semibold border ${!dailyState.rested ? 'bg-rosa-soft text-vino border-rosa' : 'bg-card text-foreground border-border'}`}
                                >
                                    {isEs ? 'Cansada' : 'Poor rest'}
                                </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="w-16 font-semibold text-muted-foreground">{isEs ? 'Tiempo' : 'Time'}</span>
                                {[15, 20, 40].map((mins) => (
                                    <button
                                        key={mins}
                                        type="button"
                                        aria-pressed={dailyState.availableMinutes === mins}
                                        onClick={() => setDailyState((s) => ({ ...s, availableMinutes: mins }))}
                                        className={`min-h-8 px-2.5 rounded-full font-semibold border ${dailyState.availableMinutes === mins ? 'bg-rosa-soft text-vino border-rosa' : 'bg-card text-foreground border-border'}`}
                                    >
                                        {mins === 40 ? (isEs ? '30+ min' : '30+ min') : `≤${mins} min`}
                                    </button>
                                ))}
                            </div>
                            <p className="text-muted-foreground text-pretty">
                                <strong className="text-foreground">{recommendation.label[lang]}:</strong> {recommendation.reason[lang]}{' '}
                                {isEs ? 'Tu estado de hoy prevalece sobre la fase estimada.' : 'How you feel today takes priority over any estimated phase.'}
                            </p>
                        </div>
                    </details>

                    <button type="button" disabled={busy} onClick={onClose} className={optionCls}>
                        <span className="size-10 rounded-full bg-card text-verde-ink grid place-items-center shrink-0">
                            <Icon name="check_circle" size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground">{tx.keep}</span>
                            <span className="block text-xs text-muted-foreground">{tx.keepSub}</span>
                        </span>
                    </button>

                    <button type="button" disabled={busy} onClick={() => run(() => onApply(shortened))} className={optionCls}>
                        <span className="size-10 rounded-full bg-card text-vino grid place-items-center shrink-0">
                            <Icon name="schedule" size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground">{tx.shorten}</span>
                            <span className="block text-xs text-muted-foreground">
                                {tx.shortenSub(workout.durationMinutes, shortened.durationMinutes ?? 15)}
                            </span>
                        </span>
                    </button>

                    <button type="button" disabled={busy} onClick={() => run(() => onApply(lighter))} className={optionCls}>
                        <span className="size-10 rounded-full bg-card text-agua-ink grid place-items-center shrink-0">
                            <Icon name="directions_walk" size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground">{tx.lighter}</span>
                            <span className="block text-xs text-muted-foreground truncate">
                                {lighter.title}{lighter.durationMinutes ? ` · ${lighter.durationMinutes} min` : ''}
                            </span>
                        </span>
                    </button>

                    <button type="button" disabled={busy} onClick={() => run(() => onApply(mobility))} className={optionCls}>
                        <span className="size-10 rounded-full bg-card text-lila-ink grid place-items-center shrink-0">
                            <Icon name="self_improvement" size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground">{tx.mobility}</span>
                            <span className="block text-xs text-muted-foreground truncate">
                                {mobility.title}{mobility.durationMinutes ? ` · ${mobility.durationMinutes} min` : ''}
                            </span>
                        </span>
                    </button>

                    <div className="rounded-2xl border border-border bg-muted/60 overflow-hidden">
                        <button
                            type="button"
                            disabled={busy}
                            aria-expanded={showMove}
                            onClick={() => setShowMove((v) => !v)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-rosa-soft/40 transition-colors cursor-pointer disabled:opacity-50 min-h-[56px]"
                        >
                            <span className="size-10 rounded-full bg-card text-durazno-ink grid place-items-center shrink-0">
                                <Icon name="event" size={20} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-foreground">{tx.move}</span>
                                <span className="block text-xs text-muted-foreground">{tx.moveSub}</span>
                            </span>
                            <Icon name={showMove ? 'expand_less' : 'expand_more'} size={20} className="text-muted-foreground shrink-0" />
                        </button>
                        {showMove && (
                            <div className="px-4 pb-4 pt-1 flex flex-col gap-3">
                                <div className="flex flex-wrap gap-2">
                                    {upcomingDays.map((d) => {
                                        const active = targetDate === d.iso;
                                        return (
                                            <button
                                                key={d.iso}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setTargetDate(d.iso)}
                                                className={`min-h-10 px-3 rounded-full text-xs font-semibold capitalize transition-colors cursor-pointer ${
                                                    active
                                                        ? 'bg-rosa-soft text-vino border-[1.5px] border-rosa'
                                                        : 'bg-card text-foreground border border-border hover:border-rosa/50'
                                                }`}
                                            >
                                                {d.label}
                                            </button>
                                        );
                                    })}
                                </div>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => run(() => onMove(targetDate))}
                                    className="self-start inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Icon name="event_available" size={16} />
                                    {busy ? tx.saving : tx.moveAction}
                                </button>
                            </div>
                        )}
                    </div>

                    <button type="button" disabled={busy} onClick={() => run(() => onApply(rest))} className={optionCls}>
                        <span className="size-10 rounded-full bg-card text-muted-foreground grid place-items-center shrink-0">
                            <Icon name="bedtime" size={20} />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-foreground">{tx.rest}</span>
                            <span className="block text-xs text-muted-foreground">{tx.restSub}</span>
                        </span>
                    </button>

                    {error && <p role="alert" className="text-sm text-destructive pt-1">{error}</p>}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default AdaptWorkoutModal;
