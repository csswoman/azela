import { requireAiUser, missingKey, serverError } from '@/lib/api/requireUser';
import { generateJson } from '@/lib/ai/gemini.server';
import { buildMealAnalysisPrompt, parseMealAnalysis } from '@/lib/nutrition/mealAnalysis';

export async function POST(request: Request) {
  if (!process.env.GEMINI_API_KEY) return missingKey('GEMINI_API_KEY');

  const body = await request.json().catch(() => null);
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (description.length === 0 || description.length > 600) {
    return Response.json({ error: 'Meal description must contain 1 to 600 characters.' }, { status: 400 });
  }

  const auth = await requireAiUser('food');
  if (auth.response) return auth.response;

  const language = body?.language === 'en' ? 'en' : 'es';
  const hideNumbers = body?.hideNumbers === true;
  const prompt = buildMealAnalysisPrompt(language, { source: 'text', pmos: body?.pmos === true, hideNumbers });
  try {
    const reply = await generateJson(prompt + '\nMeal description (JSON string): ' + JSON.stringify(description));
    const result = parseMealAnalysis(reply, hideNumbers);
    if (!result?.foods.length) {
      return Response.json({ error: language === 'es' ? 'Describe una comida e incluye los ingredientes que recuerdes.' : 'Describe a meal and include the ingredients you remember.' }, { status: 422 });
    }
    return Response.json({ result });
  } catch (error) {
    return serverError('Text meal analysis failed', error, language === 'es' ? 'No se pudo analizar la comida.' : 'Could not analyze the meal.', 502);
  }
}
