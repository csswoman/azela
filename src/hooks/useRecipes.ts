'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import type { LibraryRecipe, NewRecipe, RecipeBudget } from '@/types/recipes';
import { allergensIn, avoidedIn, likedIn, type FoodPreferences } from '@/lib/nutrition/foodPreferences';
import { evaluatePmosImpact } from '@/lib/nutrition/pmosImpact';
import { resolveRecipeBudget } from '@/lib/nutrition/recipeBudget';
import {
    listLibrary,
    saveUserState,
    createCustomRecipe,
    deleteOwnRecipe,
    cleanTags,
} from '@/services/recipesService';

export type RecipeSortOption = 'recommended' | 'protein' | 'time' | 'calories' | 'alphabetical';

export type PmosAxisFilter = 'glucose' | 'inflammation' | 'hormones';

export interface RecipeFilters {
    text: string;
    favoritesOnly: boolean;
    mineOnly: boolean;
    tags: string[];
    /** Meal category: all, breakfast, lunch, dinner, snack, dessert */
    category?: string;
    /** Catalog origin slug (e.g. 'peru'); undefined shows all. */
    country?: string;
    /** Maximum readyInMinutes (e.g. 15, 30, 45); undefined shows all. */
    maxMinutes?: number;
    /** Estimated or explicit budget tier; undefined shows all. */
    budget?: RecipeBudget;
    /** PMOS nutrition profile axes (balanced glucose, anti-inflammatory sources, hormone support). */
    pmosAxes?: PmosAxisFilter[];
    /** Sorting order */
    sortBy: RecipeSortOption;
    /** Hide recipes that contain a food the user avoids. */
    skipAvoided: boolean;
    /** Only recipes that contain at least one food the user likes. */
    withLiked: boolean;
}

export const EMPTY_RECIPE_FILTERS: RecipeFilters = {
    text: '',
    favoritesOnly: false,
    mineOnly: false,
    tags: [],
    category: undefined,
    country: undefined,
    maxMinutes: undefined,
    budget: undefined,
    pmosAxes: [],
    sortBy: 'recommended',
    skipAvoided: false,
    withLiked: false,
};

import { tagKey, tagLabel } from '@/lib/nutrition/recipeTags';

const allTagsOf = (r: LibraryRecipe) => [...r.tags, ...r.myTags];

export function useRecipes(
    foods: Pick<FoodPreferences, 'likes' | 'avoid' | 'allergies'> = { likes: [], avoid: [], allergies: [] },
    lang: 'es' | 'en' = 'es'
) {
    const [recipes, setRecipes] = useState<LibraryRecipe[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filters, setFilters] = useState<RecipeFilters>(EMPTY_RECIPE_FILTERS);

    const userId = useAppStore((s) => s.user?.id ?? null);
    const authReady = useAppStore((s) => s.authReady);
    // Id of the load that may still write state; a response from an earlier account or load is dropped.
    const loadId = useRef(0);
    const owner = useRef<string | null | undefined>(undefined);
    const refresh = useCallback(async () => {
        if (!authReady) return;
        const mine = ++loadId.current;
        try {
            setError(null);
            const list = await listLibrary();
            if (mine === loadId.current) setRecipes(list);
        } catch (err) {
            if (mine !== loadId.current) return;
            console.error('Error loading recipes:', err);
            setError('Could not load recipes.');
        } finally {
            if (mine === loadId.current) setLoading(false);
        }
    }, [authReady, userId]);
    useEffect(() => {
        if (!authReady) return;
        owner.current = userId;
        // The previous account's recipes never show while this one loads.
        setRecipes([]);
        setLoading(true);
        refresh();
        return () => {
            loadId.current++;
            owner.current = undefined;
        };
    }, [authReady, userId, refresh]);
    const patchLocal = (id: string, patch: Partial<LibraryRecipe>) =>
        setRecipes((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

    const updateState = async (recipe: LibraryRecipe, patch: { isFavorite?: boolean; myTags?: string[] }) => {
        const next = {
            isFavorite: patch.isFavorite ?? recipe.isFavorite,
            myTags: patch.myTags !== undefined ? cleanTags(patch.myTags) : recipe.myTags,
        };
        if (owner.current !== userId) return;
        patchLocal(recipe.id, next);
        try {
            await saveUserState(recipe.id, next);
        } catch (err) {
            console.error('Error saving recipe state:', err);
            if (owner.current !== userId) return;
            patchLocal(recipe.id, { isFavorite: recipe.isFavorite, myTags: recipe.myTags });
        }
    };

    const toggleFavorite = (recipe: LibraryRecipe) => updateState(recipe, { isFavorite: !recipe.isFavorite });
    const setMyTags = (recipe: LibraryRecipe, tags: string[]) => updateState(recipe, { myTags: tags });

    const addCustom = async (input: NewRecipe) => {
        const created = await createCustomRecipe(input);
        if (owner.current === userId) setRecipes((prev) => [created, ...prev]);
        return created;
    };

    const removeOwn = async (recipe: LibraryRecipe) => {
        await deleteOwnRecipe(recipe.id);
        setRecipes((prev) => prev.filter((r) => r.id !== recipe.id));
    };

    // One option per canonical tag, most used first.
    const tagOptions = useMemo(() => {
        const counts = new Map<string, number>();
        for (const r of recipes) {
            for (const key of new Set(allTagsOf(r).map(tagKey))) counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        const labelOf = new Map<string, string>();
        for (const r of recipes) for (const t of allTagsOf(r)) if (!labelOf.has(tagKey(t))) labelOf.set(tagKey(t), tagLabel(t, lang));
        return Array.from(counts, ([key, count]) => ({ key, label: labelOf.get(key) ?? key, count }))
            .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    }, [recipes, lang]);

    const countryOptions = useMemo(
        () => Array.from(new Set(recipes.map((r) => r.country).filter((c): c is string => !!c))).sort(),
        [recipes]
    );
    const { likes, avoid, allergies = [] } = foods;
    const filtered = useMemo(() => {
        const text = filters.text.trim().toLowerCase();
        const base = recipes.filter((r) => {
            if (allergies.length > 0 && allergensIn(r, allergies).length > 0) return false;
            if (filters.favoritesOnly && !r.isFavorite) return false;
            if (filters.mineOnly && r.ownerId === null) return false;
            if (filters.skipAvoided && avoidedIn(r, avoid).length > 0) return false;
            if (filters.withLiked && likedIn(r, likes).length === 0) return false;
            if (filters.country && r.country !== filters.country) return false;
            if (filters.maxMinutes && (r.readyInMinutes == null || r.readyInMinutes > filters.maxMinutes)) return false;
            if (filters.budget && resolveRecipeBudget(r) !== filters.budget) return false;
            if (filters.category) {
                const rTags = allTagsOf(r).map((t) => tagKey(t));
                if (!rTags.includes(tagKey(filters.category))) return false;
            }
            if (filters.tags.length > 0) {
                const keys = allTagsOf(r).map(tagKey);
                if (!filters.tags.every((t) => keys.includes(t))) return false;
            }
            if (filters.pmosAxes && filters.pmosAxes.length > 0) {
                const n = r.nutrition;
                const impact = evaluatePmosImpact({
                    ingredients: r.ingredients,
                    carbs: n?.carbohydrates,
                    fiber: n?.fiber,
                    sugars: n?.sugars,
                    protein: n?.protein,
                    fat: n?.fat,
                });
                const matchesAxes = filters.pmosAxes.every((axis) => {
                    if (axis === 'glucose') return impact.glucose === 'balanced';
                    if (axis === 'inflammation') return impact.inflammation === 'sources';
                    return impact.hormones !== 'unknown';
                });
                if (!matchesAxes) return false;
            }
            if (text) {
                const haystack = [
                    r.title,
                    r.titleEn,
                    r.description,
                    r.descriptionEn,
                    r.country,
                    r.region,
                    ...allTagsOf(r),
                    ...r.ingredients,
                    ...(r.ingredientsEn || []),
                ].filter(Boolean).join(' ').toLowerCase();
                if (!haystack.includes(text)) return false;
            }
            return true;
        });

        // Sorting
        const titleOf = (r: LibraryRecipe) => (lang === 'en' && r.titleEn ? r.titleEn : r.title);
        const sortBy = filters.sortBy || 'recommended';
        return [...base].sort((a, b) => {
            // Favorites always bubble up slightly when in recommended mode
            if (sortBy === 'recommended') {
                const favDiff = Number(b.isFavorite) - Number(a.isFavorite);
                if (favDiff !== 0) return favDiff;

                // Match with liked foods count
                if (likes.length > 0) {
                    const likedB = likedIn(b, likes).length;
                    const likedA = likedIn(a, likes).length;
                    if (likedB !== likedA) return likedB - likedA;
                }

                // Balance with protein density if otherwise tied
                const protB = b.nutrition?.protein ?? 0;
                const protA = a.nutrition?.protein ?? 0;
                if (protB !== protA) return protB - protA;

                return titleOf(a).localeCompare(titleOf(b));
            }

            if (sortBy === 'protein') {
                const protB = b.nutrition?.protein ?? 0;
                const protA = a.nutrition?.protein ?? 0;
                return protB - protA || titleOf(a).localeCompare(titleOf(b));
            }

            if (sortBy === 'time') {
                const timeA = a.readyInMinutes ?? 999;
                const timeB = b.readyInMinutes ?? 999;
                return timeA - timeB || titleOf(a).localeCompare(titleOf(b));
            }

            if (sortBy === 'calories') {
                const calA = a.nutrition?.calories ?? 9999;
                const calB = b.nutrition?.calories ?? 9999;
                return calA - calB || titleOf(a).localeCompare(titleOf(b));
            }

            if (sortBy === 'alphabetical') {
                return titleOf(a).localeCompare(titleOf(b));
            }

            return 0;
        });
    }, [recipes, filters, likes, avoid, allergies, lang]);

    return {
        recipes,
        filtered,
        tagOptions,
        countryOptions,
        loading,
        error,
        filters,
        setFilters,
        refresh,
        toggleFavorite,
        setMyTags,
        addCustom,
        removeOwn,
    };
}
