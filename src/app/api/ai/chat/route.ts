import { NextResponse } from 'next/server';
import { requireAiUser, missingKey } from '@/lib/api/requireUser';
import { chat, type ChatHistory } from '@/lib/ai/gemini.server';
import { parseContextSelection } from '@/lib/ai/contextSelection';
import { createClient } from '@/lib/supabase/server';
import { formatUserContext, loadUserContext, validCycleDay, validDate, validPhase } from '@/lib/ai/userContext.server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  if (!process.env.GEMINI_API_KEY) return missingKey('GEMINI_API_KEY');

  const body = await request.json().catch(() => null);
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 4000) : '';
  const history: ChatHistory = (Array.isArray(body?.history) ? body.history : [])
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
  const language = body?.language === 'es' ? 'es' : 'en';

  if (!message) {
    return NextResponse.json({ error: 'message is required' }, { status: 400 });
  }

  const selection = parseContextSelection(body?.contextCategories);
  if (!selection.ok) {
    return NextResponse.json({ error: 'invalid contextCategories' }, { status: 400 });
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
    return NextResponse.json({ text });
  } catch (error: any) {
    console.error('AI chat error:', error);
    return NextResponse.json({ error: 'AI request failed' }, { status: 502 });
  }
}
