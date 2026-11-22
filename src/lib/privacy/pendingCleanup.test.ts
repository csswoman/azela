import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PENDING_EVENT, PENDING_KEY, RETRY_DELAYS_MS, isCleanupPending, purgeOrMarkPending, startCleanupRetries } from './pendingCleanup';

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  });
  vi.useFakeTimers();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('purgeOrMarkPending', () => {
  it('marks pending and rethrows when the purge fails', async () => {
    await expect(purgeOrMarkPending(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(isCleanupPending()).toBe(true);
  });
  it('clears the flag when a later purge succeeds', async () => {
    localStorage.setItem(PENDING_KEY, '1');
    await purgeOrMarkPending(async () => undefined);
    expect(isCleanupPending()).toBe(false);
  });
});

describe('startCleanupRetries', () => {
  it('starts retrying as soon as another purge (e.g. sign-out) fails, without a reload', async () => {
    const et = new EventTarget();
    vi.stubGlobal('addEventListener', et.addEventListener.bind(et));
    vi.stubGlobal('removeEventListener', et.removeEventListener.bind(et));
    vi.stubGlobal('dispatchEvent', et.dispatchEvent.bind(et));
    const heard = vi.fn();
    et.addEventListener(PENDING_EVENT, heard);
    const purge = vi.fn(async () => undefined);
    const stop = startCleanupRetries(purge);
    await vi.advanceTimersByTimeAsync(0);
    expect(purge).toHaveBeenCalledTimes(1);
    await expect(purgeOrMarkPending(async () => { throw new Error('boom'); })).rejects.toThrow();
    expect(heard).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(purge).toHaveBeenCalledTimes(2);
    expect(isCleanupPending()).toBe(false);
    stop();
  });
  it('retries with backoff after failures and stops once the purge works', async () => {
    let fails = 2;
    const purge = vi.fn(async () => { if (fails-- > 0) throw new Error('boom'); });
    const stop = startCleanupRetries(purge);
    await vi.advanceTimersByTimeAsync(0);
    expect(purge).toHaveBeenCalledTimes(1);
    expect(isCleanupPending()).toBe(true);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
    expect(purge).toHaveBeenCalledTimes(2);
    expect(isCleanupPending()).toBe(true);
    await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS[1]);
    expect(purge).toHaveBeenCalledTimes(3);
    expect(isCleanupPending()).toBe(false);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(purge).toHaveBeenCalledTimes(3);
    stop();
  });
  it('keeps retrying (capped delay) while it keeps failing and stops on stop()', async () => {
    const purge = vi.fn(async () => { throw new Error('boom'); });
    const stop = startCleanupRetries(purge);
    for (let i = 0; i < RETRY_DELAYS_MS.length + 2; i++) await vi.advanceTimersByTimeAsync(RETRY_DELAYS_MS.at(-1)!);
    expect(purge.mock.calls.length).toBeGreaterThan(RETRY_DELAYS_MS.length);
    expect(isCleanupPending()).toBe(true);
    stop();
    const n = purge.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(purge).toHaveBeenCalledTimes(n);
  });
});
