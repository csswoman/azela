'use client';

import React, { useEffect } from 'react';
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
    slots: DayDetailSlot[];
    showProtein: boolean;
    totalProtein: number | null;
    busy: boolean;
    onViewRecipe: (meal: MealEntry) => void;
    onChange: (slot: MealSlot) => void;
    onToggle: (meal: MealEntry) => void;
    onClose: () => void;
}

const T = {
    es: { close: 'Cerrar', today: 'Hoy', workout: 'Entreno', noWorkout: 'Sin entreno', view: 'Ver receta', change: 'Cambiar', add: 'Añadir', protein: 'proteína', noRecipe: 'Plato sin receta guardada', done: 'Hecho', markDone: 'Marcar como hecho', total: 'Total del día' },
    en: { close: 'Close', today: 'Today', workout: 'Workout', noWorkout: 'No workout', view: 'View recipe', change: 'Change', add: 'Add', protein: 'protein', noRecipe: 'Dish without a saved recipe', done: 'Done', markDone: 'Mark as done', total: 'Day total' },
};

/** Full view of one planner day: complete titles, ingredients and a way into each recipe. */
const DayDetailDialog: React.FC<Props> = ({ isEs, title, subtitle, isToday, workout, slots, showProtein, totalProtein, busy, onViewRecipe, onChange, onToggle, onClose }) => {
    const tx = T[isEs ? 'es' : 'en'];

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

    return createPortal(
        <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="day-detail-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-3xl max-h-[92dvh] bg-card border border-border rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
            >
                <header className="flex items-start justify-between gap-3 p-4 sm:p-6 border-b border-border">
                    <div className="min-w-0 flex flex-col gap-1">
                        <span className="flex items-center gap-2">
                            <h2 id="day-detail-title" className="text-xl sm:text-2xl font-semibold text-foreground capitalize leading-tight">{title}</h2>
                            {isToday && <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-vino text-primary-foreground">{tx.today}</span>}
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
                    <div className="flex items-center gap-3 rounded-2xl bg-muted px-4 py-3">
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
                        {workout?.done && <Icon name="check_circle" size={20} className="ml-auto text-verde shrink-0" />}
                    </div>

                    <ul className="flex flex-col gap-3">
                        {slots.map(({ slot, label, icon, meal, image, grams, hasRecipe }) => (
                            <li
                                key={slot}
                                className={`rounded-2xl p-3 sm:p-4 flex gap-3 sm:gap-4 ${meal ? (meal.done ? 'bg-verde-soft-alt' : 'bg-muted') : 'border border-dashed border-border-empty dark:border-muted-foreground/30'}`}
                            >
                                {meal && image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={image} alt="" loading="lazy" className="size-16 sm:size-20 rounded-xl object-cover shrink-0 bg-card shadow-xs dark:brightness-90" />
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
                                                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-vino text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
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
                                            </div>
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
