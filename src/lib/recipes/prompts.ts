import type { RecipeLanguage } from '../../types/recipes';

const SCHEMA = `{
  "recipes": [
    {
      "title": string,
      "description": string (1-2 sentences),
      "readyInMinutes": number,
      "servings": number,
      "ingredients": string[] (each with amount, e.g. "200 g de lentejas"),
      "steps": string[] (one short step per item, no numbering),
      "nutrition": { "calories": number, "protein": number, "carbohydrates": number, "fat": number, "fiber": number, "sugars": number } per serving,
      "budget": "low" | "medium" | "high" ("low" = affordable everyday staples, "medium" = moderate cost, "high" = pricier specialty ingredients),
      "tags": string[]
    }
  ]
}`;

const TAGS: Record<RecipeLanguage, string> = {
  es: 'Desayuno, Almuerzo, Cena, Snack, Bajo IG, Antiinflamatoria, Sin gluten, Sin lácteos, Vegetariana, Vegana, Alta en proteína',
  en: 'Breakfast, Lunch, Dinner, Snack, Low GI, Anti-inflammatory, Gluten free, Dairy free, Vegetarian, Vegan, High protein',
};

const LANGUAGE_NAME: Record<RecipeLanguage, string> = { es: 'Spanish', en: 'English' };

/** Prompt for creating new recipes from the ingredients the user has. */
export function buildGeneratePrompt(opts: {
  ingredients: string[];
  phase: string;
  dietary: string[];
  language: RecipeLanguage;
  existingTitles: string[];
  /** Foods the user enjoys: favor them. */
  likes?: string[];
  /** Foods the user dislikes: never use them. */
  avoid?: string[];
  /** Declared allergies/intolerances: strict safety restriction. */
  allergies?: string[];
  /** Protein per serving for one meal of the user's day, [min, max] g. */
  proteinPerMeal?: [number, number];
  /** The user tracks PMOS: tune for insulin resistance. */
  pmos?: boolean;
  /** What to emphasize in the current cycle phase (nutrients and why). */
  phaseFocus?: string;
}): string {
  const { ingredients, phase, dietary, language, existingTitles, likes = [], avoid = [], allergies = [], proteinPerMeal, pmos = false, phaseFocus } = opts;
  const [pMin, pMax] = proteinPerMeal ?? [25, 40];
  return `You are a nutrition expert specialized in cycle-synced eating and blood-sugar-friendly food${pmos ? ' that also suits PMOS (insulin resistance)' : ''}.
Create 3 different recipes using these ingredients (you may add common pantry items): ${ingredients.join(', ')}.
${phase ? `Estimated cycle phase: ${phase}.` : 'Cycle phase is unknown.'} ${dietary.length ? `Dietary restrictions: ${dietary.join(', ')}.` : ''}
${phaseFocus ? `Phase focus: ${phaseFocus} Reflect it in the ingredient choices.` : ''}
Prefer low glycemic index and anti-inflammatory ingredients: whole grains, legumes, vegetables and healthy fats, pairing carbs with protein or fiber.
Do not make medical claims (no diagnosing, treating or curing), and no detox, "fat burning" or weight-loss claims in titles or descriptions.
Protein per serving: main meals (breakfast, lunch, dinner) should have ${pMin}-${pMax} g of protein per serving, the amount one meal can use for muscle protein synthesis; snacks 15-25 g. Do not pack far more than ${pMax + 15} g into one serving: the user splits protein over 3-4 meals spaced 3-5 hours apart. Make the "protein" value match the ingredient amounts.
${allergies.length ? `HARD ALLERGY / INTOLERANCE RESTRICTION (SAFETY CRITICAL): The user has declared allergies or intolerances to: ${allergies.join(', ')}. NEVER use these ingredients, any derivatives, hidden sources (e.g. sauces, flours, broths, butter/cheese for dairy, soy sauce for soy, wheat/bread/pasta for gluten), or cross-ingredient substitutes in any recipe title, description, ingredient list or preparation step.` : ''}
${avoid.length ? `The user is a picky eater and dislikes: ${avoid.join(', ')}. Do NOT use these ingredients or cooking styles in any recipe, not even as a garnish, and do not suggest them as a substitute.` : ''}
${likes.length ? `The user enjoys: ${likes.join(', ')}. Use them where they fit. If one is a traditional dish (arepa, tacos, empanadas...), make a nutrition-upgraded version: thinner or smaller base, more protein and fiber, baked or griddled instead of fried, and mention the portion in the description.` : ''}
Write everything in ${LANGUAGE_NAME[language]}, with natural dish names a native speaker would use.${language === 'es' ? ' In Spanish, call PMOS "SOMP".' : ''}
Tags: pick only from this list when they apply: ${TAGS[language]}. Always include exactly one meal type tag (breakfast, lunch, dinner or snack).
${existingTitles.length ? `These recipes already exist, do NOT create them or close variations of them: ${existingTitles.slice(0, 300).join('; ')}.` : ''}
Answer with JSON only, using exactly this shape:
${SCHEMA}`;
}

/** Prompt for extracting every recipe found in a PDF document. */
export function buildPdfPrompt(language: RecipeLanguage): string {
  return `Extract every complete recipe from the attached PDF. Do not invent recipes that are not in the document.
Write the output in ${LANGUAGE_NAME[language]} (translate if the document uses another language).
If a value is not in the document, estimate nutrition per serving and use null for readyInMinutes or servings when unknown.
Tags: pick only from this list when they apply: ${TAGS[language]}.
Answer with JSON only, using exactly this shape:
${SCHEMA}`;
}
