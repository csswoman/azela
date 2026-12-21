'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import type { MealSlot } from '@/lib/planner/week';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';

export interface DayDetailSlot {
    slot: MealSlot;
    label: string;
    icon: string;
    meal?: MealEntry;
    image: string | null;
    grams?: number;
    /** True when the meal matches a recipe in the library, so it can be opened. */
    hasRecipe: boolean;
}

interface Props {
    isEs: boolean;
    title: string;
    subtitle: string;
    isToday: boolean;
    workout?: WorkoutEntry;
    workoutPicker?: React.ReactNode;
    slots: DayDetailSlot[];
    showProtein: boolean;
    totalProtein: number | null;
    busy: boolean;
    canGlucose?: boolean;
    onViewRecipe: (meal: MealEntry) => void;
    onChange: (slot: MealSlot) => void;
    onToggle: (meal: MealEntry) => void;
    onToggleWorkout?: (workout: WorkoutEntry) => void;
    onAdaptWorkout?: (workout: WorkoutEntry) => void;
    onRateWorkout?: (workout: WorkoutEntry) => void;
    onSaveGlucose?: (meal: MealEntry, value: string, interval: 1 | 2 | null) => Promise<string | null>;
    onClose: () => void;
}

const T = {
    es: {
        close: 'Cerrar',
        today: 'Hoy',
        workout: 'Entreno',
        noWorkout: 'Sin entreno',
        view: 'Ver receta',
        change: 'Cambiar',
        add: 'Añadir',
        protein: 'proteína',
        noRecipe: 'Plato sin receta guardada',
        done: 'Hecho',
        markDone: 'Marcar como hecho',
        adapt: 'Adaptar',
        rateFeel: '¿Cómo te sentiste?',
        total: 'Total del día',
        glucose: 'Glucosa (1 h / 2 h)',
        glucoseValue: 'mg/dL',
        oneHour: '1 h después',
        twoHours: '2 h después',
        save: 'Guardar',
        cancel: 'Cancelar',
        glucoseSaved: 'Glucosa guardada',
    },
    en: {
        close: 'Close',
        today: 'Today',
        workout: 'Workout',
        noWorkout: 'No workout',
        view: 'View recipe',
        change: 'Change',
        add: 'Add',
        protein: 'protein',
        noRecipe: 'Dish without a saved recipe',
        done: 'Done',
        markDone: 'Mark as done',
        adapt: 'Adapt',
        rateFeel: 'How did you feel?',
        total: 'Day total',
        glucose: 'Glucose (1h / 2h)',
        glucoseValue: 'mg/dL',
        oneHour: '1h after',
        twoHours: '2h after',
        save: 'Save',
        cancel: 'Cancel',
        glucoseSaved: 'Glucose saved',
    },
};

/** Full view of one planner day: complete titles, ingredients and a way into each recipe. */
const DayDetailDialog: React.FC<Props> = ({
    isEs, title, subtitle, isToday, workout, workoutPicker, slots, showProtein, totalProtein, busy, canGlucose,
    onViewRecipe, onChange, onToggle, onToggleWorkout, onAdaptWorkout, onRateWorkout, onSaveGlucose, onClose,
}) => {
    const tx = T[isEs ? 'es' : 'en'];
    const [glucoseFor, setGlucoseFor] = useState<string | null>(null);
    const [glucoseValue, setGlucoseValue] = useState('');
    const [glucoseInterval, setGlucoseInterval] = useState<1 | 2 | null>(null);
    const [glucoseError, setGlucoseError] = useState<string | null>(null);
    const [glucoseSavedId, setGlucoseSavedId] = useState<string | null>(null);
    const [savingGlucose, setSavingGlucose] = useState(false);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [onClose]);

    const submitGlucose = async (meal: MealEntry) => {
        if (!onSaveGlucose || savingGlucose) return;
        setSavingGlucose(true);
        const err = await onSaveGlucose(meal, glucoseValue, glucoseInterval);
        setSavingGlucose(false);
        if (err) {
            setGlucoseError(err);
        } else {
            setGlucoseFor(null);
            setGlucoseError(null);
            setGlucoseValue('');
            setGlucoseInterval(null);
            setGlucoseSavedId(meal.id);
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="day-detail-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-3xl max-h-[92dvh] bg-card border border-border rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            >
                <header className="flex items-start justify-between gap-3 p-4 sm:p-6 border-b border-border">
                    <div className="min-w-0 flex flex-col gap-1">
                        <span className="flex items-center gap-2">
                            <h2 id="day-detail-title" className="text-xl sm:text-2xl font-semibold text-foreground capitalize leading-tight">{title}</h2>
                            {isToday && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">{tx.today}</span>}
                        </span>
                        <p className="text-sm text-muted-foreground tabular-nums">
                            {subtitle}
                            {showProtein && totalProtein != null && (
                                <span className="font-semibold text-vino"> · {tx.total}: ~{totalProtein} g {tx.protein}</span>
                            )}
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

                <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3">
                    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ${workout && workout.kind !== 'rest' && workout.done ? 'bg-verde-soft-alt' : 'bg-muted'}`}>
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="size-10 grid place-items-center rounded-full bg-card text-lila-ink shrink-0">
                                <Icon name="fitness_center" size={18} />
                            </span>
                            <span className="min-w-0 flex flex-col">
                                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tx.workout}</span>
                                <span className="text-sm font-semibold text-foreground text-pretty">
                                    {workout ? workout.title : tx.noWorkout}
                                    {workout?.durationMinutes ? <span className="font-normal text-muted-foreground"> · {workout.durationMinutes} min</span> : null}
                                </span>
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {workoutPicker}
                            {workout && workout.kind !== 'rest' && !workout.done && onAdaptWorkout && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onAdaptWorkout(workout)}
                                    className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-foreground text-sm font-semibold hover:bg-rosa-soft hover:text-vino transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Icon name="tune" size={16} />
                                    {tx.adapt}
                                </button>
                            )}
                            {workout && workout.kind !== 'rest' && workout.done && onRateWorkout && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => onRateWorkout(workout)}
                                    className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-foreground text-sm font-semibold hover:bg-rosa-soft hover:text-vino transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Icon name="sentiment_satisfied" size={16} />
                                    {tx.rateFeel}
                                </button>
                            )}
                            {workout && workout.kind !== 'rest' && onToggleWorkout && (
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={workout.done}
                                    disabled={busy}
                                    onClick={() => onToggleWorkout(workout)}
                                    className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${workout.done ? 'bg-verde text-card' : 'bg-card text-foreground hover:bg-verde-soft-alt'}`}
                                >
                                    <Icon name="check" size={16} weight="bold" />
                                    {workout.done ? tx.done : tx.markDone}
                                </button>
                            )}
                        </div>
                    </div>

                    <ul className="flex flex-col gap-3">
                        {slots.map(({ slot, label, icon, meal, image, grams, hasRecipe }) => (
                            <li
                                key={slot}
                                className={`rounded-2xl p-3 sm:p-4 flex gap-3 sm:gap-4 ${meal ? (meal.done ? 'bg-verde-soft-alt' : 'bg-muted') : 'border border-dashed border-border-empty dark:border-muted-foreground/30'}`}
                            >
                                {meal && image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={image} alt="" loading="lazy" className="size-16 sm:size-20 rounded-xl object-cover shrink-0 bg-card dark:brightness-90" />
                                ) : (
                                    <span className="size-16 sm:size-20 rounded-xl shrink-0 bg-card grid place-items-center text-muted-foreground/70">
                                        <Icon name={icon} size={24} />
                                    </span>
                                )}
                                <div className="min-w-0 flex-1 flex flex-col gap-1">
                                    <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        <Icon name={icon} size={14} className="text-vino" />
                                        {label}
                                    </span>
                                    {meal ? (
                                        <>
                                            <span className="text-base font-semibold text-foreground leading-snug text-pretty">{meal.title}</span>
                                            {showProtein && grams != null && <span className="text-sm text-muted-foreground tabular-nums">~{grams} g {tx.protein}</span>}
                                            {meal.ingredients.length > 0 && (
                                                <p className="text-sm text-muted-foreground text-pretty">{meal.ingredients.join(', ')}</p>
                                            )}
                                            {!hasRecipe && <p className="text-xs text-muted-foreground/80 italic">{tx.noRecipe}</p>}
                                            <div className="flex flex-wrap items-center gap-2 pt-1.5">
                                                {hasRecipe && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onViewRecipe(meal)}
                                                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
                                                    >
                                                        <Icon name="menu_book" size={16} />
                                                        {tx.view}
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => onChange(slot)}
                                                    className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-sm font-semibold text-foreground hover:bg-rosa-soft transition-colors cursor-pointer disabled:opacity-50"
                                                >
                                                    <Icon name="swap_horiz" size={16} />
                                                    {tx.change}
                                                </button>
                                                <button
                                                    type="button"
                                                    role="checkbox"
                                                    aria-checked={meal.done}
                                                    onClick={() => onToggle(meal)}
                                                    className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${meal.done ? 'bg-verde text-card' : 'bg-card text-foreground hover:bg-verde-soft-alt'}`}
                                                >
                                                    <Icon name="check" size={16} weight="bold" />
                                                    {meal.done ? tx.done : tx.markDone}
                                                </button>
                                                {meal.done && canGlucose && onSaveGlucose && (
                                                    <button
                                                        type="button"
                                                        aria-expanded={glucoseFor === meal.id}
                                                        onClick={() => {
                                                            setGlucoseFor((cur) => (cur === meal.id ? null : meal.id));
                                                            setGlucoseError(null);
                                                            setGlucoseSavedId(null);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-sm font-semibold text-vino hover:bg-rosa-soft transition-colors cursor-pointer"
                                                    >
                                                        <Icon name="glucose" size={16} />
                                                        {tx.glucose}
                                                    </button>
                                                )}
                                            </div>
                                            {glucoseSavedId === meal.id && (
                                                <p role="status" className="text-xs font-medium text-verde-ink pt-1">{tx.glucoseSaved}</p>
                                            )}
                                            {glucoseFor === meal.id && meal.done && canGlucose && onSaveGlucose && (
                                                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-card p-2.5 border border-border">
                                                    <input
                                                        inputMode="decimal"
                                                        value={glucoseValue}
                                                        onChange={(e) => setGlucoseValue(e.target.value)}
                                                        placeholder={tx.glucoseValue}
                                                        aria-label={tx.glucoseValue}
                                                        className="w-24 min-h-10 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                                                    />
                                                    <select
                                                        value={glucoseInterval ?? ''}
                                                        onChange={(e) => setGlucoseInterval(e.target.value === '' ? null : (Number(e.target.value) as 1 | 2))}
                                                        aria-label={tx.glucose}
                                                        className="min-h-10 rounded-lg border border-border bg-background px-2.5 text-sm text-foreground"
                                                    >
                                                        <option value="">—</option>
                                                        <option value="1">{tx.oneHour}</option>
                                                        <option value="2">{tx.twoHours}</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        disabled={savingGlucose}
                                                        onClick={() => submitGlucose(meal)}
                                                        className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover cursor-pointer disabled:opacity-60"
                                                    >
                                                        {tx.save}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setGlucoseFor(null)}
                                                        className="min-h-10 px-3 text-sm text-muted-foreground hover:text-foreground cursor-pointer"
                                                    >
                                                        {tx.cancel}
                                                    </button>
                                                    {glucoseError && <p className="w-full text-xs text-destructive">{glucoseError}</p>}
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => onChange(slot)}
                                            className="self-start inline-flex items-center gap-1.5 min-h-10 px-3 -ml-1 rounded-full text-sm font-medium text-muted-foreground hover:text-primary cursor-pointer disabled:opacity-50"
                                        >
                                            <Icon name="add" size={16} />
                                            {tx.add}
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default DayDetailDialog;
