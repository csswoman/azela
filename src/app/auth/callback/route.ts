import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const type = searchParams.get('type');

  if (code && !searchParams.has('error') && !searchParams.has('error_code')) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.session) {
        const response = NextResponse.redirect(`${origin}/${type === 'recovery' ? 'reset-password' : 'dashboard'}`);
        response.headers.set('Cache-Control', 'private, no-store');
        return response;
      }
    } catch {
      // Network errors and missing PKCE verifiers cannot establish a session.
    }
  }

  const reason = type === 'recovery' ? 'recovery_failed' : 'invalid_link';
  const response = NextResponse.redirect(`${origin}/login?auth_error=${reason}`);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
