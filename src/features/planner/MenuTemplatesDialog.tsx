'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { MEAL_SLOTS, type MealSlot } from '@/lib/planner/week';
import type { MenuTemplate } from '@/services/plannerService';

interface Props {
    isEs: boolean;
    weekLabel: string;
    /** Meals planned in the week on screen (what "Save" stores). */
    weekMealCount: number;
    defaultName: string;
    templates: MenuTemplate[] | null;
    loadError: string | null;
    busy: boolean;
    slotLabels: Record<MealSlot, string>;
    slotIcons: Record<MealSlot, string>;
    /** Short weekday names, Monday first. */
    dayNames: string[];
    onSave: (name: string) => Promise<void>;
    onApply: (template: MenuTemplate, replace: boolean) => void;
    onDelete: (template: MenuTemplate) => Promise<void>;
    onClose: () => void;
}

const T = {
    es: {
        title: 'Menús guardados',
        close: 'Cerrar',
        saveHeading: 'Guardar el menú de esta semana',
        nameLabel: 'Nombre del menú',
        save: 'Guardar menú',
        saving: 'Guardando…',
        saved: 'Menú guardado.',
        emptyWeek: 'Esta semana aún no tiene comidas para guardar.',
        listHeading: 'Tus menús',
        loading: 'Cargando menús…',
        none: 'Todavía no guardas ningún menú. Guarda una semana que te haya gustado para repetirla cuando quieras.',
        meals: (n: number) => `${n} ${n === 1 ? 'plato' : 'platos'}`,
        show: 'Ver menú',
        hide: 'Ocultar menú',
        apply: 'Usar en esta semana',
        fillEmpty: 'Solo espacios vacíos',
        replace: 'Reemplazar comidas',
        applyQuestion: 'Esta semana ya tiene comidas. ¿Cómo aplicar el menú?',
        cancel: 'Cancelar',
        remove: 'Eliminar',
        confirmRemove: '¿Eliminar este menú?',
        saveError: 'No se pudo guardar el menú.',
    },
    en: {
        title: 'Saved menus',
        close: 'Close',
        saveHeading: "Save this week's menu",
        nameLabel: 'Menu name',
        save: 'Save menu',
        saving: 'Saving…',
        saved: 'Menu saved.',
        emptyWeek: 'This week has no meals to save yet.',
        listHeading: 'Your menus',
        loading: 'Loading menus…',
        none: "You haven't saved a menu yet. Save a week you liked so you can repeat it any time.",
        meals: (n: number) => `${n} ${n === 1 ? 'meal' : 'meals'}`,
        show: 'View menu',
        hide: 'Hide menu',
        apply: 'Use this week',
        fillEmpty: 'Empty slots only',
        replace: 'Replace meals',
        applyQuestion: 'This week already has meals. How should the menu be applied?',
        cancel: 'Cancel',
        remove: 'Delete',
        confirmRemove: 'Delete this menu?',
        saveError: 'Could not save the menu.',
    },
};

const MenuTemplatesDialog: React.FC<Props> = ({
    isEs,
    weekLabel,
    weekMealCount,
    defaultName,
    templates,
    loadError,
    busy,
    slotLabels,
    slotIcons,
    dayNames,
    onSave,
    onApply,
    onDelete,
    onClose,
}) => {
    const tx = T[isEs ? 'es' : 'en'];
    const [name, setName] = useState(defaultName);
    const [saving, setSaving] = useState(false);
    const [saveMsg, setSaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [applying, setApplying] = useState<string | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);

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

    const save = async () => {
        if (!name.trim() || weekMealCount === 0) return;
        setSaving(true);
        setSaveMsg(null);
        try {
            await onSave(name.trim());
            setSaveMsg({ ok: true, text: tx.saved });
        } catch {
            setSaveMsg({ ok: false, text: tx.saveError });
        } finally {
            setSaving(false);
        }
    };

    const apply = (t: MenuTemplate) => {
        if (weekMealCount === 0) onApply(t, false);
        else setApplying(applying === t.id ? null : t.id);
    };

    const btn = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';

    return createPortal(
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4" onClick={onClose}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="menu-templates-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-4xl max-h-[92dvh] bg-card border border-border rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
            >
                <header className="flex items-center justify-between gap-3 p-4 sm:p-6 border-b border-border">
                    <h2 id="menu-templates-title" className="text-xl font-semibold text-foreground">{tx.title}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={tx.close}
                        className="size-10 -mr-2 grid place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer shrink-0"
                    >
                        <Icon name="close" size={20} />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-6">
                    {/* SAVE CURRENT WEEK */}
                    <section className="rounded-2xl bg-muted p-4 flex flex-col gap-3">
                        <div>
                            <h3 className="text-base font-semibold text-foreground">{tx.saveHeading}</h3>
                            <p className="text-sm text-muted-foreground">
                                {weekLabel} · {tx.meals(weekMealCount)}
                            </p>
                        </div>
                        {weekMealCount === 0 ? (
                            <p className="text-sm text-muted-foreground">{tx.emptyWeek}</p>
                        ) : (
                            <form
                                className="flex flex-col sm:flex-row gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    save();
                                }}
                            >
                                <label className="flex-1 min-w-0">
                                    <span className="sr-only">{tx.nameLabel}</span>
                                    <input
                                        value={name}
                                        maxLength={80}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder={tx.nameLabel}
                                        className="w-full min-h-11 rounded-full border border-border bg-card px-4 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                                    />
                                </label>
                                <button type="submit" disabled={saving || busy || !name.trim()} className={`${btn} min-h-11 bg-primary text-primary-foreground hover:bg-primary-hover`}>
                                    <Icon name="bookmark_add" size={17} />
                                    {saving ? tx.saving : tx.save}
                                </button>
                            </form>
                        )}
                        {saveMsg && (
                            <p role="status" className={`text-sm ${saveMsg.ok ? 'text-verde-ink' : 'text-destructive'}`}>
                                {saveMsg.text}
                            </p>
                        )}
                    </section>

                    {/* SAVED MENUS */}
                    <section className="flex flex-col gap-3">
                        <h3 className="text-base font-semibold text-foreground">{tx.listHeading}</h3>
                        {loadError ? (
                            <p role="alert" className="text-sm text-destructive">{loadError}</p>
                        ) : templates == null ? (
                            <p className="text-sm text-muted-foreground">{tx.loading}</p>
                        ) : templates.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-pretty">{tx.none}</p>
                        ) : (
                            <ul className="flex flex-col gap-2.5">
                                {templates.map((t) => {
                                    const open = expanded === t.id;
                                    const at = (day: number, slot: MealSlot) => t.meals.find((m) => m.day === day && m.slot === slot);
                                    return (
                                        <li key={t.id} className="rounded-2xl border border-border overflow-hidden">
                                            <div className="flex flex-wrap items-center gap-2 p-3 sm:px-4">
                                                <button
                                                    type="button"
                                                    aria-expanded={open}
                                                    aria-label={`${open ? tx.hide : tx.show}: ${t.name}`}
                                                    onClick={() => setExpanded(open ? null : t.id)}
                                                    className="flex-1 min-w-48 min-h-10 flex items-center gap-2 text-left cursor-pointer"
                                                >
                                                    <Icon name={open ? 'expand_less' : 'expand_more'} size={20} className="text-muted-foreground shrink-0" />
                                                    <span className="min-w-0 flex flex-col">
                                                        <span className="text-sm font-semibold text-foreground truncate">{t.name}</span>
                                                        <span className="text-xs text-muted-foreground">{tx.meals(t.meals.length)}</span>
                                                    </span>
                                                </button>
                                                <button type="button" disabled={busy} onClick={() => apply(t)} className={`${btn} bg-primary text-primary-foreground hover:bg-primary-hover`}>
                                                    <Icon name="calendar" size={16} />
                                                    {tx.apply}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    aria-label={`${tx.remove}: ${t.name}`}
                                                    title={tx.remove}
                                                    onClick={() => setRemoving(removing === t.id ? null : t.id)}
                                                    className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer disabled:opacity-50"
                                                >
                                                    <Icon name="delete" size={16} />
                                                </button>
                                            </div>

                                            {applying === t.id && (
                                                <div className="flex flex-wrap items-center gap-2 px-3 sm:px-4 pb-3 text-sm">
                                                    <span className="text-muted-foreground w-full sm:w-auto">{tx.applyQuestion}</span>
                                                    <button type="button" disabled={busy} onClick={() => { setApplying(null); onApply(t, false); }} className={`${btn} bg-muted text-foreground hover:bg-rosa-soft`}>
                                                        {tx.fillEmpty}
                                                    </button>
                                                    <button type="button" disabled={busy} onClick={() => { setApplying(null); onApply(t, true); }} className={`${btn} bg-muted text-foreground hover:bg-rosa-soft`}>
                                                        {tx.replace}
                                                    </button>
                                                    <button type="button" onClick={() => setApplying(null)} className={`${btn} text-muted-foreground hover:text-foreground`}>
                                                        {tx.cancel}
                                                    </button>
                                                </div>
                                            )}

                                            {removing === t.id && (
                                                <div className="flex flex-wrap items-center gap-2 px-3 sm:px-4 pb-3 text-sm">
                                                    <span className="text-muted-foreground">{tx.confirmRemove}</span>
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        onClick={async () => {
                                                            setRemoving(null);
                                                            await onDelete(t);
                                                        }}
                                                        className={`${btn} bg-destructive text-destructive-foreground`}
                                                    >
                                                        {tx.remove}
                                                    </button>
                                                    <button type="button" onClick={() => setRemoving(null)} className={`${btn} text-muted-foreground hover:text-foreground`}>
                                                        {tx.cancel}
                                                    </button>
                                                </div>
                                            )}

                                            {open && (
                                                <div className="border-t border-border overflow-x-auto">
                                                    <table className="w-full min-w-[40rem] text-sm">
                                                        <thead>
                                                            <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground">
                                                                <th scope="col" className="px-3 py-2 font-semibold w-16" />
                                                                {MEAL_SLOTS.map((slot) => (
                                                                    <th key={slot} scope="col" className="px-3 py-2 font-semibold">
                                                                        <span className="inline-flex items-center gap-1.5">
                                                                            <Icon name={slotIcons[slot]} size={14} className="text-vino" />
                                                                            {slotLabels[slot]}
                                                                        </span>
                                                                    </th>
                                                                ))}
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {dayNames.map((d, day) => (
                                                                <tr key={d} className="border-t border-border/60 align-top">
                                                                    <th scope="row" className="px-3 py-2 text-left font-semibold text-foreground capitalize">{d}</th>
                                                                    {MEAL_SLOTS.map((slot) => {
                                                                        const m = at(day, slot);
                                                                        return (
                                                                            <td key={slot} className={`px-3 py-2 text-pretty ${m ? 'text-foreground' : 'text-muted-foreground/60'}`} title={m?.ingredients.join(', ')}>
                                                                                {m ? m.title : '—'}
                                                                            </td>
                                                                        );
                                                                    })}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default MenuTemplatesDialog;
