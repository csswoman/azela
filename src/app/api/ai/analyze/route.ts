import { NextResponse } from 'next/server';
import { requireAiUser, requireUser, missingKey } from '@/lib/api/requireUser';
import { analyzeMedia, generateJson } from '@/lib/ai/gemini.server';

export const dynamic = 'force-dynamic';
// Video analysis can take a while.
export const maxDuration = 60;

/** Largest data URL accepted (~3 MB decoded), safely under Vercel's 4.5 MB request body limit. */
const MAX_DATA_URL_LENGTH = 4_200_000;
const ALLOWED_MEDIA = /^data:(image|video)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+$/i;

export async function POST(request: Request) {
  if (!process.env.GEMINI_API_KEY) return missingKey('GEMINI_API_KEY');

  const userAuth = await requireUser();
  if (userAuth.response) return userAuth.response;

  const body = await request.json().catch(() => null);
  const media = typeof body?.media === 'string' ? body.media : '';
  const kind = body?.kind === 'video' ? 'video' : 'image';
  const prompt =
    typeof body?.prompt === 'string' && body.prompt.trim()
      ? body.prompt.trim().slice(0, 2000)
      : kind === 'video'
        ? 'Analyze this video for exercise form or health context.'
        : 'Analyze this image for health insights.';

  if (media.length > MAX_DATA_URL_LENGTH) {
    return NextResponse.json({ error: 'File too large' }, { status: 413 });
  }
  if (!ALLOWED_MEDIA.test(media)) {
    return NextResponse.json({ error: 'media must be a base64 image or video data URL' }, { status: 400 });
  }

  const auth = await requireAiUser(body?.format === 'json' ? 'food' : 'media', userAuth.user);
  if (auth.response) return auth.response;

  try {
    const text = body?.format === 'json' ? await generateJson(prompt, media) : await analyzeMedia(media, prompt);
    return NextResponse.json({ text });
  } catch (error: any) {
    console.error(`AI ${kind} analysis error:`, error);
    return NextResponse.json({ error: 'AI request failed' }, { status: 502 });
  }
}
