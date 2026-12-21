import { NextResponse } from 'next/server';
import { requireAiUser, missingKey } from '@/lib/api/requireUser';
import { chat, type ChatHistory } from '@/lib/ai/gemini.server';
import { parseContextSelection } from '@/lib/ai/contextSelection';
import { createClient } from '@/lib/supabase/server';
import { formatUserContext, loadUserContext, validCycleDay, validDate, validPhase } from '@/lib/ai/userContext.server';
import { composeVerifiedText, validateVerifiedRequest } from '@/lib/ai/verifiableFacts';
import {
  defaultTodayIso,
  explainVerifiedFactsWithGemini,
  loadAndComputeVerifiedFacts,
  verifyPreviewToken,
} from '@/lib/ai/verifiableFacts.server';

export const dynamic = 'force-dynamic';

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 4000) : '';
  const language = body?.language === 'es' ? 'es' : 'en';

  if (body?.mode === 'verified') {
    if (!message) {
      return NextResponse.json({ error: 'message is required' }, { status: 400, headers: PRIVATE_HEADERS });
    }
    const parsed = validateVerifiedRequest(body, defaultTodayIso());
    if (parsed.ok === false) {
      return NextResponse.json({ error: parsed.error }, { status: 400, headers: PRIVATE_HEADERS });
    }
    const requiredScopes = parsed.value.contextCategories.includes('wellbeing')
      ? (['chat', 'wellbeing'] as const)
      : (['chat'] as const);
    const auth = await requireAiUser([...requiredScopes]);
    if (auth.response) return auth.response;

    const previewToken = typeof body?.previewToken === 'string' ? body.previewToken : '';
    const supabase = await createClient();
    const result = await loadAndComputeVerifiedFacts(supabase, auth.user.id, parsed.value);
    const tokenCheck = verifyPreviewToken(previewToken, auth.user.id, result.fingerprint ?? '');
    if (!tokenCheck.ok) {
      return NextResponse.json(
        { error: 'Preview is outdated. Please review your data again.', code: 'preview_stale' },
        { status: 409, headers: PRIVATE_HEADERS },
      );
    }

    const { fingerprint: _fp, ...publicResult } = result;
    const hasReadError = result.missingData.some((m) => m.reason === 'read_error');
    if (!process.env.GEMINI_API_KEY || !result.geminiPayload.hasUsefulEvidence || hasReadError) {
      return NextResponse.json(
        { ...publicResult, explanationStatus: 'direct' as const },
        { headers: PRIVATE_HEADERS },
      );
    }

    const selection = await explainVerifiedFactsWithGemini(message, result.geminiPayload);
    if (!selection) {
      return NextResponse.json(
        { ...publicResult, explanationStatus: 'fallback' as const },
        { headers: PRIVATE_HEADERS },
      );
    }
    const text = composeVerifiedText(result, language, selection.orderedFactIds, selection.noteKey);
    return NextResponse.json(
      { ...publicResult, text, explanationStatus: 'assisted' as const },
      { headers: PRIVATE_HEADERS },
    );
  }

  if (!process.env.GEMINI_API_KEY) return missingKey('GEMINI_API_KEY');

  const rawHistory: ChatHistory = (Array.isArray(body?.history) ? body.history : [])
    .filter((h: any): h is { role: 'user' | 'model'; parts: { text: string }[] } =>
      (h?.role === 'user' || h?.role === 'model') && Array.isArray(h?.parts)
    )
    .map((h) => ({
      role: h.role,
      parts: h.parts
        .filter((p): p is { text: string } => typeof p?.text === 'string' && p.text.length > 0)
        .map((p) => ({ text: p.text.slice(0, 4000) })),
    }))
    .filter((h) => h.parts.length > 0)
    .slice(-40);
  const firstUserIdx = rawHistory.findIndex((h) => h.role === 'user');
  const history: ChatHistory = firstUserIdx === -1 ? [] : rawHistory.slice(firstUserIdx);

  if (!message) {
    return NextResponse.json({ error: 'message is required' }, { status: 400, headers: PRIVATE_HEADERS });
  }

  const selection = parseContextSelection(body?.contextCategories);
  if (!selection.ok) {
    return NextResponse.json({ error: 'invalid contextCategories' }, { status: 400, headers: PRIVATE_HEADERS });
  }

  const requiredScopes = selection.value.includes('wellbeing') ? (['chat', 'wellbeing'] as const) : (['chat'] as const);
  const auth = await requireAiUser([...requiredScopes]);
  if (auth.response) return auth.response;
  try {
    // Personal context is optional: if loading it fails the chat still answers.
    let userContext = '';
    try {
      const supabase = await createClient();
      const data = await loadUserContext(supabase, auth.user.id, {
        phase: validPhase(body?.cycle?.phase),
        cycleDay: validCycleDay(body?.cycle?.cycleDay),
        today: validDate(body?.today),
      }, selection.value);
      userContext = formatUserContext(data, language, selection.value);
    } catch (err) {
      console.warn('Could not load chat context:', err);
    }
    const text = await chat(message, history, language, userContext);
    return NextResponse.json({ text }, { headers: PRIVATE_HEADERS });
  } catch (error: any) {
    console.error('AI chat error:', error);
    return NextResponse.json({ error: 'AI request failed' }, { status: 502, headers: PRIVATE_HEADERS });
  }
}
