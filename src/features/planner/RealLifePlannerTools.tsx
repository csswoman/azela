'use client';

import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import {
    computeWeeklyBudgetSummary,
    groupBatchCooking,
    planShiftRemainingDays,
} from '@/lib/nutrition/realLife';
import { isExpiredDate, isExpiringInWindow } from '@/lib/planner/pantry';
import type { GroceryItem } from '@/lib/planner/grocery';
import {
    saveGroceryPrice,
    saveHouseholdSettings,
    shiftMealsInDatabase,
    updateMealMeta,
    updatePantryItem,
    type HouseholdSettings,
    type MealEntry,
    type PantryItem,
} from '@/services/plannerService';

interface Props {
    isEs: boolean;
    hideNumbers: boolean;
    today: string;
    weekStart: string;
    weekEnd: string;
    meals: MealEntry[];
    pantry: PantryItem[];
    grocery: GroceryItem[];
    settings: HouseholdSettings;
    prices: Record<string, number>;
    onSettingsChange: (next: HouseholdSettings) => void;
    onPricesChange: (next: Record<string, number>) => void;
    onMealsReload: () => Promise<void>;
    onPantryChange: (next: PantryItem[]) => void;
}

export const RealLifePlannerTools: React.FC<Props> = ({
    isEs,
    hideNumbers,
    today,
    weekStart,
    weekEnd,
    meals,
    pantry,
    grocery,
    settings,
    prices,
    onSettingsChange,
    onPricesChange,
    onMealsReload,
    onPantryChange,
}) => {
    const t = (es: string, en: string) => (isEs ? es : en);
    const [openPanel, setOpenPanel] = useState<'none' | 'batch' | 'pantry' | 'budget'>('none');
    const [statusMsg, setStatusMsg] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [selectedMealId, setSelectedMealId] = useState<string>('');
    const [batchInput, setBatchInput] = useState('');
    const [leftoverSourceId, setLeftoverSourceId] = useState('');
    const [budgetDraft, setBudgetDraft] = useState(settings.weeklyBudget != null ? String(settings.weeklyBudget) : '');

    const flash = (msg: string) => {
        setStatusMsg(msg);
        setTimeout(() => setStatusMsg(null), 3500);
    };

    const batchGroups = useMemo(() => groupBatchCooking(meals), [meals]);
    const expiringCount = useMemo(
        () => pantry.filter((p) => p.stockStatus !== 'out' && isExpiringInWindow(p.expiresAt, today)).length,
        [pantry, today],
    );
    const expiredCount = useMemo(
        () => pantry.filter((p) => p.stockStatus !== 'out' && isExpiredDate(p.expiresAt, today)).length,
        [pantry, today],
    );
    const budgetSummary = useMemo(
        () => computeWeeklyBudgetSummary(grocery, prices, settings.weeklyBudget),
        [grocery, prices, settings.weeklyBudget],
    );

    const handleServingsDelta = async (delta: number) => {
        const nextVal = Math.min(20, Math.max(1, settings.defaultServings + delta));
        if (nextVal === settings.defaultServings) return;
        setBusy(true);
        try {
            const saved = await saveHouseholdSettings({ defaultServings: nextVal });
            onSettingsChange(saved);
            flash(t(`Lista de compra ajustada para ${nextVal} ${nextVal === 1 ? 'persona' : 'personas'}.`, `Shopping list scaled for ${nextVal}.`));
        } catch {
            flash(t('No se pudo guardar el número de personas.', 'Could not save servings.'));
        } finally {
            setBusy(false);
        }
    };

    const handleShiftForward = async () => {
        const fromDate = today >= weekStart && today <= weekEnd ? today : weekStart;
        const { moves, dropped } = planShiftRemainingDays(meals, fromDate, 1, weekStart, weekEnd);
        if (moves.length === 0) {
            flash(t('No hay comidas pendientes que mover dentro de esta semana.', 'No pending meals to shift inside this week.'));
            return;
        }
        setBusy(true);
        try {
            await shiftMealsInDatabase(moves);
            await onMealsReload();
            flash(
                dropped.length > 0
                    ? t(`Se movieron ${moves.length} comidas al día siguiente (${dropped.length} no cupieron en esta semana).`, `Shifted ${moves.length} meals forward (${dropped.length} stayed at week end).`)
                    : t(`Se movieron ${moves.length} comidas pendientes al día siguiente.`, `Shifted ${moves.length} pending meals forward.`),
            );
        } catch {
            flash(t('No se pudo reorganizar la semana.', 'Could not shift meals.'));
        } finally {
            setBusy(false);
        }
    };

    const handleSaveBatch = async () => {
        if (!selectedMealId || !batchInput.trim()) return;
        setBusy(true);
        try {
            await updateMealMeta(selectedMealId, { batchGroup: batchInput.trim() });
            await onMealsReload();
            setBatchInput('');
            flash(t('Comida añadida a preparación por lotes.', 'Meal added to batch prep group.'));
        } catch {
            flash(t('No se pudo guardar el grupo de preparación.', 'Could not save batch group.'));
        } finally {
            setBusy(false);
        }
    };

    const handleLinkLeftovers = async () => {
        if (!selectedMealId) return;
        setBusy(true);
        try {
            const source = meals.find((m) => m.id === leftoverSourceId);
            await updateMealMeta(selectedMealId, {
                leftoversFrom: leftoverSourceId || null,
                leftoversNote: source ? t(`Sobras de: ${source.title}`, `Leftovers from: ${source.title}`) : null,
            });
            await onMealsReload();
            flash(
                leftoverSourceId
                    ? t('Marcada como aprovechamiento de sobras (no se duplica en la compra).', 'Marked as leftovers (excluded from duplicate shopping).')
                    : t('Vínculo de sobras eliminado.', 'Leftover link cleared.'),
            );
        } catch {
            flash(t('No se pudo actualizar la comida.', 'Could not update meal.'));
        } finally {
            setBusy(false);
        }
    };

    const handleExpiryChange = async (item: PantryItem, value: string) => {
        const expiresAt = value || null;
        onPantryChange(pantry.map((p) => (p.id === item.id ? { ...p, expiresAt } : p)));
        try {
            await updatePantryItem(item.id, { expiresAt });
        } catch {
            flash(t('No se pudo guardar la caducidad.', 'Could not save expiry date.'));
        }
    };

    const handleSaveBudget = async () => {
        const parsed = budgetDraft.trim() === '' ? null : Number(budgetDraft.replace(',', '.'));
        if (parsed != null && (!Number.isFinite(parsed) || parsed < 0)) {
            flash(t('Introduce un importe válido.', 'Enter a valid amount.'));
            return;
        }
        setBusy(true);
        try {
            const saved = await saveHouseholdSettings({ weeklyBudget: parsed });
            onSettingsChange(saved);
            flash(t('Presupuesto semanal actualizado.', 'Weekly budget updated.'));
        } catch {
            flash(t('No se pudo guardar el presupuesto.', 'Could not save budget.'));
        } finally {
            setBusy(false);
        }
    };

    const handlePriceBlur = async (itemKey: string, raw: string) => {
        const trimmed = raw.trim();
        const price = trimmed === '' ? null : Number(trimmed.replace(',', '.'));
        if (price != null && (!Number.isFinite(price) || price < 0)) return;
        const next = { ...prices };
        if (price == null) delete next[itemKey];
        else next[itemKey] = price;
        onPricesChange(next);
        try {
            await saveGroceryPrice(itemKey, price);
        } catch {
            flash(t('No se pudo guardar el precio.', 'Could not save price.'));
        }
    };

    return (
        <section
            aria-label={t('Herramientas para la vida real', 'Real-life planning tools')}
            className="bg-card rounded-[28px] p-4 sm:p-5 border border-border-separator/60 flex flex-col gap-4"
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {/* Household servings stepper */}
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-1" aria-label={t('Personas', 'Servings')}>
                        <Icon name="group" size={16} className="ml-1.5 text-muted-foreground" />
                        <button
                            type="button"
                            disabled={busy || settings.defaultServings <= 1}
                            onClick={() => handleServingsDelta(-1)}
                            aria-label={t('Menos personas', 'Fewer people')}
                            className="size-8 inline-flex items-center justify-center rounded-full bg-card text-foreground hover:bg-rosa-soft disabled:opacity-50 cursor-pointer"
                        >
                            <Icon name="remove" size={15} />
                        </button>
                        <span className="px-1.5 text-xs font-semibold text-foreground tabular-nums">
                            {settings.defaultServings} {t(settings.defaultServings === 1 ? 'pers.' : 'pers.', settings.defaultServings === 1 ? 'person' : 'people')}
                        </span>
                        <button
                            type="button"
                            disabled={busy || settings.defaultServings >= 20}
                            onClick={() => handleServingsDelta(1)}
                            aria-label={t('Más personas', 'More people')}
                            className="size-8 inline-flex items-center justify-center rounded-full bg-card text-foreground hover:bg-rosa-soft disabled:opacity-50 cursor-pointer"
                        >
                            <Icon name="add" size={15} />
                        </button>
                    </div>

                    {/* Flexible planning */}
                    <button
                        type="button"
                        disabled={busy}
                        onClick={handleShiftForward}
                        className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-secondary hover:bg-accent text-xs font-semibold text-foreground transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        <Icon name="event_repeat" size={16} />
                        {t('Reorganizar días (+1)', 'Shift days (+1)')}
                    </button>

                    {/* Batch & leftovers */}
                    <button
                        type="button"
                        onClick={() => setOpenPanel(openPanel === 'batch' ? 'none' : 'batch')}
                        aria-pressed={openPanel === 'batch'}
                        className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                            openPanel === 'batch'
                                ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                                : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                        }`}
                    >
                        <Icon name="kitchen" size={16} />
                        {t('Lotes y sobras', 'Batch & leftovers')}
                        {batchGroups.length > 0 && <span className="tabular-nums">({batchGroups.length})</span>}
                    </button>

                    {/* Pantry expiry */}
                    <button
                        type="button"
                        onClick={() => setOpenPanel(openPanel === 'pantry' ? 'none' : 'pantry')}
                        aria-pressed={openPanel === 'pantry'}
                        className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                            openPanel === 'pantry'
                                ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink'
                                : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                        }`}
                    >
                        <Icon name="schedule" size={16} />
                        {t('Caducidades', 'Expiry dates')}
                        {(expiringCount + expiredCount) > 0 && (
                            <span className="tabular-nums text-durazno-ink">({expiringCount + expiredCount})</span>
                        )}
                    </button>

                    {/* Weekly budget */}
                    {!hideNumbers && (
                        <button
                            type="button"
                            onClick={() => setOpenPanel(openPanel === 'budget' ? 'none' : 'budget')}
                            aria-pressed={openPanel === 'budget'}
                            className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                                openPanel === 'budget'
                                    ? 'bg-verde-soft border-[1.5px] border-verde text-verde-ink'
                                    : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                            }`}
                        >
                            <Icon name="payments" size={16} />
                            {t('Presupuesto semanal', 'Weekly budget')}
                        </button>
                    )}
                </div>
            </div>

            {statusMsg && (
                <p role="status" className="text-xs font-medium text-vino bg-rosa-soft/70 rounded-2xl px-3.5 py-2">
                    {statusMsg}
                </p>
            )}

            {/* Batch cooking & leftovers panel */}
            {openPanel === 'batch' && (
                <div className="pt-3 border-t border-border-separator/60 flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-2">
                            <label className="text-xs font-semibold text-muted-foreground">
                                {t('Elige una comida de tu semana', 'Pick a meal from this week')}
                            </label>
                            <select
                                value={selectedMealId}
                                onChange={(e) => {
                                    setSelectedMealId(e.target.value);
                                    const found = meals.find((m) => m.id === e.target.value);
                                    setBatchInput(found?.batchGroup ?? '');
                                    setLeftoverSourceId(found?.leftoversFrom ?? '');
                                }}
                                className="min-h-10 px-3.5 rounded-full bg-secondary text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                            >
                                <option value="">{t('Seleccionar comida…', 'Select a meal…')}</option>
                                {meals.map((m) => (
                                    <option key={m.id} value={m.id}>
                                        {m.date} · {m.title}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="flex flex-col gap-2">
                            <label className="text-xs font-semibold text-muted-foreground">
                                {t('Grupo de preparación por lotes', 'Batch prep group')}
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={batchInput}
                                    onChange={(e) => setBatchInput(e.target.value)}
                                    placeholder={t('Ej. Domingo meal prep', 'e.g. Sunday prep')}
                                    className="flex-1 min-w-0 min-h-10 px-3.5 rounded-full bg-secondary text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                                <button
                                    type="button"
                                    disabled={busy || !selectedMealId || !batchInput.trim()}
                                    onClick={handleSaveBatch}
                                    className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                    {t('Guardar', 'Save')}
                                </button>
                            </div>
                        </div>
                    </div>

                    {selectedMealId && (
                        <div className="flex flex-wrap items-end gap-2">
                            <div className="flex-1 min-w-[200px] flex flex-col gap-1.5">
                                <label className="text-xs font-semibold text-muted-foreground">
                                    {t('Aprovecha sobras de otra comida', 'Reuse leftovers from another meal')}
                                </label>
                                <select
                                    value={leftoverSourceId}
                                    onChange={(e) => setLeftoverSourceId(e.target.value)}
                                    className="min-h-10 px-3.5 rounded-full bg-secondary text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                                >
                                    <option value="">{t('No usa sobras', 'Not leftovers')}</option>
                                    {meals.filter((m) => m.id !== selectedMealId).map((m) => (
                                        <option key={m.id} value={m.id}>
                                            {m.date} · {m.title}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <button
                                type="button"
                                disabled={busy}
                                onClick={handleLinkLeftovers}
                                className="min-h-10 px-4 rounded-full bg-secondary hover:bg-rosa-soft text-xs font-semibold text-foreground hover:text-vino transition-colors cursor-pointer"
                            >
                                {t('Aplicar sobras', 'Apply leftovers')}
                            </button>
                        </div>
                    )}

                    {batchGroups.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {batchGroups.map((g) => (
                                <div key={g.name} className="rounded-2xl bg-secondary p-3 flex flex-col gap-1">
                                    <span className="text-sm font-semibold text-foreground">{g.name}</span>
                                    <span className="text-xs text-muted-foreground tabular-nums">
                                        {t(`${g.meals.length} comidas · ${g.totalServings} raciones`, `${g.meals.length} meals · ${g.totalServings} servings`)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Pantry expiry panel */}
            {openPanel === 'pantry' && (
                <div className="pt-3 border-t border-border-separator/60 flex flex-col gap-2">
                    {pantry.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                            {t('Añade ingredientes en tu despensa para registrar sus fechas de caducidad.', 'Add pantry items to track expiry dates.')}
                        </p>
                    ) : (
                        <ul className="divide-y divide-border-separator/50">
                            {pantry.map((item) => {
                                const expired = item.stockStatus !== 'out' && isExpiredDate(item.expiresAt, today);
                                const soon = item.stockStatus !== 'out' && isExpiringInWindow(item.expiresAt, today);
                                return (
                                    <li key={item.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-sm text-foreground flex items-center gap-2">
                                            {item.name}
                                            {expired && (
                                                <span className="px-2 py-0.5 rounded-full bg-rosa-soft text-vino text-xs font-semibold">
                                                    {t('Vencido', 'Expired')}
                                                </span>
                                            )}
                                            {soon && !expired && (
                                                <span className="px-2 py-0.5 rounded-full bg-durazno-soft text-durazno-ink text-xs font-semibold">
                                                    {t('Caduca pronto', 'Expiring soon')}
                                                </span>
                                            )}
                                        </span>
                                        <input
                                            type="date"
                                            value={item.expiresAt ?? ''}
                                            onChange={(e) => handleExpiryChange(item, e.target.value)}
                                            aria-label={t(`Caducidad de ${item.name}`, `Expiry date for ${item.name}`)}
                                            className="min-h-9 px-3 rounded-full bg-secondary text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}

            {/* Weekly budget panel */}
            {openPanel === 'budget' && !hideNumbers && (
                <div className="pt-3 border-t border-border-separator/60 flex flex-col gap-4">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="flex flex-col gap-1">
                            <label className="text-xs font-semibold text-muted-foreground">
                                {t('Presupuesto semanal aproximado', 'Approximate weekly budget')} ({settings.currency})
                            </label>
                            <div className="flex items-center gap-2">
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={budgetDraft}
                                    onChange={(e) => setBudgetDraft(e.target.value)}
                                    placeholder="0.00"
                                    className="w-32 min-h-10 px-3.5 rounded-full bg-secondary text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={handleSaveBudget}
                                    className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer"
                                >
                                    {t('Guardar', 'Save')}
                                </button>
                            </div>
                        </div>

                        <div className={`rounded-2xl px-4 py-2.5 text-sm font-semibold tabular-nums ${
                            budgetSummary.overBudget ? 'bg-durazno-soft text-durazno-ink' : 'bg-verde-soft text-verde-ink'
                        }`}>
                            {t('Estimado', 'Estimated')}: {budgetSummary.total.toFixed(2)} {settings.currency}
                            {budgetSummary.remaining != null && (
                                <span className="font-normal ml-2">
                                    ({budgetSummary.remaining >= 0
                                        ? t(`quedan ${budgetSummary.remaining.toFixed(2)}`, `${budgetSummary.remaining.toFixed(2)} left`)
                                        : t(`+${Math.abs(budgetSummary.remaining).toFixed(2)} sobre meta`, `+${Math.abs(budgetSummary.remaining).toFixed(2)} over`)})
                                </span>
                            )}
                        </div>
                    </div>

                    {grocery.length > 0 && (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                            {grocery.map((item) => (
                                <li key={item.key} className="flex items-center justify-between gap-2 rounded-2xl bg-secondary px-3 py-2">
                                    <span className="text-xs font-medium text-foreground truncate">{item.label}</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        defaultValue={prices[item.key] != null ? String(prices[item.key]) : ''}
                                        onBlur={(e) => handlePriceBlur(item.key, e.target.value)}
                                        placeholder={settings.currency}
                                        aria-label={t(`Precio de ${item.label}`, `Price for ${item.label}`)}
                                        className="w-24 min-h-8 px-2.5 rounded-full bg-card text-xs text-foreground tabular-nums text-right focus:outline-none focus:ring-2 focus:ring-primary"
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
};
