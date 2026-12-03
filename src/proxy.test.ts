import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from './proxy';

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServerClient: vi.fn() }));
vi.mock('@supabase/ssr', () => ({ createServerClient: mocks.createServerClient }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  mocks.createServerClient.mockReturnValue({ auth: { getUser: mocks.getUser } });
});

describe('auth route protection', () => {
  it.each(['/settings', '/log', '/skincare', '/period-history', '/login-extra'])('redirects guests away from %s', async (path) => {
    const result = await proxy(new NextRequest(`https://app.test${path}`));
    expect(result.headers.get('location')).toBe('https://app.test/login');
    expect(result.headers.get('cache-control')).toBe('private, no-store');
  });

  it.each(['/dashboard', '/routines', '/nutrition', '/pmos', '/articles', '/login', '/register', '/forgot-password', '/check-email'])('allows guest route %s', async (path) => {
    const result = await proxy(new NextRequest(`https://app.test${path}`));
    expect(result.headers.get('location')).toBeNull();
  });

  it.each(['sb-fake-auth-token=invalid', 'sb-project-auth-token-code-verifier=verifier'])('does not authenticate based on cookie presence: %s', async (cookie) => {
    const request = new NextRequest('https://app.test/settings', { headers: { cookie } });
    const result = await proxy(request);
    expect(mocks.getUser).toHaveBeenCalledOnce();
    expect(result.headers.get('location')).toBe('https://app.test/login');
  });

  it('keeps the login available after session validation fails', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: 'Expired token' } });
    const result = await proxy(new NextRequest('https://app.test/login', { headers: { cookie: 'sb-project-auth-token=expired' } }));
    expect(result.headers.get('location')).toBeNull();
  });

  it('fails closed when the auth provider throws', async () => {
    mocks.getUser.mockRejectedValue(new Error('Network unavailable'));
    const result = await proxy(new NextRequest('https://app.test/settings'));
    expect(result.headers.get('location')).toBe('https://app.test/login');
  });

  it('allows an authenticated user into private pages', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    const result = await proxy(new NextRequest('https://app.test/settings'));
    expect(result.headers.get('location')).toBeNull();
  });

  it('preserves refreshed session cookies on redirects', async () => {
    mocks.getUser.mockImplementation(async () => {
      const options = mocks.createServerClient.mock.calls[0][2];
      options.cookies.setAll([{ name: 'sb-project-auth-token', value: 'refreshed', options: { path: '/', httpOnly: true } }]);
      return { data: { user: { id: 'user-1' } }, error: null };
    });
    const result = await proxy(new NextRequest('https://app.test/login'));
    expect(result.headers.get('location')).toBe('https://app.test/dashboard');
    expect(result.cookies.get('sb-project-auth-token')?.value).toBe('refreshed');
    expect(result.cookies.get('sb-project-auth-token')?.httpOnly).toBe(true);
  });

  it('requires a session for password recovery', async () => {
    const result = await proxy(new NextRequest('https://app.test/reset-password'));
    expect(result.headers.get('location')).toBe('https://app.test/login?auth_error=recovery_failed');
  });

  it('lets an authenticated recovery session reach the password form', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    const result = await proxy(new NextRequest('https://app.test/reset-password'));
    expect(result.headers.get('location')).toBeNull();
  });

  it.each(['/', '/auth/callback?code=test', '/api/health/summary', '/terms', '/privacy', '/serwist/sw.js'])('leaves independently handled route %s alone', async (path) => {
    await proxy(new NextRequest(`https://app.test${path}`));
    expect(mocks.getUser).not.toHaveBeenCalled();
  });
});
