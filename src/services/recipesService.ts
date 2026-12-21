import { supabase } from '@/lib/supabase';
import { getSessionUserId } from '@/lib/supabase/helpers';
import { aiFetch } from '@/lib/ai/consent';
import { titleKey, isSimilarTitle, findSimilarImage } from '@/lib/recipes/normalize';
import type { LibraryRecipe, NewRecipe, Recipe, RecipeLanguage } from '@/types/recipes';
import { parseRecipeBudget } from '@/lib/nutrition/recipeBudget';
import { photos as catalogPhotos } from '@/data/catalogPreview.generated.json';
import { LEGACY_RECIPE_KEYS, readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

const SUGGESTED_TAGS: Record<RecipeLanguage, string[]> = {
    es: ['Bajo IG', 'Antiinflamatoria', 'Desayuno', 'Almuerzo', 'Cena', 'Snack', 'Postre', 'Bebida', 'Fresca'],
    en: ['Low GI', 'Anti-inflammatory', 'Breakfast', 'Lunch', 'Dinner', 'Snack', 'Dessert', 'Drink', 'Refreshing'],
};

export const suggestedTags = (language: RecipeLanguage) => SUGGESTED_TAGS[language] ?? SUGGESTED_TAGS.en;

export const normalizeTag = (tag: string) => tag.trim().replace(/\s+/g, ' ');

export const cleanTags = (tags: string[]) =>
    Array.from(new Set(tags.map(normalizeTag).filter(Boolean)));

const currentUserId = () => getSessionUserId(supabase);

const STATE_NAME = 'recipe_state';
const CUSTOM_NAME = 'custom_recipes';
type LocalState = Record<string, { isFavorite: boolean; tags: string[] }>;

function getLocalState(userId: string | null): LocalState {
    if (typeof window === 'undefined') return {};
    const v = readUserJson(userId, STATE_NAME);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as LocalState) : {};
}

function getLocalCustomRecipes(userId: string | null): LibraryRecipe[] {
    if (typeof window === 'undefined') return [];
    const v = readUserJson(userId, CUSTOM_NAME);
    return Array.isArray(v) ? (v as LibraryRecipe[]) : [];
}

/**
 * Moves recipes from the old global key to their owner's own key (`ownerId` is 'guest' or an account id),
 * then deletes the old keys. The old favorites map had no owner, so it is dropped, never given to whoever is signed in.
 */
export function migrateLegacyRecipes(): void {
    if (typeof window === 'undefined') return;
    try {
        const raw = localStorage.getItem(LEGACY_RECIPE_KEYS.custom);
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                const byOwner = new Map<string | null, LibraryRecipe[]>();
                for (const r of list as LibraryRecipe[]) {
                    const owner = r?.ownerId === 'guest' ? null : typeof r?.ownerId === 'string' ? r.ownerId : undefined;
                    if (owner === undefined || typeof r?.id !== 'string') continue;
                    byOwner.set(owner, [...(byOwner.get(owner) ?? []), r]);
                }
                for (const [owner, items] of byOwner) {
                    const have = getLocalCustomRecipes(owner);
                    const fresh = items.filter((r) => !have.some((h) => h.id === r.id));
                    writeUserJson(owner, CUSTOM_NAME, [...fresh, ...have]);
                }
            }
        }
    } catch {
        // Corrupt legacy data: drop it below.
    }
    try {
        localStorage.removeItem(LEGACY_RECIPE_KEYS.custom);
        localStorage.removeItem(LEGACY_RECIPE_KEYS.state);
    } catch {
        // Storage blocked.
    }
}

const rowToRecipe = (row: any): Recipe => ({
    id: row.id,
    ownerId: row.owner_id ?? null,
    source: row.source,
    language: row.language,
    title: row.title,
    titleEn: row.title_en ?? row.titleEn ?? undefined,
    description: row.description ?? '',
    descriptionEn: row.description_en ?? row.descriptionEn ?? undefined,
    imageUrl: row.image_url ?? null,
    readyInMinutes: row.ready_in_minutes ?? null,
    servings: row.servings ?? null,
    ingredients: (row.ingredients ?? []) as string[],
    steps: (row.steps ?? []) as string[],
    ingredientsEn: (row.ingredients_en ?? row.ingredientsEn ?? undefined) as string[] | undefined,
    stepsEn: (row.steps_en ?? row.stepsEn ?? undefined) as string[] | undefined,
    country: row.country ?? undefined,
    region: row.region ?? undefined,
    nutrition: row.nutrition ?? undefined,
    budget: parseRecipeBudget(row.budget),
    tags: row.tags ?? [],
    createdAt: row.created_at,
});

const enrichFromCatalog = (r: LibraryRecipe, cat: LibraryRecipe | undefined): LibraryRecipe =>
    cat
        ? {
            ...r,
            titleEn: r.titleEn ?? cat.titleEn,
            descriptionEn: r.descriptionEn ?? cat.descriptionEn,
            ingredientsEn: r.ingredientsEn ?? cat.ingredientsEn,
            stepsEn: r.stepsEn ?? cat.stepsEn,
            country: r.country ?? cat.country,
            region: r.region ?? cat.region,
            imageUrl: r.imageUrl || cat.imageUrl || null,
        }
        : r;

function indexByTitle<T>(items: T[], getId: (item: T) => string, getTitle: (item: T) => string) {
    const byId = new Map<string, T>();
    const byLower = new Map<string, T>();
    const byKey = new Map<string, T>();
    const byWord = new Map<string, T[]>();
    for (const item of items) {
        const id = getId(item);
        if (!byId.has(id)) byId.set(id, item);
        const lower = getTitle(item).toLowerCase();
        if (!byLower.has(lower)) byLower.set(lower, item);
        const key = titleKey(getTitle(item));
        if (key && !byKey.has(key)) byKey.set(key, item);
        for (const w of key.split(' ')) {
            if (w.length < 4) continue;
            const bucket = byWord.get(w);
            if (bucket) bucket.push(item);
            else byWord.set(w, [item]);
        }
    }
    return { byId, byLower, byKey, byWord };
}

function findWordCandidates<T>(byWord: Map<string, T[]>, title: string): T[] {
    const seen = new Set<T>();
    for (const w of titleKey(title).split(' ')) {
        if (w.length < 4) continue;
        for (const item of byWord.get(w) ?? []) seen.add(item);
    }
    return Array.from(seen);
}

async function fetchAllRemoteRecipes(): Promise<any[]> {
    const PAGE = 1000;
    const rows: any[] = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
            .from('recipes')
            .select('*')
            .order('created_at', { ascending: false })
            .range(from, from + PAGE - 1);
        if (error) throw error;
        if (!data?.length) return rows;
        rows.push(...data);
        if (data.length < PAGE) return rows;
    }
}

/** Catalog recipes, the user's private recipes, and the user's favorites/tags on them. */
export async function listLibrary(): Promise<LibraryRecipe[]> {
    migrateLegacyRecipes();
    const userId = await currentUserId();
    const localState = getLocalState(userId);
    const localCustom = getLocalCustomRecipes(userId);

    // Load recipe content only in consumers that need the library, not in the dashboard bundle.
    const { CATALOG_RECIPES } = await import('@/data/seedRecipes');
    const baseRecipes: LibraryRecipe[] = CATALOG_RECIPES.map((r) => {
        const s = localState[r.id];
        return {
            ...r,
            isFavorite: !!s?.isFavorite,
            myTags: s?.tags ?? [],
        };
    });

    if (!userId) {
        // Guest mode / offline: return local catalog + local custom
        return [...localCustom, ...baseRecipes];
    }

    try {
        const [remoteRows, stateRes] = await Promise.all([
            fetchAllRemoteRecipes(),
            Promise.resolve().then(() => supabase.from('user_recipes').select('recipe_id, is_favorite, tags').eq('user_id', userId)),
        ]);

        const remoteState = new Map<string, { is_favorite: boolean; tags: string[] }>();
        (stateRes.data ?? []).forEach((s: any) => remoteState.set(s.recipe_id, s));

        const baseIndex = indexByTitle(baseRecipes, (c) => c.id, (c) => c.title);
        const remoteRecipes: LibraryRecipe[] = remoteRows.map((row) => {
            const s = remoteState.get(row.id);
            const r = rowToRecipe(row);
            const cat =
                baseIndex.byId.get(row.id) ??
                baseIndex.byLower.get(row.title.toLowerCase()) ??
                baseIndex.byKey.get(titleKey(row.title)) ??
                findWordCandidates(baseIndex.byWord, row.title).find((c) => isSimilarTitle(c.title, row.title));
            return enrichFromCatalog({ ...r, isFavorite: !!s?.is_favorite, myTags: s?.tags ?? [] }, cat);
        });

        // Merge: remote recipes take precedence, catalog items complement if not present
        const merged: LibraryRecipe[] = [...remoteRecipes];
        const remoteIndex = indexByTitle(
            remoteRecipes.map((r, i) => ({ r, i })),
            (x) => x.r.id,
            (x) => x.r.title,
        );
        for (const cat of baseRecipes) {
            const hit =
                remoteIndex.byId.get(cat.id) ??
                remoteIndex.byLower.get(cat.title.toLowerCase()) ??
                remoteIndex.byKey.get(titleKey(cat.title)) ??
                findWordCandidates(remoteIndex.byWord, cat.title).find((m) => isSimilarTitle(m.r.title, cat.title));
            const existingIndex = hit ? hit.i : -1;
            if (existingIndex === -1) {
                const s = remoteState.get(cat.id);
                merged.push({
                    ...cat,
                    isFavorite: s ? !!s.is_favorite : cat.isFavorite,
                    myTags: s?.tags ?? cat.myTags,
                });
            } else {
                merged[existingIndex] = enrichFromCatalog(merged[existingIndex], cat);
            }
        }

        // Include recipes saved locally during an offline/failed write for this account.
        const mergedIds = new Set(merged.map((m) => m.id));
        for (let i = localCustom.length - 1; i >= 0; i--) {
            if (!mergedIds.has(localCustom[i].id)) merged.unshift(localCustom[i]);
        }

        const withPhoto = merged.filter((m) => m.imageUrl);
        return merged.map((m) => (m.imageUrl ? m : { ...m, imageUrl: findSimilarImage(m.title, withPhoto) }));
    } catch (err) {
        console.warn('Falling back to local recipes catalog:', err);
        return [...localCustom, ...baseRecipes];
    }
}

/** Photo references for the dashboard; does not download recipe ingredients or steps. */
export async function listRecipePhotos(): Promise<{ title: string; imageUrl: string | null }[]> {
    migrateLegacyRecipes();
    const userId = await currentUserId();
    const local = getLocalCustomRecipes(userId).map(({ title, imageUrl }) => ({ title, imageUrl }));
    if (!userId) return local;
    try {
        const { data, error } = await supabase.from('recipes')
            .select('title, image_url').order('created_at', { ascending: false }).limit(1000);
        if (error) return local;
        const photos = [...(data ?? []).map((row) => ({ title: row.title, imageUrl: row.image_url })), ...local];
        const candidates = [...photos, ...catalogPhotos].filter((photo) => photo.imageUrl);
        return photos.map((photo) => photo.imageUrl ? photo : { ...photo, imageUrl: findSimilarImage(photo.title, candidates) });
    } catch {
        return local;
    }
}

/** Saves the user's favorite flag and personal tags for a recipe. */
export async function saveUserState(
    recipeId: string,
    state: { isFavorite: boolean; myTags: string[] }
): Promise<void> {
    migrateLegacyRecipes();
    const userId = await currentUserId();
    if (typeof window !== 'undefined') {
        const local = getLocalState(userId);
        local[recipeId] = { isFavorite: state.isFavorite, tags: cleanTags(state.myTags) };
        writeUserJson(userId, STATE_NAME, local);
    }

    if (!userId) return;

    const { error } = await supabase.from('user_recipes').upsert(
        {
            user_id: userId,
            recipe_id: recipeId,
            is_favorite: state.isFavorite,
            tags: cleanTags(state.myTags),
        },
        { onConflict: 'user_id,recipe_id' }
    );
    if (error) {
        console.warn('Failed to persist user state to supabase:', error);
    }
}

/** Creates a private recipe only its author can see. */
export async function createCustomRecipe(input: NewRecipe): Promise<LibraryRecipe> {
    migrateLegacyRecipes();
    const userId = await currentUserId();

    if (!userId) {
        // Store in local storage for guest
        const newLibRecipe: LibraryRecipe = {
            id: `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            ownerId: 'guest',
            source: 'custom',
            language: input.language,
            title: input.title.trim(),
            description: input.description?.trim() || '',
            imageUrl: input.imageUrl?.trim() || null,
            readyInMinutes: input.readyInMinutes ?? null,
            servings: input.servings ?? null,
            ingredients: input.ingredients,
            steps: input.steps,
            nutrition: input.nutrition ?? undefined,
            budget: input.budget ?? undefined,
            tags: cleanTags(input.tags),
            createdAt: new Date().toISOString(),
            isFavorite: false,
            myTags: [],
        };

        if (typeof window !== 'undefined') {
            const list = getLocalCustomRecipes(null);
            list.unshift(newLibRecipe);
            writeUserJson(null, CUSTOM_NAME, list);
        }

        return newLibRecipe;
    }

    try {
        const baseRow: Record<string, unknown> = {
            owner_id: userId,
            source: 'custom',
            language: input.language,
            title: input.title.trim(),
            title_key: titleKey(input.title),
            description: input.description?.trim() || null,
            image_url: input.imageUrl?.trim() || null,
            ready_in_minutes: input.readyInMinutes ?? null,
            servings: input.servings ?? null,
            ingredients: input.ingredients,
            steps: input.steps,
            nutrition: input.nutrition ?? null,
            tags: cleanTags(input.tags),
        };
        const rowWithBudget: Record<string, unknown> = input.budget ? { ...baseRow, budget: input.budget } : baseRow;
        let { data, error } = await supabase
            .from('recipes')
            .insert(rowWithBudget)
            .select()
            .single();
        if (error && input.budget && (error.code === '42703' || error.code === 'PGRST204')) {
            ({ data, error } = await supabase.from('recipes').insert(baseRow).select().single());
        }
        if (error) throw error;
        return { ...rowToRecipe(data), isFavorite: false, myTags: [] };
    } catch (err) {
        console.warn('Falling back to local storage custom recipe:', err);
        const fallback: LibraryRecipe = {
            id: `custom-${Date.now()}`,
            ownerId: userId,
            source: 'custom',
            language: input.language,
            title: input.title.trim(),
            description: input.description?.trim() || '',
            imageUrl: input.imageUrl?.trim() || null,
            readyInMinutes: input.readyInMinutes ?? null,
            servings: input.servings ?? null,
            ingredients: input.ingredients,
            steps: input.steps,
            nutrition: input.nutrition ?? undefined,
            budget: input.budget ?? undefined,
            tags: cleanTags(input.tags),
            createdAt: new Date().toISOString(),
            isFavorite: false,
            myTags: [],
        };
        if (typeof window !== 'undefined') {
            const list = getLocalCustomRecipes(userId);
            list.unshift(fallback);
            writeUserJson(userId, CUSTOM_NAME, list);
        }
        return fallback;
    }
}

/** Deletes a private recipe (RLS only allows the owner, or removes a local fallback). */
export async function deleteOwnRecipe(recipeId: string): Promise<void> {
    if (recipeId.startsWith('custom-')) {
        const userId = await currentUserId();
        if (typeof window !== 'undefined') {
            const next = getLocalCustomRecipes(userId).filter((r) => r.id !== recipeId);
            writeUserJson(userId, CUSTOM_NAME, next);
        }
        return;
    }
    const { error } = await supabase.from('recipes').delete().eq('id', recipeId);
    if (error) throw error;
}

export interface GenerateResult {
    saved: { id: string; title: string }[];
    duplicates: string[];
}

/** Asks the server to create recipes with Gemini and add the new ones to the shared catalog. */
export async function generateRecipes(params: {
    ingredients: string[];
    phase: string;
    dietary: string[];
    language: RecipeLanguage;
    /** Foods the user enjoys (names, in the recipe language). */
    likes?: string[];
    /** Foods the user dislikes (names, in the recipe language). */
    avoid?: string[];
    /** Declared allergies/intolerances (hard exclusion). */
    allergies?: string[];
    /** Per-serving protein range [min, max] g for one meal of the user's plan. */
    proteinPerMeal?: [number, number];
    /** The user tracks PMOS. */
    pmos?: boolean;
}): Promise<GenerateResult> {
    const response = await aiFetch('/api/recipes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
    }, 'food');
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Recipe generation failed (${response.status})`);
    return data as GenerateResult;
}
