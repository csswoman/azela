export interface PmosImpactInput {
  ingredients: string[];
  carbs?: number | null;
  fiber?: number | null;
  sugars?: number | null;
  protein?: number | null;
  fat?: number | null;
}

type SignalRule = readonly [pattern: RegExp, es: string, en: string];

const OMEGA3_RULES: SignalRule[] = [
  [/\bsalmon\b/, 'salmón', 'salmon'],
  [/\bsardinas?\b/, 'sardinas', 'sardines'],
  [/\banchovetas?\b/, 'anchovetas', 'anchovies'],
  [/\btrucha\b/, 'trucha', 'trout'],
  [/\b(atun|tuna)\b/, 'atún', 'tuna'],
  [/\b(caballa|mackerel)\b/, 'caballa', 'mackerel'],
  [/\b(arenque|herring)\b/, 'arenque', 'herring'],
  [/\bchia\b/, 'chía', 'chia'],
  [/\b(linaza|flaxseed)\b/, 'linaza', 'flaxseed'],
  [/\b(walnuts?|nueces)\b/, 'nueces', 'walnuts'],
  [/\b(hemp seeds|semillas de canamo)\b/, 'semillas de cáñamo', 'hemp seeds'],
];

const PLANT_RULES: SignalRule[] = [
  [/\b(arandanos?|blueberr(?:y|ies))\b/, 'arándanos', 'blueberries'],
  [/\bfresas?\b/, 'fresas', 'strawberries'],
  [/\bmoras?\b/, 'moras', 'blackberries'],
  [/\b(frutos rojos|berries)\b/, 'frutos rojos', 'berries'],
  [/\b(spinach|espinacas?)\b/, 'espinaca', 'spinach'],
  [/\b(aceite de oliva|olive oil)\b/, 'aceite de oliva', 'olive oil'],
  [/\b(aguacate|palta|avocado)\b/, 'aguacate', 'avocado'],
  [/\b(curcuma|turmeric)\b/, 'cúrcuma', 'turmeric'],
  [/\b(jengibre|ginger)\b/, 'jengibre', 'ginger'],
  [/\b(ajo|garlic)\b/, 'ajo', 'garlic'],
  [/\b(tomate|tomato(?:es)?)\b/, 'tomate', 'tomato'],
  [/\b(cacao|cocoa)\b/, 'cacao', 'cocoa'],
  [/\b(pimiento|bell pepper)\b/, 'pimiento', 'bell pepper'],
  [/\b(te verde|green tea)\b/, 'té verde', 'green tea'],
  [/\b(cerezas?|cherr(?:y|ies))\b/, 'cerezas', 'cherries'],
  [/\b(granada|pomegranate)\b/, 'granada', 'pomegranate'],
  [/\b(aceitunas?|olives?)\b/, 'aceitunas', 'olives'],
  [/\b(romero|rosemary)\b/, 'romero', 'rosemary'],
  [/\boregano\b/, 'orégano', 'oregano'],
  [/\b(canela|cinnamon)\b/, 'canela', 'cinnamon'],
  [/\b(remolacha|betabel|beet(?:root)?)\b/, 'remolacha', 'beetroot'],
  [/\b(calabaza|ahuyama|zapallo|pumpkin)\b/, 'calabaza', 'pumpkin'],
  [/\b(zanahorias?|carrots?)\b/, 'zanahoria', 'carrot'],
  [/\b(naranjas?|oranges?|limon(?:es)?|lemons?)\b/, 'cítricos', 'citrus'],
  [/\b(menta|mint|hinojo|fennel|perejil|parsley|cilantro)\b/, 'hierbas frescas', 'fresh herbs'],
];

const PROCESSED_RULES: SignalRule[] = [
  [/\b(salchichas?|sausages?)\b/, 'salchichas', 'sausages'],
  [/\b(bacon|tocino)\b/, 'tocino', 'bacon'],
  [/\bhot dogs?\b/, 'hot dog', 'hot dog'],
  [/\bmargarina\b/, 'margarina', 'margarine'],
  [/\bshortening\b/, 'manteca vegetal', 'shortening'],
  [/\b(aceite (?:vegetal )?(?:refinado|hidrogenado)|(?:partially )?hydrogenated oil)\b/, 'aceite refinado o hidrogenado', 'refined or hydrogenated oil'],
  [/\b(mortadela|chorizo|salami)\b/, 'embutidos', 'processed meats'],
];

const CRUCIFEROUS_RULES: SignalRule[] = [
  [/\b(brocoli|broccoli)\b/, 'brócoli', 'broccoli'],
  [/\b(coliflor|cauliflower)\b/, 'coliflor', 'cauliflower'],
  [/\b(repollo|cabbage)\b/, 'repollo', 'cabbage'],
  [/\b(kale|col rizada)\b/, 'kale', 'kale'],
  [/\b(coles de bruselas|brussels sprouts)\b/, 'coles de Bruselas', 'Brussels sprouts'],
  [/\b(rucula|arugula)\b/, 'rúcula', 'arugula'],
  [/\b(berros?|watercress)\b/, 'berros', 'watercress'],
  [/\b(rabanos?|radish(?:es)?)\b/, 'rábanos', 'radishes'],
  [/\b(nabo|turnip)\b/, 'nabo', 'turnip'],
  [/\b(pak choi|bok choy)\b/, 'pak choi', 'bok choy'],
];

const MINERAL_RULES: SignalRule[] = [
  [/\b(lentejas?|lentils?)\b/, 'lentejas', 'lentils'],
  [/\b(garbanzos?|chickpeas?)\b/, 'garbanzos', 'chickpeas'],
  [/\b(frijol(?:es)?|beans?|porotos?|alubias?)\b/, 'frijoles', 'beans'],
  [/\b(spinach|espinacas?)\b/, 'espinaca', 'spinach'],
  [/\b(semillas de calabaza|pumpkin seeds)\b/, 'semillas de calabaza', 'pumpkin seeds'],
  [/\b(ostras?|oysters?)\b/, 'ostras', 'oysters'],
  [/\b(almendras?|almonds?)\b/, 'almendras', 'almonds'],
  [/\b(sesamo|ajonjoli|sesame|tahini)\b/, 'sésamo', 'sesame'],
  [/\b(girasol|sunflower)\b/, 'semillas de girasol', 'sunflower seeds'],
  [/\bchia\b/, 'chía', 'chia'],
  [/\b(linaza|flaxseed)\b/, 'linaza', 'flaxseed'],
  [/\b(avena|oats?)\b/, 'avena', 'oats'],
  [/\b(quinua|quinoa)\b/, 'quinua', 'quinoa'],
  [/\b(cacao|cocoa)\b/, 'cacao', 'cocoa'],
  [/\b(edamame|tofu|tempeh)\b/, 'soya fermentada/edamame', 'edamame/tofu'],
  [/\b(pistachos?|pistachios?|avellanas?|hazelnuts?|anacardos?|cashews?)\b/, 'frutos secos', 'tree nuts'],
  [/\b(aguacate|palta|avocado)\b/, 'aguacate', 'avocado'],
  [/\b(huevos?|eggs?)\b/, 'huevo', 'eggs'],
  [/\b(yogur|yogurt|kefir)\b/, 'yogur/kéfir', 'yogurt/kefir'],
];

const isFiniteNonNeg = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const normalizeText = (ingredients: string[]) =>
  ingredients.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const matchLabels = (text: string, rules: SignalRule[], isEs: boolean) => {
  const seen = new Set<string>();
  for (const [pattern, es, en] of rules) {
    if (pattern.test(text)) seen.add(isEs ? es : en);
  }
  return Array.from(seen);
};

export function evaluatePmosImpact({ ingredients, carbs, fiber, sugars, protein, fat }: PmosImpactInput) {
  const text = normalizeText(ingredients);
  const omega3 = OMEGA3_RULES.some(([re]) => re.test(text));
  const plantFoods = PLANT_RULES.some(([re]) => re.test(text));
  const processed = PROCESSED_RULES.some(([re]) => re.test(text));
  const cruciferous = CRUCIFEROUS_RULES.some(([re]) => re.test(text));
  const minerals = MINERAL_RULES.some(([re]) => re.test(text));

  const hasCarbsAndFiber = isFiniteNonNeg(carbs) && isFiniteNonNeg(fiber);
  const ratio = hasCarbsAndFiber ? carbs / Math.max(1, fiber) : null;
  const sugarShare = sugars != null && Number.isFinite(sugars) && carbs && carbs > 0 ? sugars / carbs : null;

  let glucose: 'balanced' | 'moderate' | 'attention' | 'unknown' = 'unknown';
  if (ratio !== null) {
    glucose =
      ratio >= 10 || (sugars != null && sugars >= 10 && sugarShare != null && sugarShare >= 0.5) ? 'attention'
      : ratio <= 4 && (sugarShare === null || sugarShare < 0.5) ? 'balanced' : 'moderate';
  } else if (isFiniteNonNeg(carbs) && (isFiniteNonNeg(protein) || isFiniteNonNeg(fat))) {
    const buffer = (isFiniteNonNeg(protein) ? protein : 0) + (isFiniteNonNeg(fat) ? fat : 0);
    glucose =
      carbs <= 15 || buffer >= carbs ? 'balanced'
      : carbs >= 40 && buffer < carbs * 0.5 ? 'attention' : 'moderate';
  }

  const hormones =
    cruciferous && minerals ? 'both'
    : cruciferous ? 'cruciferous'
    : minerals ? 'minerals' : 'unknown';

  return {
    glucose,
    inflammation: processed ? 'review' : omega3 || plantFoods ? 'sources' : 'unknown',
    hormones,
  } as const;
}

export function evaluatePmosImpactDetails(input: PmosImpactInput, isEs: boolean) {
  const impact = evaluatePmosImpact(input);
  const text = normalizeText(input.ingredients);
  return {
    impact,
    matches: {
      inflammation: impact.inflammation === 'review'
        ? matchLabels(text, PROCESSED_RULES, isEs)
        : matchLabels(text, [...OMEGA3_RULES, ...PLANT_RULES], isEs),
      hormones: matchLabels(text, [...CRUCIFEROUS_RULES, ...MINERAL_RULES], isEs),
    },
  };
}
