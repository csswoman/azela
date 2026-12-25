import { titleKey } from '@/lib/recipes/normalize';
import { foodImageFor } from '@/lib/planner/foodImage';
import type { MealSlot } from '@/lib/planner/week';
import { mealSlotName, type ProteinMealPlan } from './targets';
import { effectiveStatus, effectiveTime, inferSlotFromTime, mealSlotDisplayName, mealSlotFromLabel, type MealIntakeRecord } from './mealIntake';

export interface PlacedCircle {
  /** Center and diameter, as a percentage of the plate. */
  left: number;
  top: number;
  size: number;
}

/** Radius of the usable part of the plate, in percent. */
const PLATE_RADIUS = 36.5;
const MAX_SCALE = 2.1;

/** Lays foods out on a round plate without overlaps; the area of each circle follows its grams. */
export function packPlate(grams: number[]): PlacedCircle[] {
  const c = grams.map((g, i) => {
    const r = Math.sqrt(Math.max(20, Math.min(400, g)));
    return { r, x: Math.cos(i * 2.4) * (8 + i), y: Math.sin(i * 2.4) * (8 + i) };
  });
  if (c.length === 0) return [];
  // Pull everything to the center, then let the last steps only push foods apart.
  for (let step = 0; step < 320; step++) {
    if (step < 260) for (const q of c) { q.x *= 0.97; q.y *= 0.97; }
    for (let i = 0; i < c.length; i++) {
      for (let j = i + 1; j < c.length; j++) {
        const dx = c[j].x - c[i].x || 0.01;
        const dy = c[j].y - c[i].y || 0.01;
        const d = Math.hypot(dx, dy);
        const overlap = c[i].r + c[j].r - d;
        if (overlap <= 0) continue;
        const ux = (dx / d) * (overlap / 2);
        const uy = (dy / d) * (overlap / 2);
        c[i].x -= ux; c[i].y -= uy; c[j].x += ux; c[j].y += uy;
      }
    }
  }
  const mx = (Math.min(...c.map((q) => q.x - q.r)) + Math.max(...c.map((q) => q.x + q.r))) / 2;
  const my = (Math.min(...c.map((q) => q.y - q.r)) + Math.max(...c.map((q) => q.y + q.r))) / 2;
  const extent = Math.max(...c.map((q) => Math.hypot(q.x - mx, q.y - my) + q.r));
  const k = Math.min(PLATE_RADIUS / extent, MAX_SCALE);
  return c.map((q) => ({ left: 50 + (q.x - mx) * k, top: 50 + (q.y - my) * k, size: q.r * 2 * k }));
}

/** Title of the day's table: what is covered and what is missing. */
export function dayHeadline({ logged, mealsPerDay, protein, goal, hideNumbers, isEs }: {
  logged: number; mealsPerDay: number; protein: number; goal: number; hideNumbers: boolean; isEs: boolean;
}): string {
  if (logged === 0) return isEs ? '¿Qué vas a comer hoy?' : 'What will you eat today?';
  if (hideNumbers) {
    return isEs ? `Ya anotaste ${logged} de tus ${mealsPerDay} comidas` : `You have logged ${logged} of your ${mealsPerDay} meals`;
  }
  const have = Math.round(protein);
  const missing = Math.max(0, Math.round(goal) - have);
  if (missing === 0) return isEs ? `Ya cubriste tus ${goal} g de proteína` : `You reached your ${goal} g of protein`;
  return isEs ? `Llevas ${have} g de proteína y te faltan ${missing}` : `${have} g of protein so far, ${missing} to go`;
}

/** Time to save for a meal: now when now belongs to that meal, otherwise the time the plan gives it. */
export function timeForSlot(slot: MealSlot, plan: ProteinMealPlan, now: string): string {
  if (inferSlotFromTime(now, plan) === slot) return now;
  const planned = plan.slots.find((s) => mealSlotFromLabel(s.label, plan.mealsPerDay, s.index) === slot);
  return planned?.time ?? now;
}

export const recordSlot = (row: MealIntakeRecord, plan: ProteinMealPlan): MealSlot =>
  row.slot ?? inferSlotFromTime(effectiveTime(row), plan);

export interface DaySlot<T> {
  slot: MealSlot;
  label: string;
  time: string;
  logged: T[];
}

/**
 * The meals of the day with what was logged in each. A meal outside the plan (a snack when the day
 * is split in three) gets its own place once something is logged in it, so nothing logged is hidden.
 */
export function buildDaySlots<T extends MealIntakeRecord>(todayItems: T[], plan: ProteinMealPlan, isEs: boolean, extraSlots: MealSlot[] = []): DaySlot<T>[] {
  const counted = todayItems.filter((a) => effectiveStatus(a) !== 'preliminary');
  const inSlot = (slot: MealSlot) => counted.filter((a) => recordSlot(a, plan) === slot);
  const rows: DaySlot<T>[] = plan.slots.map((s) => {
    const slot = mealSlotFromLabel(s.label, plan.mealsPerDay, s.index);
    return { slot, label: mealSlotName(s.label, isEs ? 'es' : 'en'), time: s.time, logged: inSlot(slot) };
  });
  for (const slot of ['breakfast', 'lunch', 'snack', 'dinner'] as MealSlot[]) {
    if (rows.some((r) => r.slot === slot)) continue;
    const logged = inSlot(slot);
    if (logged.length === 0 && !extraSlots.includes(slot)) continue;
    const time = logged[0] ? effectiveTime(logged[0]) : '17:00';
    const at = rows.findIndex((r) => r.slot === 'dinner');
    rows.splice(at < 0 ? rows.length : at, 0, { slot, label: mealSlotDisplayName(slot, isEs), time, logged });
  }
  return rows;
}

/** Picture for a meal that has no photo of its own: its recipe's, or its first food's. */
export function mealPicture(
  meal: { title: string; ingredients?: string[]; recipeId?: string | null },
  recipes: { id: string; title: string; imageUrl: string | null }[],
): string | null {
  const key = titleKey(meal.title);
  const recipe = recipes.find((r) => r.id === meal.recipeId) ?? recipes.find((r) => titleKey(r.title) === key);
  if (recipe?.imageUrl) return recipe.imageUrl;
  const firstFood = meal.title.replace(/^[^:,]{3,12}:\s*/, '').split(',')[0];
  return foodImageFor(firstFood) ?? (meal.ingredients?.[0] ? foodImageFor(meal.ingredients[0]) : null);
}
