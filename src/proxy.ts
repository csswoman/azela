import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isGuestRoute } from '@/lib/guestAccess';

const matchesRoute = (path: string, route: string) => path === route || path.startsWith(`${route}/`);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname === '/' ||
    ['/api', '/terms', '/privacy', '/auth/callback', '/serwist', '/~offline', '/_next'].some((route) => matchesRoute(pathname, route)) ||
    pathname === '/manifest.json' || pathname.startsWith('/favicon') ||
    // SEO + social share card must be reachable by crawlers without a session.
    pathname === '/robots.txt' || pathname === '/sitemap.xml' ||
    pathname.startsWith('/opengraph-image') || pathname.startsWith('/twitter-image')
  ) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Validate the user with Auth, refreshing expired tokens and rejecting forged cookies.
  const { data: { user }, error } = await supabase.auth.getUser().catch(() => ({
    data: { user: null }, error: true,
  }));
  const authenticated = !error && !!user;
  const isAuthRoute = ['/login', '/register', '/check-email', '/forgot-password'].some((route) => matchesRoute(pathname, route));
  const isResetRoute = matchesRoute(pathname, '/reset-password');
  let destination: string | null = null;
  if (!authenticated && isResetRoute) destination = '/login?auth_error=recovery_failed';
  else if (!authenticated && !isAuthRoute && !isGuestRoute(pathname)) destination = '/login';
  else if (authenticated && isAuthRoute) destination = '/dashboard';

  if (destination) {
    const redirect = NextResponse.redirect(new URL(destination, request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    response = redirect;
  }
  // Auth-dependent responses must never be reused for another visitor.
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|sw\\.js|swe-worker|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm)$).*)',
  ],
};
