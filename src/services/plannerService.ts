import { supabase } from '@/lib/supabase';
import { aiFetch } from '@/lib/ai/consent';
import { PANTRY_CHANGED_EVENT } from '@/lib/sync/recordEvents';
import { addDays, weekDays, type MealSlot } from '@/lib/planner/week';
import {
    findFoodCatalogMatch,
    inferPantryCategory,
    parseQuantityText,
    type PantryCategory,
    type PantryLocation,
    type PantryStockStatus,
} from '@/lib/planner/pantry';
import type { GeneratedPlan } from '@/lib/planner/plan';
import { buildPlanFromRecipes } from '@/lib/planner/fromRecipes';
import { listLibrary } from '@/services/recipesService';

export interface MealEntry {
    id: string;
    date: string;
    slot: MealSlot;
    title: string;
    ingredients: string[];
    done: boolean;
    servings?: number;
    batchGroup?: string | null;
    leftoversFrom?: string | null;
    leftoversNote?: string | null;
}

export interface WorkoutEntry {
    id: string;
    date: string;
    kind: 'video' | 'gym' | 'rest';
    videoId: string | null;
    title: string;
    durationMinutes: number | null;
    done: boolean;
}

export interface PantryItem {
    id: string;
    name: string;
    expiresAt?: string | null;
    quantity?: string | null;
    location?: PantryLocation | null;
    stockStatus?: PantryStockStatus;
    numericQty?: number | null;
    unit?: string | null;
    minQty?: number | null;
    catalogFoodId?: string | null;
    category?: PantryCategory | null;
}

export interface PantryItemPatch {
    name?: string;
    expiresAt?: string | null;
    quantity?: string | null;
    location?: PantryLocation | null;
    stockStatus?: PantryStockStatus;
    numericQty?: number | null;
    unit?: string | null;
    minQty?: number | null;
    catalogFoodId?: string | null;
    category?: PantryCategory | null;
}

export interface FrequentMeal {
    id: string;
    slot: MealSlot;
    title: string;
    ingredients: string[];
    readyInMinutes: number | null;
    recipeId: string | null;
    useCount: number;
    lastUsedAt: string | null;
}

export interface HouseholdSettings {
    defaultServings: number;
    weeklyBudget: number | null;
    currency: string;
}

function isSchemaMissingError(error: any): boolean {
    const code = String(error?.code ?? '');
    const msg = String(error?.message ?? '').toLowerCase();
    return code === '42703' || code === '42P01' || code === 'PGRST204' || code === 'PGRST205'
        || msg.includes('does not exist') || msg.includes('could not find');
}

async function currentUserId(): Promise<string> {
    const { data: { session } } = await supabase.auth.getSession();
    const id = session?.user?.id;
    if (!id) throw new Error('Not signed in');
    return id;
}

const toMeal = (r: any): MealEntry => ({
    id: r.id,
    date: String(r.plan_date).slice(0, 10),
    slot: r.slot,
    title: r.title,
    ingredients: (r.ingredients ?? []) as string[],
    done: !!r.done,
    servings: r.servings != null ? Number(r.servings) : 1,
    batchGroup: r.batch_group ?? null,
    leftoversFrom: r.leftovers_from ?? null,
    leftoversNote: r.leftovers_note ?? null,
});

const toWorkout = (r: any): WorkoutEntry => ({
    id: r.id,
    date: String(r.plan_date).slice(0, 10),
    kind: r.kind,
    videoId: r.video_id ?? null,
    title: r.title,
    durationMinutes: r.duration_minutes ?? null,
    done: !!r.done,
});

const toNumOrNull = (v: unknown): number | null => {
    if (v == null || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};

const toPantry = (r: any): PantryItem => ({
    id: r.id,
    name: r.name,
    expiresAt: r.expires_at ? String(r.expires_at).slice(0, 10) : null,
    quantity: r.quantity ?? null,
    location: r.location === 'fridge' || r.location === 'freezer' || r.location === 'pantry' ? r.location : null,
    stockStatus: r.stock_status === 'low' || r.stock_status === 'out' ? r.stock_status : 'in_stock',
    numericQty: toNumOrNull(r.numeric_qty),
    unit: r.unit ?? null,
    minQty: toNumOrNull(r.min_qty),
    catalogFoodId: r.catalog_food_id ?? null,
    category: r.category ?? null,
});

export async function loadWeek(weekStart: string) {
    const userId = await currentUserId();
    const end = addDays(weekStart, 6);
    const [meals, workouts, checks] = await Promise.all([
        supabase.from('meal_plan_entries').select('*').eq('user_id', userId).gte('plan_date', weekStart).lte('plan_date', end),
        supabase.from('workout_plan_entries').select('*').eq('user_id', userId).gte('plan_date', weekStart).lte('plan_date', end),
        supabase.from('grocery_checks').select('item_key').eq('user_id', userId).eq('week_start', weekStart),
    ]);
    if (meals.error) throw meals.error;
    if (workouts.error) throw workouts.error;
    if (checks.error) throw checks.error;
    return {
        meals: (meals.data ?? []).map(toMeal),
        workouts: (workouts.data ?? []).map(toWorkout),
        checked: (checks.data ?? []).map((c) => c.item_key as string),
    };
}

/** Meals and workout planned for one day, without the week's grocery data. */
export async function loadDay(date: string) {
    const userId = await currentUserId();
    const [meals, workouts] = await Promise.all([
        supabase.from('meal_plan_entries').select('*').eq('user_id', userId).eq('plan_date', date),
        supabase.from('workout_plan_entries').select('*').eq('user_id', userId).eq('plan_date', date),
    ]);
    if (meals.error) throw meals.error;
    if (workouts.error) throw workouts.error;
    return {
        meals: (meals.data ?? []).map(toMeal),
        workout: (workouts.data ?? []).map(toWorkout)[0] ?? null,
    };
}

export async function saveMeal(input: {
    date: string;
    slot: MealSlot;
    title: string;
    ingredients: string[];
    servings?: number;
    batchGroup?: string | null;
    leftoversFrom?: string | null;
    leftoversNote?: string | null;
}) {
    const userId = await currentUserId();
    const basePayload = {
        user_id: userId,
        plan_date: input.date,
        slot: input.slot,
        title: input.title,
        ingredients: input.ingredients,
        done: false,
    };
    const extendedPayload = {
        ...basePayload,
        ...(input.servings != null ? { servings: Math.min(20, Math.max(1, Math.round(input.servings))) } : {}),
        ...(input.batchGroup !== undefined ? { batch_group: input.batchGroup?.trim() || null } : {}),
        ...(input.leftoversFrom !== undefined ? { leftovers_from: input.leftoversFrom || null } : {}),
        ...(input.leftoversNote !== undefined ? { leftovers_note: input.leftoversNote?.trim() || null } : {}),
    };
    let { data, error } = await supabase
        .from('meal_plan_entries')
        .upsert(extendedPayload, { onConflict: 'user_id,plan_date,slot' })
        .select()
        .single();
    if (error && isSchemaMissingError(error)) {
        const retry = await supabase
            .from('meal_plan_entries')
            .upsert(basePayload, { onConflict: 'user_id,plan_date,slot' })
            .select()
            .single();
        data = retry.data;
        error = retry.error;
    }
    if (error) throw error;
    return toMeal(data);
}

export async function updateMealMeta(
    id: string,
    patch: { servings?: number; batchGroup?: string | null; leftoversFrom?: string | null; leftoversNote?: string | null },
) {
    const payload: Record<string, any> = {};
    if (patch.servings != null) payload.servings = Math.min(20, Math.max(1, Math.round(patch.servings)));
    if (patch.batchGroup !== undefined) payload.batch_group = patch.batchGroup?.trim() || null;
    if (patch.leftoversFrom !== undefined) payload.leftovers_from = patch.leftoversFrom || null;
    if (patch.leftoversNote !== undefined) payload.leftovers_note = patch.leftoversNote?.trim() || null;
    if (Object.keys(payload).length === 0) return;
    const { error } = await supabase.from('meal_plan_entries').update(payload).eq('id', id);
    if (error && !isSchemaMissingError(error)) throw error;
}

export async function saveWorkout(input: Omit<WorkoutEntry, 'id' | 'done'>) {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('workout_plan_entries')
        .upsert(
            {
                user_id: userId,
                plan_date: input.date,
                kind: input.kind,
                video_id: input.videoId,
                title: input.title,
                duration_minutes: input.durationMinutes,
                done: false,
            },
            { onConflict: 'user_id,plan_date' },
        )
        .select()
        .single();
    if (error) throw error;
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('cyclesync:today-changed'));
    return toWorkout(data);
}

/** Moves a planned workout to another date, optionally turning the original day into a rest day. */
export async function moveWorkoutToDate(
    workout: WorkoutEntry,
    targetDate: string,
    leaveRest?: { title: string },
) {
    const moved = await saveWorkout({
        date: targetDate,
        kind: workout.kind,
        videoId: workout.videoId,
        title: workout.title,
        durationMinutes: workout.durationMinutes,
    });
    if (leaveRest) {
        const rest = await saveWorkout({
            date: workout.date,
            kind: 'rest',
            videoId: null,
            title: leaveRest.title,
            durationMinutes: null,
        });
        return { moved, current: rest };
    }
    await deleteEntry('workout', workout.id);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('cyclesync:today-changed'));
    return { moved, current: null };
}

export async function setDone(table: 'meal' | 'workout', id: string, done: boolean) {
    const { error } = await supabase
        .from(table === 'meal' ? 'meal_plan_entries' : 'workout_plan_entries')
        .update({ done })
        .eq('id', id);
    if (error) throw error;
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('cyclesync:today-changed'));
}

export async function deleteEntry(table: 'meal' | 'workout', id: string) {
    const { error } = await supabase
        .from(table === 'meal' ? 'meal_plan_entries' : 'workout_plan_entries')
        .delete()
        .eq('id', id);
    if (error) throw error;
}

/** Writes an AI-generated plan into the given week, replacing the entries of the days/slots it covers. */
export async function applyGeneratedPlan(weekStart: string, plan: GeneratedPlan, titles: { video: Map<string, string> }) {
    const userId = await currentUserId();
    const days = weekDays(weekStart);

    if (plan.meals.length > 0) {
        const { error } = await supabase.from('meal_plan_entries').upsert(
            plan.meals.map((m) => ({
                user_id: userId,
                plan_date: days[m.day],
                slot: m.slot,
                title: m.title,
                ingredients: m.ingredients,
                done: false,
            })),
            { onConflict: 'user_id,plan_date,slot' },
        );
        if (error) throw error;
    }

    if (plan.workouts.length > 0) {
        const { error } = await supabase.from('workout_plan_entries').upsert(
            plan.workouts.map((w) => ({
                user_id: userId,
                plan_date: days[w.day],
                kind: w.kind,
                video_id: w.videoId,
                title: (w.videoId && titles.video.get(w.videoId)) || w.title,
                duration_minutes: w.durationMinutes,
                done: false,
            })),
            { onConflict: 'user_id,plan_date' },
        );
        if (error) throw error;
    }
}

export async function clearWeek(weekStart: string) {
    const userId = await currentUserId();
    const end = addDays(weekStart, 6);
    const [m, w] = await Promise.all([
        supabase.from('meal_plan_entries').delete().eq('user_id', userId).gte('plan_date', weekStart).lte('plan_date', end),
        supabase.from('workout_plan_entries').delete().eq('user_id', userId).gte('plan_date', weekStart).lte('plan_date', end),
    ]);
    if (m.error) throw m.error;
    if (w.error) throw w.error;
}

export async function setGroceryChecked(weekStart: string, itemKey: string, checked: boolean) {
    const userId = await currentUserId();
    const q = checked
        ? supabase.from('grocery_checks').upsert({ user_id: userId, week_start: weekStart, item_key: itemKey })
        : supabase.from('grocery_checks').delete().eq('user_id', userId).eq('week_start', weekStart).eq('item_key', itemKey);
    const { error } = await q;
    if (error) throw error;
}

function emitPantryChanged() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(PANTRY_CHANGED_EVENT));
}

const PANTRY_COLS_EXTENDED = 'id, name, expires_at, quantity, location, stock_status, numeric_qty, unit, min_qty, catalog_food_id, category';
const PANTRY_COLS_LEGACY = 'id, name, expires_at, quantity';

function buildPantryDbPayload(patch: PantryItemPatch): Record<string, any> {
    const payload: Record<string, any> = {};
    if (patch.name !== undefined) payload.name = patch.name.trim().slice(0, 60);
    if (patch.expiresAt !== undefined) payload.expires_at = patch.expiresAt || null;
    if (patch.quantity !== undefined) payload.quantity = patch.quantity?.trim() || null;
    if (patch.location !== undefined) payload.location = patch.location || null;
    if (patch.stockStatus !== undefined) payload.stock_status = patch.stockStatus;
    if (patch.numericQty !== undefined) payload.numeric_qty = patch.numericQty != null && Number.isFinite(patch.numericQty) ? Math.max(0, patch.numericQty) : null;
    if (patch.unit !== undefined) payload.unit = patch.unit?.trim().slice(0, 24) || null;
    if (patch.minQty !== undefined) payload.min_qty = patch.minQty != null && Number.isFinite(patch.minQty) ? Math.max(0, patch.minQty) : null;
    if (patch.catalogFoodId !== undefined) payload.catalog_food_id = patch.catalogFoodId || null;
    if (patch.category !== undefined) payload.category = patch.category || null;
    return payload;
}

export async function listPantry(): Promise<PantryItem[]> {
    const userId = await currentUserId();
    let { data, error } = await supabase
        .from('pantry_items')
        .select(PANTRY_COLS_EXTENDED)
        .eq('user_id', userId)
        .order('expires_at', { ascending: true, nullsFirst: false })
        .order('name');
    if (error && isSchemaMissingError(error)) {
        const retryLegacy = await supabase
            .from('pantry_items')
            .select(PANTRY_COLS_LEGACY)
            .eq('user_id', userId)
            .order('expires_at', { ascending: true, nullsFirst: false })
            .order('name');
        data = retryLegacy.data as any;
        error = retryLegacy.error;
    }
    if (error && isSchemaMissingError(error)) {
        const retryMin = await supabase.from('pantry_items').select('id, name').eq('user_id', userId).order('name');
        data = retryMin.data as any;
        error = retryMin.error;
    }
    if (error) throw error;
    return (data ?? []).map(toPantry);
}

async function addPantryItemInternal(
    userId: string,
    rawName: string,
    extra?: Omit<PantryItemPatch, 'name'>,
): Promise<PantryItem> {
    const cleanName = rawName.trim().slice(0, 60);
    // Avoid overwriting existing expiry date or quantity when re-adding an item without explicit changes.
    let existingQuery = await supabase
        .from('pantry_items')
        .select(PANTRY_COLS_EXTENDED)
        .eq('user_id', userId)
        .eq('name', cleanName)
        .maybeSingle();
    if (existingQuery.error && isSchemaMissingError(existingQuery.error)) {
        existingQuery = await supabase
            .from('pantry_items')
            .select(PANTRY_COLS_LEGACY)
            .eq('user_id', userId)
            .eq('name', cleanName)
            .maybeSingle() as any;
    }
    if (existingQuery.data) {
        const patch = extra ? buildPantryDbPayload(extra) : {};
        if (Object.keys(patch).length > 0) {
            await updatePantryItemRow(existingQuery.data.id, patch, true);
            return toPantry({ ...existingQuery.data, ...patch });
        }
        return toPantry(existingQuery.data);
    }

    const parsed = extra?.quantity !== undefined && extra?.numericQty === undefined
        ? parseQuantityText(extra.quantity)
        : { numericQty: null, unit: null };
    const catalogMatch = extra?.catalogFoodId ? null : findFoodCatalogMatch(cleanName);
    const catalogFoodId = extra?.catalogFoodId !== undefined ? extra.catalogFoodId : (catalogMatch?.id ?? null);
    const category = extra?.category !== undefined ? extra.category : inferPantryCategory(cleanName, catalogFoodId);

    const base = { user_id: userId, name: cleanName };
    const legacy = {
        ...base,
        ...(extra?.expiresAt !== undefined ? { expires_at: extra.expiresAt || null } : {}),
        ...(extra?.quantity !== undefined ? { quantity: extra.quantity?.trim() || null } : {}),
    };
    const extended = {
        ...legacy,
        ...buildPantryDbPayload({
            location: extra?.location,
            stockStatus: extra?.stockStatus ?? 'in_stock',
            numericQty: extra?.numericQty !== undefined ? extra.numericQty : parsed.numericQty,
            unit: extra?.unit !== undefined ? extra.unit : parsed.unit,
            minQty: extra?.minQty,
            catalogFoodId,
            category,
        }),
    };

    let { data, error } = await supabase
        .from('pantry_items')
        .upsert(extended, { onConflict: 'user_id,name', ignoreDuplicates: true })
        .select(PANTRY_COLS_EXTENDED)
        .maybeSingle();
    if (error && isSchemaMissingError(error)) {
        const retryLegacy = await supabase
            .from('pantry_items')
            .upsert(legacy, { onConflict: 'user_id,name', ignoreDuplicates: true })
            .select(PANTRY_COLS_LEGACY)
            .maybeSingle();
        data = retryLegacy.data as any;
        error = retryLegacy.error;
    }
    if (error && isSchemaMissingError(error)) {
        const retryMin = await supabase
            .from('pantry_items')
            .upsert(base, { onConflict: 'user_id,name', ignoreDuplicates: true })
            .select('id, name')
            .maybeSingle();
        data = retryMin.data as any;
        error = retryMin.error;
    }
    if (error) throw error;
    if (!data) {
        // Concurrent insert won the race: fetch the existing row without overwriting.
        const { data: fetched, error: fetchErr } = await supabase
            .from('pantry_items')
            .select(PANTRY_COLS_LEGACY)
            .eq('user_id', userId)
            .eq('name', cleanName)
            .single();
        if (fetchErr) throw fetchErr;
        return toPantry(fetched);
    }
    return toPantry(data);
}

export async function addPantryItem(
    name: string,
    extra?: Omit<PantryItemPatch, 'name'>,
): Promise<PantryItem> {
    const userId = await currentUserId();
    const item = await addPantryItemInternal(userId, name, extra);
    emitPantryChanged();
    return item;
}

export async function addPantryItemsBulk(
    items: (string | ({ name: string } & Omit<PantryItemPatch, 'name'>))[],
): Promise<PantryItem[]> {
    if (items.length === 0) return [];
    const userId = await currentUserId();
    const added: PantryItem[] = [];
    for (const entry of items) {
        const name = typeof entry === 'string' ? entry : entry.name;
        if (!name.trim()) continue;
        const extra = typeof entry === 'string' ? undefined : entry;
        const saved = await addPantryItemInternal(userId, name, extra);
        added.push(saved);
    }
    emitPantryChanged();
    return added;
}

async function updatePantryItemRow(id: string, payload: Record<string, any>, silent = false): Promise<void> {
    if (Object.keys(payload).length === 0) return;
    let { error } = await supabase.from('pantry_items').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', id);
    if (error && isSchemaMissingError(error)) {
        // Retry with legacy columns only so older DB schemas remain functional.
        const legacyPayload: Record<string, any> = {};
        if ('name' in payload) legacyPayload.name = payload.name;
        if ('expires_at' in payload) legacyPayload.expires_at = payload.expires_at;
        if ('quantity' in payload) legacyPayload.quantity = payload.quantity;
        if (Object.keys(legacyPayload).length === 0) {
            if (!silent) emitPantryChanged();
            return;
        }
        const retry = await supabase.from('pantry_items').update(legacyPayload).eq('id', id);
        error = retry.error;
    }
    if (error && !isSchemaMissingError(error)) throw error;
    if (!silent) emitPantryChanged();
}

export async function updatePantryItem(
    id: string,
    patch: PantryItemPatch,
): Promise<void> {
    const normalizedPatch: PantryItemPatch = { ...patch };
    if (normalizedPatch.quantity !== undefined && normalizedPatch.numericQty === undefined) {
        const parsed = parseQuantityText(normalizedPatch.quantity);
        if (parsed.numericQty != null) {
            normalizedPatch.numericQty = parsed.numericQty;
            if (normalizedPatch.unit === undefined) normalizedPatch.unit = parsed.unit;
        }
    }
    const payload = buildPantryDbPayload(normalizedPatch);
    await updatePantryItemRow(id, payload);
}

export async function removePantryItem(id: string) {
    const { error } = await supabase.from('pantry_items').delete().eq('id', id);
    if (error) throw error;
    emitPantryChanged();
}

export async function requestPlan(body: {
    language: 'es' | 'en';
    phase: string;
    pantry: string[];
    dietary?: string[];
    includeMeals: boolean;
    includeWorkouts: boolean;
    avoid?: string[];
    allergies?: string[];
    onlySlots?: { day: number; slot: MealSlot }[];
}): Promise<GeneratedPlan & { savedRecipes?: number }> {
    const res = await aiFetch('/api/planner/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    }, "food");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Plan generation failed (${res.status})`);
    return data as GeneratedPlan & { savedRecipes?: number };
}

/**
 * Fills the empty meal slots of the week from the recipes already in the library (no AI).
 * Returns the slots it could not fill so the caller can offer the AI for those.
 */
export async function planMealsFromLibrary(
    weekStart: string,
    opts: { language: 'es' | 'en'; pantry: string[]; avoid: string[]; likes: string[]; taken: Set<string> },
) {
    const library = await listLibrary();
    // The catalog is stored as 'es'; in English use its translated title/ingredients when present.
    const recipes = library.flatMap((r) => {
        if (r.language === opts.language) return [r];
        if (opts.language === 'en' && r.titleEn && r.ingredientsEn?.length) {
            return [{ ...r, title: r.titleEn, ingredients: r.ingredientsEn }];
        }
        return [];
    });
    const result = buildPlanFromRecipes(recipes, opts);
    if (result.meals.length > 0) {
        await applyGeneratedPlan(weekStart, { meals: result.meals, workouts: [] }, { video: new Map() });
    }
    return { filled: result.meals.length, missing: result.missing };
}

/** A named snapshot of a week's meals; day 0 = Monday … 6 = Sunday. */
export interface MenuTemplateMeal {
    day: number;
    slot: MealSlot;
    title: string;
    ingredients: string[];
}

export interface MenuTemplate {
    id: string;
    name: string;
    meals: MenuTemplateMeal[];
    createdAt: string;
}

const toTemplate = (r: any): MenuTemplate => ({
    id: r.id,
    name: r.name,
    meals: Array.isArray(r.meals) ? (r.meals as MenuTemplateMeal[]) : [],
    createdAt: r.created_at,
});

export async function listMenuTemplates(): Promise<MenuTemplate[]> {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('meal_plan_templates')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map(toTemplate);
}

/** Saves the meals of the week starting on `weekStart` as a reusable menu. */
export async function saveMenuTemplate(name: string, weekStart: string, meals: MealEntry[]): Promise<MenuTemplate> {
    const userId = await currentUserId();
    const days = weekDays(weekStart);
    const rows: MenuTemplateMeal[] = meals
        .filter((m) => days.includes(m.date))
        .map((m) => ({ day: days.indexOf(m.date), slot: m.slot, title: m.title, ingredients: m.ingredients }));
    const { data, error } = await supabase
        .from('meal_plan_templates')
        .insert({ user_id: userId, name: name.trim().slice(0, 80), meals: rows })
        .select()
        .single();
    if (error) throw error;
    return toTemplate(data);
}

export async function deleteMenuTemplate(id: string) {
    const { error } = await supabase.from('meal_plan_templates').delete().eq('id', id);
    if (error) throw error;
}

/**
 * Writes a saved menu into the week starting on `weekStart`.
 * With `replace` every slot the menu covers is overwritten; otherwise only empty slots are filled.
 * Returns how many meals were written.
 */
export async function applyMenuTemplate(weekStart: string, template: MenuTemplate, current: MealEntry[], replace: boolean) {
    const userId = await currentUserId();
    const days = weekDays(weekStart);
    const taken = new Set(current.map((m) => `${m.date}-${m.slot}`));
    const rows = template.meals
        .filter((m) => m.day >= 0 && m.day <= 6 && (replace || !taken.has(`${days[m.day]}-${m.slot}`)))
        .map((m) => ({ user_id: userId, plan_date: days[m.day], slot: m.slot, title: m.title, ingredients: m.ingredients, done: false }));
    if (rows.length === 0) return 0;
    const { error } = await supabase.from('meal_plan_entries').upsert(rows, { onConflict: 'user_id,plan_date,slot' });
    if (error) throw error;
    return rows.length;
}

const toFrequentMeal = (r: any): FrequentMeal => ({
    id: r.id,
    slot: r.slot,
    title: r.title,
    ingredients: Array.isArray(r.ingredients) ? (r.ingredients as string[]) : [],
    readyInMinutes: r.ready_in_minutes ?? null,
    recipeId: r.recipe_id ?? null,
    useCount: Number(r.use_count ?? 0),
    lastUsedAt: r.last_used_at ?? null,
});

export async function listFrequentMeals(): Promise<FrequentMeal[]> {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('frequent_meals')
        .select('*')
        .eq('user_id', userId)
        .order('use_count', { ascending: false })
        .order('last_used_at', { ascending: false, nullsFirst: false });
    if (error) {
        if (isSchemaMissingError(error)) return [];
        throw error;
    }
    return (data ?? []).map(toFrequentMeal);
}

export async function saveFrequentMeal(input: {
    slot: MealSlot;
    title: string;
    ingredients: string[];
    readyInMinutes?: number | null;
    recipeId?: string | null;
}): Promise<FrequentMeal | null> {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('frequent_meals')
        .insert({
            user_id: userId,
            slot: input.slot,
            title: input.title.trim().slice(0, 120),
            ingredients: input.ingredients,
            ready_in_minutes: input.readyInMinutes ?? null,
            recipe_id: input.recipeId ?? null,
            use_count: 1,
            last_used_at: new Date().toISOString(),
        })
        .select()
        .single();
    if (error) {
        if (isSchemaMissingError(error)) return null;
        throw error;
    }
    emitPantryChanged();
    return toFrequentMeal(data);
}

export async function deleteFrequentMeal(id: string): Promise<void> {
    const { error } = await supabase.from('frequent_meals').delete().eq('id', id);
    if (error && !isSchemaMissingError(error)) throw error;
    emitPantryChanged();
}

export async function logFrequentMealToPlan(meal: FrequentMeal, date: string, slot: MealSlot, servings = 1): Promise<MealEntry> {
    const saved = await saveMeal({
        date,
        slot,
        title: meal.title,
        ingredients: meal.ingredients,
        servings,
    });
    const { error } = await supabase
        .from('frequent_meals')
        .update({ use_count: meal.useCount + 1, last_used_at: new Date().toISOString() })
        .eq('id', meal.id);
    if (error && !isSchemaMissingError(error)) throw error;
    emitPantryChanged();
    return saved;
}

/** Marks a frequent meal as used when logged directly as intake, WITHOUT overwriting any planned meal slot. */
export async function markFrequentMealUsed(meal: FrequentMeal): Promise<void> {
    const { error } = await supabase
        .from('frequent_meals')
        .update({ use_count: meal.useCount + 1, last_used_at: new Date().toISOString() })
        .eq('id', meal.id);
    if (error && !isSchemaMissingError(error)) throw error;
    emitPantryChanged();
}

export async function shiftMealsInDatabase(moves: { meal: MealEntry; toDate: string }[]): Promise<void> {
    if (moves.length === 0) return;
    // Process in reverse chronological order so shifting forward does not collide on (user_id, plan_date, slot).
    const sorted = [...moves].sort((a, b) => b.toDate.localeCompare(a.toDate));
    for (const { meal, toDate } of sorted) {
        await deleteEntry('meal', meal.id);
        await saveMeal({
            date: toDate,
            slot: meal.slot,
            title: meal.title,
            ingredients: meal.ingredients,
            servings: meal.servings,
            batchGroup: meal.batchGroup,
            leftoversFrom: meal.leftoversFrom,
            leftoversNote: meal.leftoversNote,
        });
    }
}

export async function loadHouseholdSettings(): Promise<HouseholdSettings> {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('nutrition_household_settings')
        .select('default_servings, weekly_budget, currency')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) {
        if (isSchemaMissingError(error)) return { defaultServings: 1, weeklyBudget: null, currency: 'USD' };
        throw error;
    }
    if (!data) return { defaultServings: 1, weeklyBudget: null, currency: 'USD' };
    return {
        defaultServings: Number(data.default_servings ?? 1),
        weeklyBudget: data.weekly_budget != null ? Number(data.weekly_budget) : null,
        currency: String(data.currency ?? 'USD'),
    };
}

export async function saveHouseholdSettings(patch: Partial<HouseholdSettings>): Promise<HouseholdSettings> {
    const userId = await currentUserId();
    const current = await loadHouseholdSettings();
    const next: HouseholdSettings = {
        defaultServings: patch.defaultServings != null ? Math.min(20, Math.max(1, Math.round(patch.defaultServings))) : current.defaultServings,
        weeklyBudget: patch.weeklyBudget !== undefined ? patch.weeklyBudget : current.weeklyBudget,
        currency: patch.currency ?? current.currency,
    };
    const { error } = await supabase
        .from('nutrition_household_settings')
        .upsert({
            user_id: userId,
            default_servings: next.defaultServings,
            weekly_budget: next.weeklyBudget,
            currency: next.currency,
            updated_at: new Date().toISOString(),
        });
    if (error && !isSchemaMissingError(error)) throw error;
    return next;
}

export async function listGroceryPrices(): Promise<Record<string, number>> {
    const userId = await currentUserId();
    const { data, error } = await supabase
        .from('grocery_item_prices')
        .select('item_key, unit_price')
        .eq('user_id', userId);
    if (error) {
        if (isSchemaMissingError(error)) return {};
        throw error;
    }
    const out: Record<string, number> = {};
    for (const row of data ?? []) {
        out[String(row.item_key)] = Number(row.unit_price);
    }
    return out;
}

export async function saveGroceryPrice(itemKey: string, price: number | null): Promise<void> {
    const userId = await currentUserId();
    if (price == null || !Number.isFinite(price) || price < 0) {
        const { error } = await supabase
            .from('grocery_item_prices')
            .delete()
            .eq('user_id', userId)
            .eq('item_key', itemKey);
        if (error && !isSchemaMissingError(error)) throw error;
        return;
    }
    const { error } = await supabase
        .from('grocery_item_prices')
        .upsert({
            user_id: userId,
            item_key: itemKey,
            unit_price: Math.round(price * 100) / 100,
            updated_at: new Date().toISOString(),
        });
    if (error && !isSchemaMissingError(error)) throw error;
}
