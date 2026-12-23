'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LibraryRecipe } from '@/types/recipes';
import { slotsOf } from '@/lib/planner/fromRecipes';
import type { MealSlot } from '@/lib/planner/week';
import { Dialog } from '@/components/ui/Dialog';
import { Chip, Glyph } from './WorkoutPicker';

type Scope = 'slot' | 'all' | 'favorites';

const PAGE = 12;

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const T = {
    es: {
        choose: (slot: string) => `Elegir ${slot.toLowerCase()}`,
        now: 'ahora',
        searchLabel: 'Buscar receta',
        searchPlaceholder: 'Buscar por nombre, ingrediente o etiqueta',
        showGroup: 'Mostrar',
        forSlot: (slot: string) => `Para ${slot.toLowerCase()}`,
        all: 'Todas',
        favorites: 'Favoritas',
        editManual: 'Editar a mano',
        writeOwn: 'Escribir mi propio plato',
        removeDish: 'Quitar plato',
        copyGroup: 'Copiar este plato a otro día',
        copyTo: 'Copiar a',
        dayOccupied: 'Ya hay un plato en ese día',
        count: (n: number) => `${n} ${n === 1 ? 'receta' : 'recetas'}`,
        emptySlotOrFav: 'Ninguna receta coincide. Prueba con "Todas" o escribe tu propio plato.',
        emptyAll: 'Ninguna receta coincide con tu búsqueda. Puedes escribir tu propio plato.',
        showMore: 'Ver más',
    },
    en: {
        choose: (slot: string) => `Choose ${slot.toLowerCase()}`,
        now: 'now',
        searchLabel: 'Search recipe',
        searchPlaceholder: 'Search by name, ingredient, or tag',
        showGroup: 'Show',
        forSlot: (slot: string) => `For ${slot.toLowerCase()}`,
        all: 'All',
        favorites: 'Favorites',
        editManual: 'Edit manually',
        writeOwn: 'Write my own dish',
        removeDish: 'Remove dish',
        copyGroup: 'Copy this dish to another day',
        copyTo: 'Copy to',
        dayOccupied: 'That day already has a dish',
        count: (n: number) => `${n} ${n === 1 ? 'recipe' : 'recipes'}`,
        emptySlotOrFav: 'No recipes match. Try "All" or write your own dish.',
        emptyAll: 'No recipes match your search. You can write your own dish.',
        showMore: 'Show more',
    },
};

interface Props {
    isEs: boolean;
    /** Which slot is being filled; null keeps the dialog closed. */
    target: { slot: MealSlot; slotLabel: string; dayLabel: string; currentTitle?: string; currentIngredients?: string[] } | null;
    recipes: LibraryRecipe[];
    onPick: (recipe: LibraryRecipe) => void;
    /** Opens the free-text editor (title + ingredients). */
    onCustom: () => void;
    onRemove?: () => void;
    /** Other days of the week this dish can be copied to (same slot). */
    copyDays?: { date: string; label: string; occupied: boolean }[];
    onCopy?: (date: string) => void;
    onClose: () => void;
}

const MealPicker: React.FC<Props> = ({ isEs, target, recipes, onPick, onCustom, onRemove, copyDays, onCopy, onClose }) => {
    const tx = T[isEs ? 'es' : 'en'];
    const [query, setQuery] = useState('');
    const [scope, setScope] = useState<Scope>('slot');
    const [visible, setVisible] = useState(PAGE);
    const searchRef = useRef<HTMLInputElement>(null);
    const slot = target?.slot;

    useEffect(() => {
        if (!target) return;
        setQuery('');
        setScope('slot');
        setVisible(PAGE);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target?.slot, target?.dayLabel, !!target]);

    useEffect(() => setVisible(PAGE), [query, scope]);

    const results = useMemo(() => {
        if (!slot) return [];
        const q = fold(query.trim());
        return recipes
            .filter((r) => (scope === 'slot' ? slotsOf(r).includes(slot) : scope === 'favorites' ? r.isFavorite : true))
            .filter((r) => !q || fold(`${r.title} ${r.ingredients.join(' ')} ${r.tags.join(' ')}`).includes(q))
            .sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.title.localeCompare(b.title));
    }, [recipes, query, scope, slot]);

    if (!target) return null;

    return (
        <Dialog
            title={tx.choose(target.slotLabel)}
            description={
                <>
                    <p>
                        <span className="capitalize">{target.dayLabel}</span>
                        {target.currentTitle ? <> · {tx.now}: {target.currentTitle}</> : null}
                    </p>
                    {target.currentIngredients && target.currentIngredients.length > 0 && (
                        <p className="mt-1">{target.currentIngredients.join(', ')}</p>
                    )}
                </>
            }
            onClose={onClose}
            size="xl"
            tall
            initialFocusRef={searchRef}
            toolbar={
                <>
                    <label className="relative block">
                        <span className="sr-only">{tx.searchLabel}</span>
                        <Glyph name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-xl text-muted-foreground pointer-events-none" />
                        <input
                            ref={searchRef}
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={tx.searchPlaceholder}
                            className="w-full min-h-11 rounded-xl border border-border bg-background pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/40"
                        />
                    </label>

                    <div className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5 scrollbar-hide" role="group" aria-label={tx.showGroup}>
                        <Chip active={scope === 'slot'} onClick={() => setScope('slot')}>
                            <Glyph name="restaurant" className="text-lg" />
                            {tx.forSlot(target.slotLabel)}
                        </Chip>
                        <Chip active={scope === 'all'} onClick={() => setScope('all')}>
                            <Glyph name="grid_view" className="text-lg" />
                            {tx.all}
                        </Chip>
                        <Chip active={scope === 'favorites'} onClick={() => setScope('favorites')}>
                            <Glyph name="favorite" className="text-lg" />
                            {tx.favorites}
                        </Chip>
                    </div>
                </>
            }
        >
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={onCustom}
                    className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border border-border text-sm font-medium text-foreground hover:border-primary/40 cursor-pointer transition-colors"
                >
                    <Glyph name="edit" className="text-lg" />
                    {target.currentTitle ? tx.editManual : tx.writeOwn}
                </button>
                {onRemove && (
                    <button
                        type="button"
                        onClick={onRemove}
                        className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive cursor-pointer transition-colors"
                    >
                        <Glyph name="delete" className="text-lg" />
                        {tx.removeDish}
                    </button>
                )}
            </div>

            {onCopy && copyDays && copyDays.length > 0 && (
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label={tx.copyGroup}>
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                        <Glyph name="content_copy" className="text-lg" />
                        {tx.copyTo}
                    </span>
                    {copyDays.map((d) => (
                        <button
                            key={d.date}
                            type="button"
                            disabled={d.occupied}
                            title={d.occupied ? tx.dayOccupied : undefined}
                            onClick={() => onCopy(d.date)}
                            className="min-h-10 px-3 rounded-xl border border-border text-sm font-medium capitalize text-foreground hover:border-primary/40 transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                        >
                            {d.label}
                        </button>
                    ))}
                </div>
            )}
            <p className="text-sm text-muted-foreground" aria-live="polite">
                {tx.count(results.length)}
            </p>

            {results.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-12 text-center">
                    <Glyph name="search_off" className="text-4xl text-muted-foreground/60" />
                    <p className="text-sm text-muted-foreground text-pretty max-w-xs">
                        {scope === 'all' ? tx.emptyAll : tx.emptySlotOrFav}
                    </p>
                    <button
                        type="button"
                        onClick={onCustom}
                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-rosa-soft text-vino text-sm font-semibold cursor-pointer"
                    >
                        <Glyph name="edit" className="text-lg" />
                        {tx.writeOwn}
                    </button>
                </div>
            ) : (
                <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {results.slice(0, visible).map((r) => {
                        const selected = fold(r.title) === fold(target.currentTitle ?? '');
                        return (
                            <li key={r.id}>
                                <button
                                    type="button"
                                    onClick={() => onPick(r)}
                                    aria-pressed={selected}
                                    className={`group w-full h-full text-left flex flex-col gap-2 rounded-2xl border p-2 transition-colors cursor-pointer ${
                                        selected ? 'border-primary ring-2 ring-primary/40' : 'border-border hover:border-primary/40'
                                    }`}
                                >
                                    <span className="relative block aspect-[4/3] rounded-xl overflow-hidden bg-muted">
                                        {r.imageUrl ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={r.imageUrl}
                                                alt=""
                                                loading="lazy"
                                                className="absolute inset-0 size-full object-cover group-hover:scale-105 transition-transform duration-300"
                                            />
                                        ) : (
                                            <span className="absolute inset-0 flex items-center justify-center text-muted-foreground/60">
                                                <Glyph name="restaurant" className="text-4xl" />
                                            </span>
                                        )}
                                        {r.isFavorite && (
                                            <span className="absolute top-2 left-2 size-7 rounded-full bg-card/90 text-primary flex items-center justify-center">
                                                <Glyph name="favorite" className="text-base" />
                                            </span>
                                        )}
                                        {r.readyInMinutes ? (
                                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-xs font-medium tabular-nums">
                                                <Glyph name="schedule" className="text-sm" />
                                                {r.readyInMinutes} min
                                            </span>
                                        ) : null}
                                    </span>
                                    <span className="px-1 pb-1 text-sm font-medium text-foreground leading-snug line-clamp-2">{r.title}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {results.length > visible && (
                <button
                    type="button"
                    onClick={() => setVisible((n) => n + PAGE)}
                    className="self-center min-h-10 px-4 rounded-xl border border-border text-sm font-medium text-foreground hover:border-primary/40 cursor-pointer transition-colors"
                >
                    {tx.showMore}
                </button>
            )}
        </Dialog>
    );
};

export default MealPicker;
