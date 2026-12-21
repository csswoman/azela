import { NextResponse } from 'next/server';
import { requireUser, missingKey } from '@/lib/api/requireUser';

export const dynamic = 'force-dynamic';

/** Proxy for NewsAPI /everything: /api/articles?q=...&language=es&sortBy=relevancy */
export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const apiKey = process.env.NEWSAPI_KEY;
  if (!apiKey) return missingKey('NEWSAPI_KEY');

  const search = new URL(request.url).searchParams;
  const q = search.get('q')?.trim() ?? '';
  if (!q || q.length > 120) {
    return NextResponse.json({ status: 'error', message: 'q is required (max 120 chars)' }, { status: 400 });
  }

  const params = new URLSearchParams({
    q,
    language: search.get('language') === 'es' ? 'es' : 'en',
    sortBy: search.get('sortBy') === 'relevancy' ? 'relevancy' : 'publishedAt',
    pageSize: '10',
    apiKey,
  });

  try {
    const response = await fetch(`https://newsapi.org/v2/everything?${params}`, {
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('NewsAPI error:', response.status, data);
      return NextResponse.json({ status: 'error', message: 'Failed to contact news service' }, { status: 502 });
    }
    return NextResponse.json(data);
  } catch (err) {
    console.error('Error querying NewsAPI:', err);
    return NextResponse.json({ status: 'error', message: 'Failed to contact news service' }, { status: 502 });
  }
}
