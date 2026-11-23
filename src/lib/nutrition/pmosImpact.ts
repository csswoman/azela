export interface PmosImpactInput {
  ingredients: string[];
  carbs?: number | null;
  fiber?: number | null;
  sugars?: number | null;
}

export function evaluatePmosImpact({ ingredients, carbs, fiber, sugars }: PmosImpactInput) {
  const text = ingredients.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const omega3 = /\b(salmon|sardinas?|anchovetas?|trucha|chia|linaza|flaxseed|walnuts?|nueces)\b/.test(text);
  const plantFoods = /\b(arandanos?|fresas?|moras?|frutos rojos|berries|blueberr(?:y|ies)|spinach|espinaca)\b/.test(text);
  const processed = /\b(salchichas?|sausages?|bacon|hot dogs?|margarina|shortening|aceite (?:vegetal )?(?:refinado|hidrogenado)|(?:partially )?hydrogenated oil)\b/.test(text);
  const cruciferous = /\b(brocoli|broccoli|coliflor|cauliflower|repollo|cabbage|kale|coles de bruselas|brussels sprouts)\b/.test(text);
  const minerals = /\b(lentejas?|lentils?|garbanzos?|chickpeas?|espinaca|spinach|semillas de calabaza|pumpkin seeds|ostras?|oysters?)\b/.test(text);

  const known = [carbs, fiber].every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0);
  const ratio = known ? carbs! / Math.max(1, fiber!) : null;
  const sugarShare = sugars != null && Number.isFinite(sugars) && carbs && carbs > 0 ? sugars / carbs : null;
  const glucose = ratio === null ? 'unknown'
    : ratio >= 10 || (sugars != null && sugars >= 10 && sugarShare != null && sugarShare >= 0.5) ? 'attention'
    : ratio <= 4 && (sugarShare === null || sugarShare < 0.5) ? 'balanced' : 'moderate';

  return {
    glucose,
    inflammation: processed ? 'review' : omega3 || plantFoods ? 'sources' : 'unknown',
    hormones: cruciferous ? 'cruciferous' : minerals ? 'minerals' : 'unknown',
  } as const;
}
