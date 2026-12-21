import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/requireUser';
import { createClient } from '@/lib/supabase/server';
import { validateVerifiedRequest } from '@/lib/ai/verifiableFacts';
import { defaultTodayIso, loadAndComputeVerifiedFacts } from '@/lib/ai/verifiableFacts.server';

export const dynamic = 'force-dynamic';

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

/**
 * Computes verifiable health facts and preview candidates without calling Gemini.
 * Works even when AI consent is off or GEMINI_API_KEY is unavailable.
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = validateVerifiedRequest(body, defaultTodayIso());
  if (parsed.ok === false) {
    return NextResponse.json({ error: parsed.error }, { status: 400, headers: PRIVATE_HEADERS });
  }

  try {
    const supabase = await createClient();
    const result = await loadAndComputeVerifiedFacts(supabase, auth.user.id, parsed.value);
    const { fingerprint: _fp, ...publicResult } = result;
    return NextResponse.json(publicResult, { headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: 'Could not compute preview' },
      { status: 500, headers: PRIVATE_HEADERS },
    );
  }
}
