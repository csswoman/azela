import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

const exchange = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { exchangeCodeForSession: exchange } }) }));
beforeEach(() => vi.clearAllMocks());

describe('email auth callback', () => {
  it.each(['', '?error=access_denied', '?error_code=otp_expired', '?code=unused&error=access_denied'])('never claims email confirmation on invalid callback %s', async (query) => {
    const response = await GET(new NextRequest(`https://app.test/auth/callback${query}`));
    expect(response.headers.get('location')).toBe('https://app.test/login?auth_error=invalid_link');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(exchange).not.toHaveBeenCalled();
  });

  it.each([
    { data: { session: null }, error: { message: 'PKCE verifier missing' } },
    { data: { session: null }, error: null },
  ])('rejects a callback without an established session', async (result) => {
    exchange.mockResolvedValue(result);
    const response = await GET(new NextRequest('https://app.test/auth/callback?code=invalid'));
    expect(response.headers.get('location')).toBe('https://app.test/login?auth_error=invalid_link');
  });

  it('handles a failed network exchange', async () => {
    exchange.mockRejectedValue(new Error('fetch failed'));
    const response = await GET(new NextRequest('https://app.test/auth/callback?code=test'));
    expect(response.headers.get('location')).toBe('https://app.test/login?auth_error=invalid_link');
  });

  it.each([['', '/dashboard'], ['&type=recovery', '/reset-password']])('routes a verified session to its destination %s', async (query, destination) => {
    exchange.mockResolvedValue({ data: { session: { access_token: 'test' } }, error: null });
    const response = await GET(new NextRequest(`https://app.test/auth/callback?code=valid${query}`));
    expect(exchange).toHaveBeenCalledWith('valid');
    expect(response.headers.get('location')).toBe(`https://app.test${destination}`);
  });

  it('provides a recovery-specific error for expired password reset links', async () => {
    const response = await GET(new NextRequest('https://app.test/auth/callback?type=recovery&error=access_denied'));
    expect(response.headers.get('location')).toBe('https://app.test/login?auth_error=recovery_failed');
  });
});
