import { NextResponse } from 'next/server';
import { requireAiUser, requireUser, missingKey } from '@/lib/api/requireUser';
import { analyzeMedia, generateJson } from '@/lib/ai/gemini.server';

export const dynamic = 'force-dynamic';
// Video analysis can take a while.
export const maxDuration = 60;

/** Largest data URL accepted (~3 MB decoded), safely under Vercel's 4.5 MB request body limit. */
const MAX_DATA_URL_LENGTH = 4_200_000;
const ALLOWED_MEDIA = /^data:(image|video)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_IMAGE_ONLY = /^data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;

function kitchenImportPrompt(purpose: 'receipt' | 'kitchen', language: 'es' | 'en'): string {
  const lang = language === 'en' ? 'English' : 'Spanish';
  if (purpose === 'receipt') {
    return [
      `Extract purchased products from this grocery receipt image. Respond ONLY with valid JSON.`,
      `Product names must be concise in ${lang}.`,
      `Rules:`,
      `- Include ONLY products clearly legible on the receipt. Never invent items, expiry dates, or quantities.`,
      `- Ignore personal data (card numbers, customer name, address, phone, loyalty ID, store totals, taxes, discounts).`,
      `- If a quantity or unit is not clearly readable, set quantity: null and unit: null.`,
      `- If an item name is blurry, truncated, or ambiguous, set uncertain: true.`,
      `- If a product is hygiene, skincare, cleaning, or non-food, set isNonFood: true.`,
      `Schema: {"items":[{"name":"string","quantity":number|null,"unit":"string|null","uncertain":boolean,"isNonFood":boolean,"note":"string|null"}],"warnings":["string"]}`,
    ].join('\n');
  }
  return [
    `Identify visible food items in this fridge, freezer, or pantry photo. Respond ONLY with valid JSON.`,
    `Product names must be concise in ${lang}.`,
    `Rules:`,
    `- List ONLY food items actually visible. Never guess hidden contents, expiry dates, or items outside the photo.`,
    `- Do NOT estimate numeric stock if count/weight is unclear: set quantity: null and unit: null.`,
    `- If an item is partially occluded, blurry, or doubtful, set uncertain: true and explain briefly in note.`,
    `- If a visible product is hygiene or non-food, set isNonFood: true.`,
    `Schema: {"items":[{"name":"string","quantity":number|null,"unit":"string|null","location":"fridge|freezer|pantry|null","uncertain":boolean,"isNonFood":boolean,"note":"string|null"}],"warnings":["string"]}`,
  ].join('\n');
}

export async function POST(request: Request) {
  if (!process.env.GEMINI_API_KEY) return missingKey('GEMINI_API_KEY');

  const userAuth = await requireUser();
  if (userAuth.response) return userAuth.response;

  const body = await request.json().catch(() => null);
  const media = typeof body?.media === 'string' ? body.media : '';
  const kind = body?.kind === 'video' ? 'video' : 'image';
  const purpose = body?.purpose === 'receipt' || body?.purpose === 'kitchen' ? body.purpose : 'meal';
  const language = body?.language === 'en' ? 'en' : 'es';
  const isKitchenImport = purpose === 'receipt' || purpose === 'kitchen';

  const prompt = isKitchenImport
    ? kitchenImportPrompt(purpose, language)
    : typeof body?.prompt === 'string' && body.prompt.trim()
      ? body.prompt.trim().slice(0, 2000)
      : kind === 'video'
        ? 'Analyze this video for exercise form or health context.'
        : 'Analyze this image for health insights.';

  if (media.length > MAX_DATA_URL_LENGTH) {
    return NextResponse.json({ error: 'File too large' }, { status: 413 });
  }
  if (isKitchenImport) {
    if (kind !== 'image' || !ALLOWED_IMAGE_ONLY.test(media)) {
      return NextResponse.json({ error: 'media must be a base64 image data URL' }, { status: 400 });
    }
  } else if (!ALLOWED_MEDIA.test(media)) {
    return NextResponse.json({ error: 'media must be a base64 image or video data URL' }, { status: 400 });
  }

  const useJson = isKitchenImport || body?.format === 'json';
  const auth = await requireAiUser(useJson ? 'food' : 'media', userAuth.user);
  if (auth.response) return auth.response;

  try {
    const text = useJson ? await generateJson(prompt, media) : await analyzeMedia(media, prompt);
    return NextResponse.json({ text });
  } catch (error: any) {
    console.error(`AI ${isKitchenImport ? purpose : kind} analysis error:`, error);
    return NextResponse.json({ error: 'AI request failed' }, { status: 502 });
  }
}
