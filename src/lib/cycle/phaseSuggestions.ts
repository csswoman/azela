/**
 * Phase-based suggestions: which foods/recipes and habits fit the current cycle phase.
 *
 * The phase is a gentle starting point, not a rule. Evidence for phase-specific eating is limited;
 * what holds up best is replacing iron lost during the period, keeping blood sugar stable and
 * getting enough magnesium/complex carbs in the luteal phase, and fiber/antioxidants overall.
 * With PMOS the weekly pattern matters more than the phase, so these suggestions only re-rank.
 */

import { tagLabel } from '@/lib/nutrition/recipeTags';
import type { PMOSSymptomEntry } from '@/types';
import { scoresFromEntry, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import type { TodayCheckin } from '@/lib/today/dailyPlan';

export type PhaseKey = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';
type Lang = 'es' | 'en';
type Text = Record<Lang, string>;

const PHASE_KEYS: Record<string, PhaseKey> = {
  menstrual: 'menstrual',
  follicular: 'follicular',
  folicular: 'follicular',
  ovulation: 'ovulation',
  ovulatory: 'ovulation',
  ovulatoria: 'ovulation',
  ovulacion: 'ovulation',
  luteal: 'luteal',
  lutea: 'luteal',
};

/** Accepts the CyclePhase enum value ("Follicular") or any es/en phase name. */
export function toPhaseKey(phase: string | null | undefined): PhaseKey {
  return PHASE_KEYS[normalize(phase ?? '').replace(/^fase\s+/, '')] ?? 'follicular';
}

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ�]/g, '').toLowerCase().trim();
}

// ---------------------------------------------------------------------------
// Food
// ---------------------------------------------------------------------------

interface FoodFocus {
  /** Nutrients to highlight in the UI. */
  nutrients: Text[];
  why: Text;
  /** Recipe tags (normalized) that fit the phase. */
  tags: string[];
  /** Ingredient stems, Spanish and English, matched as substrings of the normalized recipe text. */
  foods: { stem: string; label: Text }[];
}

const f = (stem: string, es: string, en: string) => ({ stem, label: { es, en } });

export const FOOD_FOCUS: Record<PhaseKey, FoodFocus> = {
  menstrual: {
    nutrients: [
      { es: 'Hierro', en: 'Iron' },
      { es: 'Vitamina C', en: 'Vitamin C' },
      { es: 'Omega 3', en: 'Omega 3' },
      { es: 'Comidas calientes', en: 'Warm meals' },
    ],
    why: {
      es: 'Hierro, vitamina C y omega 3 para reponer energía y aliviar molestias.',
      en: 'Iron, vitamin C and omega 3 to replenish energy and ease cramps.',
    },
    tags: ['hierro', 'iron', 'antiinflamatorio', 'antiinflamatoria', 'anti-inflammatory', 'omega 3', 'vitamina c', 'fase menstrual'],
    foods: [
      f('lenteja', 'lentejas', 'lentils'), f('lentil', 'lentejas', 'lentils'),
      f('garbanzo', 'garbanzos', 'chickpeas'), f('chickpea', 'garbanzos', 'chickpeas'),
      f('frijol', 'frijoles', 'beans'), f('bean', 'frijoles', 'beans'),
      f('espinaca', 'espinaca', 'spinach'), f('spinach', 'espinaca', 'spinach'),
      f('acelga', 'acelga', 'chard'), f('kale', 'kale', 'kale'),
      f('res', 'carne de res', 'beef'), f('ternera', 'ternera', 'beef'), f('beef', 'carne de res', 'beef'),
      f('salmon', 'salmón', 'salmon'), f('sardina', 'sardinas', 'sardines'), f('atun', 'atún', 'tuna'),
      f('jengibre', 'jengibre', 'ginger'), f('ginger', 'jengibre', 'ginger'),
      f('curcuma', 'cúrcuma', 'turmeric'), f('turmeric', 'cúrcuma', 'turmeric'),
      f('caldo', 'caldo', 'broth'), f('sopa', 'sopa', 'soup'), f('soup', 'sopa', 'soup'),
      f('naranja', 'naranja', 'orange'), f('kiwi', 'kiwi', 'kiwi'), f('pimiento', 'pimiento', 'bell pepper'),
      f('semillas de calabaza', 'semillas de calabaza', 'pumpkin seeds'), f('pumpkin seed', 'semillas de calabaza', 'pumpkin seeds'),
    ],
  },
  follicular: {
    nutrients: [
      { es: 'Proteína magra', en: 'Lean protein' },
      { es: 'Fermentados', en: 'Fermented foods' },
      { es: 'Fibra', en: 'Fiber' },
      { es: 'Granos integrales', en: 'Whole grains' },
    ],
    why: {
      es: 'Proteína y fibra para acompañar tu energía en subida.',
      en: 'Protein and fiber to back up your rising energy.',
    },
    tags: ['fibra', 'fiber', 'digestion', 'digestiva', 'energia natural', 'ganar-musculo', 'proteina', 'fase folicular'],
    foods: [
      f('yogur', 'yogur', 'yogurt'), f('yogurt', 'yogur', 'yogurt'), f('kefir', 'kéfir', 'kefir'),
      f('kimchi', 'kimchi', 'kimchi'), f('chucrut', 'chucrut', 'sauerkraut'), f('sauerkraut', 'chucrut', 'sauerkraut'),
      f('pollo', 'pollo', 'chicken'), f('chicken', 'pollo', 'chicken'), f('pavo', 'pavo', 'turkey'), f('turkey', 'pavo', 'turkey'),
      f('huevo', 'huevo', 'eggs'), f('egg', 'huevo', 'eggs'),
      f('avena', 'avena', 'oats'), f('oat', 'avena', 'oats'), f('quinoa', 'quinoa', 'quinoa'),
      f('brocoli', 'brócoli', 'broccoli'), f('broccoli', 'brócoli', 'broccoli'),
      f('linaza', 'linaza', 'flaxseed'), f('flaxseed', 'linaza', 'flaxseed'),
      f('limon', 'limón', 'lemon'), f('lemon', 'limón', 'lemon'), f('zanahoria', 'zanahoria', 'carrot'),
    ],
  },
  ovulation: {
    nutrients: [
      { es: 'Antioxidantes', en: 'Antioxidants' },
      { es: 'Fibra', en: 'Fiber' },
      { es: 'Verduras crudas', en: 'Raw vegetables' },
      { es: 'Hidratación', en: 'Hydration' },
    ],
    why: {
      es: 'Fibra, antioxidantes e hidratación para sostener tu pico de energía.',
      en: 'Fiber, antioxidants and hydration to support peak energy.',
    },
    tags: ['antioxidante', 'antioxidantes', 'antioxidant', 'fibra', 'fiber', 'hidratacion', 'vitamina c', 'fase ovulatoria'],
    foods: [
      f('fresa', 'fresas', 'strawberries'), f('strawberr', 'fresas', 'strawberries'),
      f('arandano', 'arándanos', 'blueberries'), f('blueberr', 'arándanos', 'blueberries'),
      f('frambuesa', 'frambuesas', 'raspberries'), f('raspberr', 'frambuesas', 'raspberries'), f('mora', 'moras', 'blackberries'),
      f('espinaca', 'espinaca', 'spinach'), f('spinach', 'espinaca', 'spinach'),
      f('quinoa', 'quinoa', 'quinoa'), f('tomate', 'tomate', 'tomato'), f('tomato', 'tomate', 'tomato'),
      f('pepino', 'pepino', 'cucumber'), f('cucumber', 'pepino', 'cucumber'),
      f('sandia', 'sandía', 'watermelon'), f('watermelon', 'sandía', 'watermelon'),
      f('kiwi', 'kiwi', 'kiwi'), f('pimiento', 'pimiento', 'bell pepper'),
      f('brocoli', 'brócoli', 'broccoli'), f('ensalada', 'ensalada', 'salad'), f('salad', 'ensalada', 'salad'),
    ],
  },
  luteal: {
    nutrients: [
      { es: 'Magnesio', en: 'Magnesium' },
      { es: 'Carbohidratos complejos', en: 'Complex carbs' },
      { es: 'Vitamina B6', en: 'Vitamin B6' },
      { es: 'Índice glucémico bajo', en: 'Low glycemic index' },
    ],
    why: {
      es: 'Magnesio y carbohidratos complejos para los antojos.',
      en: 'Magnesium and complex carbs to steady cravings.',
    },
    tags: ['magnesio', 'magnesium', 'bajo ig', 'low gi', 'fibra', 'fiber', 'salud cardiovascular', 'fase lutea', 'seed cycling'],
    foods: [
      f('camote', 'camote', 'sweet potato'), f('batata', 'batata', 'sweet potato'), f('sweet potato', 'camote', 'sweet potato'),
      f('avena', 'avena', 'oats'), f('oat', 'avena', 'oats'),
      f('arroz integral', 'arroz integral', 'brown rice'), f('brown rice', 'arroz integral', 'brown rice'),
      f('cacao', 'cacao', 'cacao'), f('chocolate', 'chocolate oscuro', 'dark chocolate'),
      f('nuez', 'nueces', 'walnuts'), f('nueces', 'nueces', 'walnuts'), f('walnut', 'nueces', 'walnuts'), f('almendra', 'almendras', 'almonds'), f('almond', 'almendras', 'almonds'),
      f('girasol', 'semillas de girasol', 'sunflower seeds'), f('sunflower', 'semillas de girasol', 'sunflower seeds'),
      f('ajonjoli', 'ajonjolí', 'sesame'), f('sesamo', 'sésamo', 'sesame'), f('sesame', 'sésamo', 'sesame'),
      f('platano', 'plátano', 'banana'), f('banana', 'plátano', 'banana'),
      f('garbanzo', 'garbanzos', 'chickpeas'), f('aguacate', 'aguacate', 'avocado'), f('avocado', 'aguacate', 'avocado'),
      f('pavo', 'pavo', 'turkey'), f('calabaza', 'calabaza', 'squash'),
    ],
  },
};

interface RecipeLike {
  title: string;
  description?: string;
  ingredients: string[];
  tags: string[];
  myTags?: string[];
  isFavorite?: boolean;
}

export interface RecipeMatch<R> {
  recipe: R;
  score: number;
  /** Short, de-duplicated reasons in the requested language (matched tags/foods). */
  reasons: string[];
}

/**
 * Whole-word match allowing plural endings, so "res" does not hit "fresas", "oat" does not hit
 * "goat" and "mora" does not hit "morada", while "lenteja" still matches "lentejas".
 */
function hasStem(text: string, stem: string): boolean {
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}(s|es|y|ies)?([^a-z]|$)`).test(text);
}

interface ScoreCriteria {
  tags: readonly string[];
  foods: readonly { stem: string; label: Text }[];
  phaseTag?: string;
  otherPhaseTags?: readonly string[];
}

function scoreRecipeByCriteria<R extends RecipeLike>(recipe: R, criteria: ScoreCriteria, lang: Lang): RecipeMatch<R> {
  const tags = [...recipe.tags, ...(recipe.myTags ?? [])].map(normalize);
  const ingredientText = normalize([recipe.title, ...recipe.ingredients].join(' | '));
  let score = 0;
  const reasons: string[] = [];

  if (criteria.phaseTag) {
    if (tags.includes(criteria.phaseTag)) score += 4;
    if (criteria.otherPhaseTags?.some((t) => tags.includes(t)) && !tags.includes(criteria.phaseTag)) score -= 2;
  }

  for (const tag of criteria.tags) {
    if (tag.startsWith('fase ')) continue;
    if (tags.includes(tag)) {
      score += 2;
      const original = [...recipe.tags, ...(recipe.myTags ?? [])].find((t) => normalize(t) === tag);
      if (original) reasons.push(tagLabel(original, lang));
    }
  }

  const seen = new Set<string>();
  for (const food of criteria.foods) {
    const label = food.label[lang];
    if (seen.has(label)) continue;
    if (hasStem(ingredientText, food.stem)) {
      seen.add(label);
      score += 1.5;
      reasons.push(label);
    }
  }

  // Desserts and juices can fit, but full meals should come first.
  if (tags.includes('postre') || tags.includes('dessert')) score -= 1;
  if (recipe.isFavorite && score > 0) score += 0.5;

  return { recipe, score, reasons: Array.from(new Set(reasons)).slice(0, 3) };
}

function rankByCriteria<R extends RecipeLike>(recipes: R[], criteria: ScoreCriteria, lang: Lang, limit: number): RecipeMatch<R>[] {
  return recipes
    .map((r) => scoreRecipeByCriteria(r, criteria, lang))
    .filter((m) => m.score >= 2)
    .sort((a, b) => b.score - a.score || a.recipe.title.localeCompare(b.recipe.title))
    .slice(0, limit);
}

export function scoreRecipeForPhase<R extends RecipeLike>(recipe: R, phase: PhaseKey, lang: Lang): RecipeMatch<R> {
  const focus = FOOD_FOCUS[phase];
  const phaseTag = `fase ${phase === 'ovulation' ? 'ovulatoria' : phase === 'luteal' ? 'lutea' : phase === 'follicular' ? 'folicular' : 'menstrual'}`;
  const otherPhaseTags = ['fase menstrual', 'fase folicular', 'fase ovulatoria', 'fase lutea'].filter((t) => t !== phaseTag);
  return scoreRecipeByCriteria(recipe, { tags: focus.tags, foods: focus.foods, phaseTag, otherPhaseTags }, lang);
}

/** Best recipes for the phase, highest score first; recipes with no match are left out. */
export function rankRecipesForPhase<R extends RecipeLike>(recipes: R[], phase: PhaseKey, lang: Lang, limit = 6): RecipeMatch<R>[] {
  const focus = FOOD_FOCUS[phase];
  const phaseTag = `fase ${phase === 'ovulation' ? 'ovulatoria' : phase === 'luteal' ? 'lutea' : phase === 'follicular' ? 'folicular' : 'menstrual'}`;
  const otherPhaseTags = ['fase menstrual', 'fase folicular', 'fase ovulatoria', 'fase lutea'].filter((t) => t !== phaseTag);
  return rankByCriteria(recipes, { tags: focus.tags, foods: focus.foods, phaseTag, otherPhaseTags }, lang, limit);
}

// ---------------------------------------------------------------------------
// Symptom-based food suggestions (used when cycle phase is unknown/unreliable)
// ---------------------------------------------------------------------------

export type SymptomBucketId = 'cravings' | 'fatigue' | 'digestion' | 'pain' | 'skin' | 'mood' | 'baseline';

export interface SymptomFoodFocus {
  id: SymptomBucketId;
  hasSymptoms: boolean;
  badge: string;
  heading: string;
  cardTitle: string;
  why: string;
  nutrients: Text[];
  tags: string[];
  foods: { stem: string; label: Text }[];
}

interface SymptomBucketSpec {
  id: Exclude<SymptomBucketId, 'baseline'>;
  keys: readonly SymptomKey[];
  badgeLabel: Text;
  cardTitle: Text;
  whyNormal: Text;
  whyIntense: Text;
  nutrients: Text[];
  tags: string[];
  foods: { stem: string; label: Text }[];
}

const SYMPTOM_BUCKETS: readonly SymptomBucketSpec[] = [
  {
    id: 'cravings',
    keys: ['cravings'],
    badgeLabel: { es: 'Antojos', en: 'Cravings' },
    cardTitle: { es: 'Estabilidad para tus antojos', en: 'Steadier energy for cravings' },
    whyNormal: {
      es: 'Esta semana registraste antojos; aquí hay recetas con fibra, proteína y bajo índice glucémico que ayudan.',
      en: 'This week you logged cravings; here are recipes with fiber, protein and low GI that help.',
    },
    whyIntense: {
      es: 'Esta semana registraste antojos intensos; aquí hay recetas con magnesio, fibra y proteína que ayudan.',
      en: 'This week you logged strong cravings; here are recipes with magnesium, fiber and protein that help.',
    },
    nutrients: [
      { es: 'Magnesio', en: 'Magnesium' },
      { es: 'Fibra', en: 'Fiber' },
      { es: 'Índice glucémico bajo', en: 'Low GI' },
      { es: 'Proteína', en: 'Protein' },
    ],
    tags: ['bajo ig', 'low gi', 'fibra', 'fiber', 'alta-proteina', 'alta proteina', 'alto en proteina', 'pmos', 'sin-azucar', 'magnesio', 'magnesium'],
    foods: [
      ...FOOD_FOCUS.luteal.foods,
      f('yogur', 'yogur', 'yogurt'),
      f('huevo', 'huevo', 'eggs'),
      f('quinoa', 'quinoa', 'quinoa'),
    ],
  },
  {
    id: 'fatigue',
    keys: ['fatigue', 'brain_fog', 'sleep_difficulty'],
    badgeLabel: { es: 'Cansancio', en: 'Fatigue' },
    cardTitle: { es: 'Proteína, hierro y energía estable', en: 'Protein, iron and steady energy' },
    whyNormal: {
      es: 'Esta semana registraste cansancio o falta de descanso; prioriza proteína, hierro y comidas que sostienen tu energía.',
      en: 'This week you logged fatigue or poor sleep; prioritize protein, iron and meals that support steady energy.',
    },
    whyIntense: {
      es: 'Esta semana registraste cansancio intenso; aquí tienes recetas ricas en hierro, proteína y carbohidratos con fibra.',
      en: 'This week you logged heavy fatigue; here are recipes rich in iron, protein and fiber-rich carbs.',
    },
    nutrients: [
      { es: 'Hierro', en: 'Iron' },
      { es: 'Proteína', en: 'Protein' },
      { es: 'Vitamina C', en: 'Vitamin C' },
      { es: 'Energía estable', en: 'Steady energy' },
    ],
    tags: ['hierro', 'iron', 'vitamina c', 'energia natural', 'alta-proteina', 'alta proteina', 'alto en proteina', 'bajo ig', 'pmos'],
    foods: [
      ...FOOD_FOCUS.menstrual.foods,
      f('huevo', 'huevo', 'eggs'),
      f('avena', 'avena', 'oats'),
      f('quinoa', 'quinoa', 'quinoa'),
    ],
  },
  {
    id: 'digestion',
    keys: ['bloating', 'constipation', 'diarrhea'],
    badgeLabel: { es: 'Digestión', en: 'Digestion' },
    cardTitle: { es: 'Comidas ligeras y digestivas', en: 'Gentle, gut-friendly meals' },
    whyNormal: {
      es: 'Esta semana registraste hinchazón o molestias digestivas; aquí tienes recetas suaves con fibra e hidratación.',
      en: 'This week you logged bloating or digestive discomfort; here are gentle recipes with fiber and hydration.',
    },
    whyIntense: {
      es: 'Esta semana registraste hinchazón intensa; prioriza platos ligeros, jengibre, fermentados y buena hidratación.',
      en: 'This week you logged strong bloating; prioritize light meals, ginger, fermented foods and hydration.',
    },
    nutrients: [
      { es: 'Digestión suave', en: 'Gentle digestion' },
      { es: 'Fibra', en: 'Fiber' },
      { es: 'Hidratación', en: 'Hydration' },
      { es: 'Antiinflamatorio', en: 'Anti-inflammatory' },
    ],
    tags: ['digestion', 'digestiva', 'fibra', 'fiber', 'hidratacion', 'antiinflamatorio', 'antiinflamatoria', 'diuretico natural'],
    foods: [
      f('jengibre', 'jengibre', 'ginger'), f('ginger', 'jengibre', 'ginger'),
      f('pepino', 'pepino', 'cucumber'), f('cucumber', 'pepino', 'cucumber'),
      f('yogur', 'yogur', 'yogurt'), f('yogurt', 'yogur', 'yogurt'), f('kefir', 'kéfir', 'kefir'),
      f('avena', 'avena', 'oats'), f('oat', 'avena', 'oats'),
      f('caldo', 'caldo', 'broth'), f('sopa', 'sopa', 'soup'), f('soup', 'sopa', 'soup'),
      f('calabacin', 'calabacín', 'zucchini'), f('espinaca', 'espinaca', 'spinach'),
    ],
  },
  {
    id: 'pain',
    keys: ['cramps', 'pelvic_pain', 'headache', 'breast_tenderness', 'hot_flushes'],
    badgeLabel: { es: 'Alivio físico', en: 'Physical relief' },
    cardTitle: { es: 'Opciones antiinflamatorias y cálidas', en: 'Anti-inflammatory, comforting meals' },
    whyNormal: {
      es: 'Esta semana registraste cólicos o molestias físicas; aquí hay recetas antiinflamatorias y reconfortantes.',
      en: 'This week you logged cramps or physical discomfort; here are anti-inflammatory, comforting recipes.',
    },
    whyIntense: {
      es: 'Esta semana registraste molestias físicas intensas; prioriza omega 3, magnesio y platos calientes.',
      en: 'This week you logged strong physical discomfort; prioritize omega 3, magnesium and warm meals.',
    },
    nutrients: [
      { es: 'Omega 3', en: 'Omega 3' },
      { es: 'Magnesio', en: 'Magnesium' },
      { es: 'Antiinflamatorio', en: 'Anti-inflammatory' },
      { es: 'Comidas calientes', en: 'Warm meals' },
    ],
    tags: ['antiinflamatorio', 'antiinflamatoria', 'anti-inflammatory', 'omega 3', 'hierro', 'salud cardiovascular'],
    foods: FOOD_FOCUS.menstrual.foods,
  },
  {
    id: 'skin',
    keys: ['acne', 'oily_skin', 'skin_irritation', 'acanthosis', 'hirsutism', 'hair_loss', 'dry_skin', 'post_acne_marks', 'itching'],
    badgeLabel: { es: 'Piel y equilibrio', en: 'Skin & balance' },
    cardTitle: { es: 'Bajo índice glucémico y omega 3', en: 'Low GI and omega-3 balance' },
    whyNormal: {
      es: 'Esta semana registraste cambios en tu piel; recetas de bajo índice glucémico y ricas en omega 3 pueden acompañar.',
      en: 'This week you logged skin changes; low-GI and omega-3-rich recipes can help support your balance.',
    },
    whyIntense: {
      es: 'Esta semana registraste brotes o cambios intensos en la piel; prioriza bajo índice glucémico, antioxidantes y omega 3.',
      en: 'This week you logged strong skin flares; prioritize low GI, antioxidants and omega 3.',
    },
    nutrients: [
      { es: 'Índice glucémico bajo', en: 'Low GI' },
      { es: 'Omega 3', en: 'Omega 3' },
      { es: 'Antioxidantes', en: 'Antioxidants' },
      { es: 'Fibra', en: 'Fiber' },
    ],
    tags: ['bajo ig', 'low gi', 'antiinflamatorio', 'antiinflamatoria', 'antioxidante', 'antioxidantes', 'omega 3', 'pmos', 'sin-azucar'],
    foods: [
      f('salmon', 'salmón', 'salmon'), f('sardina', 'sardinas', 'sardines'), f('aguacate', 'aguacate', 'avocado'),
      f('nuez', 'nueces', 'walnuts'), f('semillas de calabaza', 'semillas de calabaza', 'pumpkin seeds'),
      f('arandano', 'arándanos', 'blueberries'), f('fresa', 'fresas', 'strawberries'),
      f('brocoli', 'brócoli', 'broccoli'), f('espinaca', 'espinaca', 'spinach'), f('lenteja', 'lentejas', 'lentils'),
    ],
  },
  {
    id: 'mood',
    keys: ['mood_swings', 'anxiety', 'low_mood'],
    badgeLabel: { es: 'Ánimo', en: 'Mood' },
    cardTitle: { es: 'Comidas que acompañan tu ánimo', en: 'Meals to steady mood and energy' },
    whyNormal: {
      es: 'Esta semana registraste cambios de ánimo o ansiedad; comidas con omega 3, magnesio y fibra ayudan a dar estabilidad.',
      en: 'This week you logged mood changes or anxiety; meals with omega 3, magnesium and fiber support steadiness.',
    },
    whyIntense: {
      es: 'Esta semana registraste días difíciles de ánimo o ansiedad; aquí tienes recetas con magnesio, omega 3 y carbohidratos complejos.',
      en: 'This week you logged intense mood changes or anxiety; here are recipes with magnesium, omega 3 and complex carbs.',
    },
    nutrients: [
      { es: 'Omega 3', en: 'Omega 3' },
      { es: 'Magnesio', en: 'Magnesium' },
      { es: 'Carbohidratos complejos', en: 'Complex carbs' },
      { es: 'Fibra', en: 'Fiber' },
    ],
    tags: ['omega 3', 'bajo ig', 'low gi', 'salud cardiovascular', 'fibra', 'fiber', 'pmos', 'antiinflamatorio'],
    foods: [
      ...FOOD_FOCUS.luteal.foods,
      f('salmon', 'salmón', 'salmon'),
      f('huevo', 'huevo', 'eggs'),
    ],
  },
];

function localIsoOffset(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

function todayLocalIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Picks a nutrition focus from the last 7 days of PMOS symptom logs (and today's quick check-in)
 * when a cycle phase cannot be estimated reliably. Falls back to steady-glucose / PMOS basics.
 */
export function buildSymptomFoodFocus(input: {
  entries?: readonly Partial<PMOSSymptomEntry>[];
  today?: string;
  checkin?: TodayCheckin | null;
  lang: Lang;
  showPmos?: boolean;
}): SymptomFoodFocus {
  const lang = input.lang;
  const today = input.today ?? todayLocalIso();
  const cutoff = localIsoOffset(today, -6);
  const recent = (input.entries ?? []).filter((e) => !e.date || (e.date >= cutoff && e.date <= today));

  const keyStats = new Map<SymptomKey, { sum: number; max: number }>();
  for (const entry of recent) {
    const scores = scoresFromEntry(entry);
    for (const [k, v] of Object.entries(scores)) {
      if (typeof v !== 'number' || v <= 0) continue;
      const key = k as SymptomKey;
      const prev = keyStats.get(key) ?? { sum: 0, max: 0 };
      keyStats.set(key, { sum: prev.sum + v, max: Math.max(prev.max, v) });
    }
  }

  // Incorporate today's quick check-in signals if not already stronger in daily symptom scores.
  if (input.checkin) {
    if (input.checkin.cravings.length > 0) {
      const intensity = Math.max(1, Math.min(3, input.checkin.cravingIntensity ?? 2));
      const prev = keyStats.get('cravings');
      if (!prev) keyStats.set('cravings', { sum: intensity, max: intensity });
      else keyStats.set('cravings', { sum: prev.sum, max: Math.max(prev.max, intensity) });
    }
    if (input.checkin.energy != null && input.checkin.energy <= 3 && !keyStats.has('fatigue')) {
      keyStats.set('fatigue', { sum: 2, max: 2 });
    }
  }

  let best: { spec: SymptomBucketSpec; sum: number; max: number } | null = null;
  for (const spec of SYMPTOM_BUCKETS) {
    let sum = 0;
    let max = 0;
    for (const k of spec.keys) {
      const st = keyStats.get(k);
      if (!st) continue;
      sum += st.sum;
      if (st.max > max) max = st.max;
    }
    if (sum <= 0) continue;
    if (!best || max > best.max || (max === best.max && sum > best.sum)) {
      best = { spec, sum, max };
    }
  }

  if (best) {
    const intense = best.max >= 2;
    return {
      id: best.spec.id,
      hasSymptoms: true,
      badge: lang === 'es' ? `Según tus síntomas · ${best.spec.badgeLabel.es}` : `Based on symptoms · ${best.spec.badgeLabel.en}`,
      heading: lang === 'es' ? 'Para tus síntomas de esta semana' : 'For this week’s symptoms',
      cardTitle: best.spec.cardTitle[lang],
      why: (intense ? best.spec.whyIntense : best.spec.whyNormal)[lang],
      nutrients: best.spec.nutrients,
      tags: best.spec.tags,
      foods: best.spec.foods,
    };
  }

  const pmos = input.showPmos ?? true;
  return {
    id: 'baseline',
    hasSymptoms: false,
    badge: pmos
      ? (lang === 'es' ? 'Enfoque SOMP · glucosa estable' : 'PMOS focus · steady glucose')
      : (lang === 'es' ? 'Energía y glucosa estables' : 'Steady energy & blood sugar'),
    heading: lang === 'es' ? 'Recetas para equilibrar tu energía' : 'Recipes to steady your energy',
    cardTitle: lang === 'es' ? 'Proteína, fibra y glucosa estable' : 'Protein, fiber and steady glucose',
    why: pmos
      ? (lang === 'es'
        ? 'Sin una fase estimada del ciclo, priorizamos recetas ricas en proteína, fibra y bajo índice glucémico para acompañar tu SOMP.'
        : 'Without an estimated cycle phase, we prioritize protein, fiber and low-GI recipes to support your PMOS.')
      : (lang === 'es'
        ? 'Sin una fase estimada del ciclo, priorizamos recetas equilibradas con proteína, fibra y bajo índice glucémico.'
        : 'Without an estimated cycle phase, we prioritize balanced recipes with protein, fiber and low GI.'),
    nutrients: [
      { es: 'Proteína', en: 'Protein' },
      { es: 'Fibra', en: 'Fiber' },
      { es: 'Índice glucémico bajo', en: 'Low GI' },
      { es: 'Antiinflamatorio', en: 'Anti-inflammatory' },
    ],
    tags: ['bajo ig', 'low gi', 'alta-proteina', 'alta proteina', 'alto en proteina', 'fibra', 'fiber', 'pmos', 'antiinflamatorio', 'antiinflamatoria'],
    foods: [...FOOD_FOCUS.luteal.foods.slice(0, 8), ...FOOD_FOCUS.follicular.foods.slice(0, 6)],
  };
}

/** Best recipes for the active symptom/baseline focus, highest score first. */
export function rankRecipesForSymptoms<R extends RecipeLike>(recipes: R[], focus: Pick<SymptomFoodFocus, 'tags' | 'foods'>, lang: Lang, limit = 6): RecipeMatch<R>[] {
  return rankByCriteria(recipes, { tags: focus.tags, foods: focus.foods }, lang, limit);
}

// ---------------------------------------------------------------------------
// Habits
// ---------------------------------------------------------------------------

export interface PhaseHabit {
  id: string;
  icon: string;
  name: Text;
  goal: number;
  unit: Text;
  why: Text;
}

const h = (id: string, icon: string, es: string, en: string, goal: number, unitEs: string, unitEn: string, whyEs: string, whyEn: string): PhaseHabit => ({
  id, icon, name: { es, en }, goal, unit: { es: unitEs, en: unitEn }, why: { es: whyEs, en: whyEn },
});

export const PHASE_HABITS: Record<PhaseKey, PhaseHabit[]> = {
  menstrual: [
    h('warmth', 'local_fire_department', 'Calor en el vientre', 'Heat on your belly', 1, 'vez', 'time',
      'Una bolsa de agua caliente alivia los cólicos tanto como algunos analgésicos.',
      'A hot water bottle eases cramps about as well as some pain relievers.'),
    h('iron-meal', 'restaurant', 'Comida con hierro + vitamina C', 'Iron + vitamin C meal', 1, 'vez', 'time',
      'Repone el hierro que pierdes en la regla.', 'Replaces the iron lost during your period.'),
    h('gentle-walk', 'directions_walk', 'Caminata suave', 'Gentle walk', 20, 'minutos', 'minutes',
      'El movimiento suave mejora el flujo sanguíneo y puede reducir el dolor.', 'Gentle movement improves blood flow and may reduce pain.'),
  ],
  follicular: [
    h('strength', 'fitness_center', 'Entrenamiento de fuerza', 'Strength training', 30, 'minutos', 'minutes',
      'Buen momento para subir cargas y probar ejercicios nuevos.', 'A good window to add load and try new exercises.'),
    h('fermented', 'nutrition', 'Una porción de fermentados', 'One serving of fermented food', 1, 'porción', 'serving',
      'Yogur, kéfir o kimchi apoyan tu microbiota.', 'Yogurt, kefir or kimchi support your gut.'),
    h('plan-week', 'edit_calendar', 'Planear la semana', 'Plan your week', 1, 'vez', 'time',
      'Con la energía en subida es más fácil arrancar proyectos.', 'Rising energy makes it easier to start projects.'),
  ],
  ovulation: [
    h('veggies', 'nutrition', 'Porciones de fruta y verdura', 'Fruit and veg servings', 5, 'porciones', 'servings',
      'Fibra y antioxidantes para tu semana de más energía.', 'Fiber and antioxidants for your highest-energy days.'),
    h('warmup', 'self_improvement', 'Calentar antes de entrenar', 'Warm up before training', 10, 'minutos', 'minutes',
      'Con estrógeno alto los ligamentos son más laxos: calentar protege tus rodillas.', 'High estrogen loosens ligaments: warming up protects your knees.'),
    h('connect', 'chat', 'Plan social o conversación pendiente', 'Social plan or pending talk', 1, 'vez', 'time',
      'Suele ser cuando te sientes más comunicativa.', 'This is often when you feel most outgoing.'),
  ],
  luteal: [
    h('magnesium-snack', 'spa', 'Snack con magnesio', 'Magnesium snack', 1, 'vez', 'time',
      'Nueces, semillas o cacao ayudan con antojos e hinchazón.', 'Nuts, seeds or cacao help with cravings and bloating.'),
    h('screens-off', 'bedtime', 'Pantallas fuera antes de dormir', 'Screens off before bed', 30, 'minutos', 'minutes',
      'La progesterona altera el sueño; una rutina tranquila ayuda.', 'Progesterone can disturb sleep; a calm routine helps.'),
    h('mood-journal', 'edit_note', 'Diario de ánimo', 'Mood journal', 1, 'vez', 'time',
      'Anotar cómo te sientes te ayuda a reconocer el SPM.', 'Writing down how you feel helps you spot PMS.'),
  ],
};

/** Phase habit suggestions the user has not added yet (matched by name in either language). */
export function pendingPhaseHabits(phase: PhaseKey, existingNames: string[]): PhaseHabit[] {
  const existing = new Set(existingNames.map(normalize));
  return PHASE_HABITS[phase].filter((s) => !existing.has(normalize(s.name.es)) && !existing.has(normalize(s.name.en)));
}
