import { normalizeItem, canonicalIngredientKey, type GroceryItem } from '@/lib/planner/grocery';
import { isExpiringInWindow } from '@/lib/planner/pantry';
import {
  evaluateRecipeAvailability,
  type PantryAvailabilityInput,
  type RecipeAvailabilityResult,
} from '@/lib/planner/availability';
import { addDays } from '@/lib/planner/week';
import { allergensIn, avoidedIn } from './foodPreferences';
import type { LibraryRecipe } from '@/types/recipes';

export interface PantryEntryInput extends PantryAvailabilityInput {
  name: string;
  expiresAt?: string | null;
}

export interface PantryMatchResult {
  matched: string[];
  missing: string[];
  expiringMatches: string[];
  ratio: number;
  score: number;
  availability: RecipeAvailabilityResult;
}

/**
 * Returns true if `expiresAt` (YYYY-MM-DD) is today or within the next `withinDays` days.
 * Past dates are excluded so expired items never enter "Use soon" recommendations.
 */
export function isExpiringSoon(expiresAt: string | null | undefined, today: string, withinDays = 3): boolean {
  return isExpiringInWindow(expiresAt, today, withinDays);
}

/**
 * Evaluates how well a recipe's ingredients match what is currently in the pantry.
 * Delegates to the shared `evaluateRecipeAvailability` engine used by Shopping.
 */
export function scorePantryMatch(
  ingredients: string[],
  pantry: PantryEntryInput[],
  today?: string,
  opts?: { baseServings?: number; desiredServings?: number; includeBasicKeys?: string[] },
): PantryMatchResult {
  const availability = evaluateRecipeAvailability(ingredients, pantry, {
    today,
    baseServings: opts?.baseServings,
    desiredServings: opts?.desiredServings,
    includeBasicKeys: opts?.includeBasicKeys,
  });

  const matched = [...availability.available, ...availability.toConfirm].map((i) => i.label);
  const missing = [...availability.missing, ...availability.insufficient].map((i) => i.label);
  const expiringMatches = availability.expiringMatches.map((i) => i.label);

  return {
    matched,
    missing,
    expiringMatches,
    ratio: availability.ratio,
    score: availability.score,
    availability,
  };
}

export { canonicalIngredientKey };

/**
 * True when a recipe is realistic for a low-energy day:
 * quick (<= maxMinutes), few ingredients, and safe for user's preferences/allergies.
 */
export function isLowEnergyRecipe(
  recipe: LibraryRecipe,
  opts: {
    avoid?: string[];
    allergies?: string[];
    maxMinutes?: number;
    maxIngredients?: number;
  } = {},
): boolean {
  const maxMinutes = opts.maxMinutes ?? 15;
  const maxIngredients = opts.maxIngredients ?? 8;
  if (opts.allergies?.length && allergensIn(recipe, opts.allergies).length > 0) return false;
  if (opts.avoid?.length && avoidedIn(recipe, opts.avoid).length > 0) return false;
  if (recipe.readyInMinutes != null && recipe.readyInMinutes > maxMinutes) return false;
  if (recipe.readyInMinutes == null && recipe.ingredients.length > 6) return false;
  if (recipe.ingredients.length > maxIngredients) return false;
  return true;
}

export interface SubstitutionOption {
  labelEs: string;
  labelEn: string;
  reasonEs: string;
  reasonEn: string;
  keywords: string[];
}

interface SwapRule {
  match: RegExp;
  options: SubstitutionOption[];
}

const SUBSTITUTION_RULES: SwapRule[] = [
  {
    match: /\b(arroz blanco|white rice|arroz)\b/,
    options: [
      { labelEs: 'Quinoa cocida', labelEn: 'Cooked quinoa', reasonEs: 'Más proteína y fibra', reasonEn: 'More protein and fiber', keywords: ['quinoa', 'quinua'] },
      { labelEs: 'Arroz integral', labelEn: 'Brown rice', reasonEs: 'Mayor fibra y absorción más lenta', reasonEn: 'Higher fiber and slower digestion', keywords: ['arroz integral', 'brown rice'] },
      { labelEs: 'Coliflor rallada', labelEn: 'Cauliflower rice', reasonEs: 'Opción ligera y rápida', reasonEn: 'Light and quick option', keywords: ['coliflor', 'cauliflower'] },
    ],
  },
  {
    match: /\b(pasta|fideos|spaghetti|espagueti)\b/,
    options: [
      { labelEs: 'Pasta integral', labelEn: 'Whole-wheat pasta', reasonEs: 'Más fibra', reasonEn: 'More fiber', keywords: ['trigo', 'gluten', 'pasta'] },
      { labelEs: 'Pasta de lentejas o garbanzos', labelEn: 'Lentil or chickpea pasta', reasonEs: 'Sin gluten y más proteína', reasonEn: 'Gluten-free and higher protein', keywords: ['lenteja', 'garbanzo', 'legumbre'] },
      { labelEs: 'Calabacín en espiral', labelEn: 'Zucchini noodles', reasonEs: 'Ligero y listo en minutos', reasonEn: 'Light and ready in minutes', keywords: ['calabacin', 'zucchini'] },
    ],
  },
  {
    match: /\b(pan blanco|white bread|harina blanca|harina de trigo|white flour|refined flour)\b/,
    options: [
      { labelEs: 'Pan integral o de masa madre', labelEn: 'Whole-grain or sourdough bread', reasonEs: 'Más fibra', reasonEn: 'More fiber', keywords: ['trigo', 'gluten', 'pan'] },
      { labelEs: 'Harina de avena', labelEn: 'Oat flour', reasonEs: 'Fácil de conseguir y saciante', reasonEn: 'Easy to find and filling', keywords: ['avena', 'oat'] },
      { labelEs: 'Harina de almendras', labelEn: 'Almond flour', reasonEs: 'Sin gluten y grasas saludables', reasonEn: 'Gluten-free and healthy fats', keywords: ['almendra', 'almond', 'frutos secos'] },
    ],
  },
  {
    match: /\b(leche|milk)\b/,
    options: [
      { labelEs: 'Bebida de soya sin azúcar', labelEn: 'Unsweetened soy milk', reasonEs: 'Sin lactosa y buena proteína', reasonEn: 'Lactose-free and good protein', keywords: ['soya', 'soja', 'soy'] },
      { labelEs: 'Bebida de almendras sin azúcar', labelEn: 'Unsweetened almond milk', reasonEs: 'Sin lactosa y ligera', reasonEn: 'Lactose-free and light', keywords: ['almendra', 'almond', 'frutos secos'] },
      { labelEs: 'Bebida de avena', labelEn: 'Oat milk', reasonEs: 'Sin lactosa y cremosa', reasonEn: 'Lactose-free and creamy', keywords: ['avena', 'oat'] },
    ],
  },
  {
    match: /\b(yogur|yogurt)\b/,
    options: [
      { labelEs: 'Yogur griego natural sin azúcar', labelEn: 'Plain Greek yogurt', reasonEs: 'Más proteína', reasonEn: 'Higher protein', keywords: ['lacteo', 'leche', 'yogur', 'dairy'] },
      { labelEs: 'Yogur de soya o coco sin azúcar', labelEn: 'Unsweetened soy or coconut yogurt', reasonEs: 'Sin lácteos', reasonEn: 'Dairy-free', keywords: ['soya', 'soja', 'coco', 'soy'] },
      { labelEs: 'Queso cottage o requesón', labelEn: 'Cottage cheese', reasonEs: 'Alta proteína', reasonEn: 'High protein', keywords: ['lacteo', 'queso', 'dairy'] },
    ],
  },
  {
    match: /\b(mantequilla|butter)\b/,
    options: [
      { labelEs: 'Aceite de oliva', labelEn: 'Olive oil', reasonEs: 'Grasas insaturadas', reasonEn: 'Unsaturated fats', keywords: ['aceite', 'oliva'] },
      { labelEs: 'Palta / aguacate machacado', labelEn: 'Mashed avocado', reasonEs: 'Cremoso y con fibra', reasonEn: 'Creamy with fiber', keywords: ['palta', 'aguacate', 'avocado'] },
      { labelEs: 'Ghee o mantequilla clarificada', labelEn: 'Ghee', reasonEs: 'Bajo contenido en lactosa', reasonEn: 'Low lactose', keywords: ['lacteo', 'ghee'] },
    ],
  },
  {
    match: /\b(queso|cheese)\b/,
    options: [
      { labelEs: 'Queso feta o de cabra', labelEn: 'Feta or goat cheese', reasonEs: 'Sabor intenso, necesitas menos', reasonEn: 'Strong flavor, use less', keywords: ['lacteo', 'queso', 'cabra'] },
      { labelEs: 'Tofu firme desmenuzado', labelEn: 'Crumbled firm tofu', reasonEs: 'Sin lácteos y proteico', reasonEn: 'Dairy-free and protein-rich', keywords: ['tofu', 'soya', 'soja'] },
      { labelEs: 'Levadura nutricional', labelEn: 'Nutritional yeast', reasonEs: 'Toque a queso sin lácteos', reasonEn: 'Cheesy note, dairy-free', keywords: ['levadura'] },
    ],
  },
  {
    match: /\b(huevo|huevos|egg|eggs)\b/,
    options: [
      { labelEs: 'Tofu revuelto con cúrcuma', labelEn: 'Scrambled tofu with turmeric', reasonEs: 'Sin huevo y con proteína', reasonEn: 'Egg-free and protein-rich', keywords: ['tofu', 'soya', 'soja'] },
      { labelEs: '1 cda de linaza molida + 3 cdas de agua', labelEn: '1 tbsp ground flax + 3 tbsp water', reasonEs: 'Ideal para hornear o tortitas', reasonEn: 'Great for baking or pancakes', keywords: ['linaza', 'flax'] },
      { labelEs: 'Garbanzos cocidos', labelEn: 'Cooked chickpeas', reasonEs: 'Buena proteína vegetal', reasonEn: 'Solid plant protein', keywords: ['garbanzo', 'chickpea'] },
    ],
  },
  {
    match: /\b(pollo|chicken|pavo|turkey)\b/,
    options: [
      { labelEs: 'Pescado blanco o salmón', labelEn: 'White fish or salmon', reasonEs: 'Proteína ligera u omega-3', reasonEn: 'Light protein or omega-3', keywords: ['pescado', 'salmon', 'fish'] },
      { labelEs: 'Tofu firme o tempeh', labelEn: 'Firm tofu or tempeh', reasonEs: 'Opción vegetal proteica', reasonEn: 'Plant-based protein', keywords: ['tofu', 'tempeh', 'soya', 'soja'] },
      { labelEs: 'Garbanzos o lentejas cocidas', labelEn: 'Cooked chickpeas or lentils', reasonEs: 'Proteína y fibra económicas', reasonEn: 'Budget-friendly protein and fiber', keywords: ['garbanzo', 'lenteja'] },
    ],
  },
  {
    match: /\b(atun|tuna|salmon|pescado|fish)\b/,
    options: [
      { labelEs: 'Pechuga de pollo cocida', labelEn: 'Cooked chicken breast', reasonEs: 'Proteína magra similar', reasonEn: 'Similar lean protein', keywords: ['pollo', 'chicken'] },
      { labelEs: 'Huevos cocidos', labelEn: 'Boiled eggs', reasonEs: 'Rápido y accesible', reasonEn: 'Quick and accessible', keywords: ['huevo', 'egg'] },
      { labelEs: 'Garbanzos aplastados', labelEn: 'Mashed chickpeas', reasonEs: 'Buena alternativa sin pescado', reasonEn: 'Fish-free alternative', keywords: ['garbanzo', 'chickpea'] },
    ],
  },
  {
    match: /\b(azucar|sugar|miel|honey|jarabe|syrup)\b/,
    options: [
      { labelEs: 'Canela o esencia de vainilla', labelEn: 'Cinnamon or vanilla extract', reasonEs: 'Aroma dulce sin azúcar añadido', reasonEn: 'Sweet aroma, no added sugar', keywords: ['canela', 'vainilla'] },
      { labelEs: 'Plátano maduro triturado', labelEn: 'Mashed ripe banana', reasonEs: 'Dulzor natural con fibra', reasonEn: 'Natural sweetness with fiber', keywords: ['platano', 'banana'] },
      { labelEs: 'Stevia o monk fruit', labelEn: 'Stevia or monk fruit', reasonEs: 'Sin carga glucémica', reasonEn: 'No glycemic load', keywords: ['stevia', 'monk'] },
    ],
  },
  {
    match: /\b(papa|patata|potato)\b/,
    options: [
      { labelEs: 'Camote / boniato', labelEn: 'Sweet potato', reasonEs: 'Más fibra y betacarotenos', reasonEn: 'More fiber and beta-carotene', keywords: ['camote', 'boniato', 'sweet potato'] },
      { labelEs: 'Calabaza o zapallo', labelEn: 'Pumpkin or squash', reasonEs: 'Ligera y versátil', reasonEn: 'Light and versatile', keywords: ['calabaza', 'zapallo'] },
      { labelEs: 'Coliflor', labelEn: 'Cauliflower', reasonEs: 'Bajo aporte calórico y rápido', reasonEn: 'Light and quick', keywords: ['coliflor'] },
    ],
  },
];

/**
 * Finds safe per-ingredient substitutions, filtering out anything the user avoids or is allergic to.
 */
export function findIngredientSubstitutions(
  ingredient: string,
  prefs: { avoid?: string[]; allergies?: string[] } = {},
): SubstitutionOption[] {
  const norm = normalizeItem(ingredient);
  const blocked = [...(prefs.avoid ?? []), ...(prefs.allergies ?? [])]
    .map(normalizeItem)
    .filter(Boolean);

  const matches: SubstitutionOption[] = [];
  for (const rule of SUBSTITUTION_RULES) {
    if (!rule.match.test(norm)) continue;
    for (const option of rule.options) {
      const optionText = normalizeItem(`${option.labelEs} ${option.labelEn} ${option.keywords.join(' ')}`);
      const isBlocked = blocked.some((term) => optionText.includes(term) || term.includes(normalizeItem(option.labelEs)));
      if (!isBlocked && !matches.some((m) => m.labelEs === option.labelEs)) {
        matches.push(option);
      }
    }
  }
  return matches;
}

/**
 * Scales leading numeric quantities inside an ingredient line (e.g. "2 huevos" * 2 -> "4 huevos").
 */
export function scaleIngredientText(raw: string, factor: number): string {
  if (!Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.001) return raw;
  const normalized = raw.replace(/[½¼¾⅓⅔]/g, (s) => ({ '½': '1/2', '¼': '1/4', '¾': '3/4', '⅓': '1/3', '⅔': '2/3' })[s] ?? s);
  const match = normalized.match(/^(\s*)(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?)(.*)$/);
  if (!match) return raw;
  const [, prefix, numText, rest] = match;
  const base = numText.split(/\s+/).reduce((sum, part) => {
    const [n, d = '1'] = part.replace(',', '.').split('/');
    return sum + Number(n) / Number(d);
  }, 0);
  if (!Number.isFinite(base) || base <= 0) return raw;
  const scaled = Math.round(base * factor * 100) / 100;
  const formatted = Number.isInteger(scaled) ? String(scaled) : String(scaled).replace(/\.?0+$/, '');
  return `${prefix}${formatted}${rest}`;
}

export interface BudgetSummary {
  total: number;
  pricedCount: number;
  missingPriceCount: number;
  weeklyBudget: number | null;
  remaining: number | null;
  overBudget: boolean;
}

/**
 * Summarizes the estimated shopping list cost from user-entered unit prices.
 */
export function computeWeeklyBudgetSummary(
  items: GroceryItem[],
  prices: Record<string, number>,
  weeklyBudget: number | null,
): BudgetSummary {
  let total = 0;
  let pricedCount = 0;
  let missingPriceCount = 0;

  for (const item of items) {
    const price = prices[item.key];
    if (typeof price === 'number' && Number.isFinite(price) && price >= 0) {
      total += price;
      pricedCount += 1;
    } else {
      missingPriceCount += 1;
    }
  }

  const roundedTotal = Math.round(total * 100) / 100;
  const remaining = weeklyBudget != null && Number.isFinite(weeklyBudget)
    ? Math.round((weeklyBudget - roundedTotal) * 100) / 100
    : null;
  return {
    total: roundedTotal,
    pricedCount,
    missingPriceCount,
    weeklyBudget,
    remaining,
    overBudget: remaining != null && remaining < 0,
  };
}

export interface ShiftableMeal {
  id: string;
  date: string;
  slot: string;
  done: boolean;
}

/**
 * Computes updates to shift pending meals from `fromDate` onward by `deltaDays` within the week.
 * Skips completed meals. A meal is dropped (stays where it is) when it would fall outside
 * `[weekStart, weekEnd]` or land on a meal that is not moving, so none is ever overwritten.
 */
export function planShiftRemainingDays<T extends ShiftableMeal>(
  meals: T[],
  fromDate: string,
  deltaDays: number,
  weekStart: string,
  weekEnd: string,
): { moves: { meal: T; toDate: string }[]; dropped: T[] } {
  const moves: { meal: T; toDate: string }[] = [];
  const dropped: T[] = [];
  if (deltaDays === 0) return { moves, dropped };

  const spot = (date: string, slot: string) => `${date}|${slot}`;
  const taken = new Set(meals.map((m) => spot(m.date, m.slot)));
  // From the far end of the shift, so each meal lands on a day the previous one has just left.
  const pending = meals
    .filter((m) => !m.done && m.date >= fromDate)
    .sort((a, b) => (deltaDays > 0 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  for (const meal of pending) {
    const toDate = addDays(meal.date, deltaDays);
    if (toDate < weekStart || toDate > weekEnd || taken.has(spot(toDate, meal.slot))) {
      dropped.push(meal);
      continue;
    }
    taken.delete(spot(meal.date, meal.slot));
    taken.add(spot(toDate, meal.slot));
    moves.push({ meal, toDate });
  }
  return { moves, dropped };
}

export interface BatchGroupSummary<T> {
  name: string;
  meals: T[];
  totalServings: number;
  dates: string[];
}

/**
 * Groups planned meals that share a `batchGroup` label so the user sees what to cook once.
 */
export function groupBatchCooking<T extends { date: string; servings?: number; batchGroup?: string | null }>(
  meals: T[],
): BatchGroupSummary<T>[] {
  const map = new Map<string, T[]>();
  for (const meal of meals) {
    const label = meal.batchGroup?.trim();
    if (!label) continue;
    const key = normalizeItem(label);
    const list = map.get(key) ?? [];
    list.push(meal);
    map.set(key, list);
  }
  return Array.from(map.values())
    .map((list) => ({
      name: list[0].batchGroup!.trim(),
      meals: list,
      totalServings: list.reduce((sum, m) => sum + (m.servings ?? 1), 0),
      dates: Array.from(new Set(list.map((m) => m.date))).sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
