import { purgePrivateCaches } from './cache';

/** Survives reloads so a failed purge is retried even after the user left the app. */
export const PENDING_KEY = 'cs_cache_cleanup_pending';
/** Fired when a purge fails, so the retry loop starts without waiting for a reload. */
export const PENDING_EVENT = 'cs-cache-cleanup-pending';
export const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

const store = () => { try { return globalThis.localStorage; } catch { return undefined; } };

export const isCleanupPending = () => store()?.getItem(PENDING_KEY) === '1';

/** Purges private caches. On failure the pending flag is set and the error is rethrown; on success the flag is cleared. */
export async function purgeOrMarkPending(purge: () => Promise<void> = purgePrivateCaches, notify = true): Promise<void> {
  try {
    await purge();
    store()?.removeItem(PENDING_KEY);
  } catch (e) {
    try { store()?.setItem(PENDING_KEY, '1'); } catch { /* storage blocked: the next startup sweep still runs */ }
    if (notify) globalThis.dispatchEvent?.(new Event(PENDING_EVENT));
    throw e;
  }
}

/**
 * Sweeps now (also catches copies re-created by an older worker) and, while the purge keeps failing,
 * retries with growing delays, on `online`, and on worker changes. Returns a stop function.
 */
export function startCleanupRetries(purge: () => Promise<void> = purgePrivateCaches): () => void {
  let stopped = false;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = async () => {
    clearTimeout(timer);
    if (stopped) return;
    try {
      await purgeOrMarkPending(purge, false);
      attempt = 0;
    } catch {
      const delay = RETRY_DELAYS_MS[Math.min(attempt++, RETRY_DELAYS_MS.length - 1)];
      if (!stopped) timer = setTimeout(run, delay);
    }
  };
  const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  globalThis.addEventListener?.('online', run);
  globalThis.addEventListener?.(PENDING_EVENT, run);
  sw?.addEventListener('controllerchange', run);
  void run();
  return () => {
    stopped = true;
    globalThis.removeEventListener?.(PENDING_EVENT, run);
    clearTimeout(timer);
    globalThis.removeEventListener?.('online', run);
    sw?.removeEventListener('controllerchange', run);
  };
}
