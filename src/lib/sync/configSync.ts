// Offline-edit sync for one account's values stored in a `cycle_config` column group (plan 005).
// The value itself stays where the app already keeps it; this module keeps a side record
// (`<name>_sync`: base, baseAt, dirty) next to it and runs the load rule, the three-way merge
// and the conditional upload. No React and no Supabase imports, so tests can drive it directly.
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

export interface SyncMeta<T> {
  owner: string;
  /** Last remote copy confirmed by the server, and its `updated_at`. */
  base: T | null;
  baseAt: string | null;
  /** An edit made here that the server has not confirmed. */
  dirty: boolean;
  editedAt: string;
}

export interface FlatConflict { field: string; local: unknown; remote: unknown }
export type FlatMerge<T> = { ok: true; value: T } | { ok: false; conflicts: FlatConflict[] };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Field-by-field three-way merge of a flat object. A field conflicts only when both sides changed
 * it to different values; if only one side changed it, that side wins. Arrays merge item by item
 * (an item one side added or removed is kept that way), so they never conflict.
 */
export function mergeFlat<T extends object>(base: T | null, local: T, remote: T): FlatMerge<T> {
  const b = (base ?? {}) as Record<string, unknown>;
  const l = local as Record<string, unknown>;
  const r = remote as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  const conflicts: FlatConflict[] = [];
  for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
    const [bv, lv, rv] = [b[k], l[k], r[k]];
    if (Array.isArray(lv) && Array.isArray(rv)) {
      const has = (list: unknown[], x: unknown) => list.some((y) => same(x, y));
      const bl = Array.isArray(bv) ? bv : [];
      // Kept if both sides still have it, or if neither had it before and one side added it.
      const keep = (x: unknown) => (has(bl, x) ? has(lv, x) && has(rv, x) : true);
      out[k] = [...rv, ...lv.filter((x) => !has(rv, x))].filter(keep);
    } else if (same(lv, rv)) out[k] = lv;
    else if (same(lv, bv)) out[k] = rv;
    else if (same(rv, bv)) out[k] = lv;
    else {
      conflicts.push({ field: k, local: lv, remote: rv });
      out[k] = rv;
    }
  }
  return conflicts.length ? { ok: false, conflicts } : { ok: true, value: out as T };
}

export type SaveResult = { status: 'saved'; updatedAt: string } | { status: 'stale' } | { status: 'failed' };

export interface SyncBinding<T extends object> {
  userId: string;
  /** Storage name of the value; the side record is `<name>_sync`. */
  name: string;
  /** What an unset value looks like (used when the account has no remote value yet). */
  empty: T;
  getLocal(): T;
  /** Replaces the value on screen and on the device. */
  setLocal(v: T): void;
  /** The account's remote value, or null when it has no row. Throws on a failed read. */
  fetch(): Promise<{ value: T; updatedAt: string | null } | null>;
  /** Writes only if the row is still at `baseAt` (null: no row yet). */
  push(value: T, baseAt: string | null): Promise<SaveResult>;
  /** False once the account on screen is no longer `userId`: nothing more is read or sent. */
  isLive(): boolean;
  onState(s: { unsynced: boolean; conflicts: FlatConflict[] | null }): void;
  debounceMs?: number;
}

const metaName = (name: string) => `${name}_sync`;

function readMeta<T>(userId: string, name: string): SyncMeta<T> {
  const raw = readUserJson(userId, metaName(name)) as Partial<SyncMeta<T>> | null;
  const ok = raw && raw.owner === userId;
  return {
    owner: userId,
    base: ok ? (raw.base ?? null) : null,
    baseAt: ok && typeof raw.baseAt === 'string' ? raw.baseAt : null,
    dirty: ok && raw.dirty === true,
    editedAt: ok && typeof raw.editedAt === 'string' ? raw.editedAt : '',
  };
}

export function createConfigSync<T extends object>(b: SyncBinding<T>) {
  let meta = readMeta<T>(b.userId, b.name);
  let open: { conflicts: FlatConflict[]; remote: { value: T; updatedAt: string | null } } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  // Consecutive 'stale' answers; caps the re-read loop if the server keeps rejecting the condition.
  let staleRun = 0;
  const alive = () => !disposed && b.isLive();
  const setMeta = (m: SyncMeta<T>) => {
    meta = m;
    writeUserJson(b.userId, metaName(b.name), m);
    b.onState({ unsynced: m.dirty, conflicts: open?.conflicts ?? null });
  };
  b.onState({ unsynced: meta.dirty, conflicts: null });

  /** Sends `value` conditioned on `baseAt`; `base` is what the merge was computed against. */
  async function upload(value: T, baseAt: string | null, base: T | null) {
    setMeta({ ...meta, base, baseAt, dirty: true });
    const r = await b.push(value, baseAt).catch((): SaveResult => ({ status: 'failed' }));
    if (!alive()) return;
    if (r.status === 'stale') {
      // Someone wrote first: read again and apply the rule. After 3 in a row, wait for the next retry event.
      if (++staleRun <= 3) void sync();
      return;
    }
    staleRun = 0;
    if (r.status === 'saved') setMeta({ ...meta, base: value, baseAt: r.updatedAt, dirty: !same(b.getLocal(), value) });
    // 'failed': stays dirty for the next retry.
  }

  async function sync() {
    if (!alive() || open) return;
    let remote: Awaited<ReturnType<typeof b.fetch>>;
    try {
      remote = await b.fetch();
    } catch {
      return; // Offline or read error: keep the local copy, dirty or not.
    }
    if (!alive() || open) return;
    const local = b.getLocal();
    // A value kept before this record existed counts as an unconfirmed edit.
    if (!meta.dirty && meta.baseAt === null && !same(local, b.empty)) meta = { ...meta, dirty: true };
    if (!meta.dirty) {
      if (remote) {
        b.setLocal(remote.value);
        setMeta({ ...meta, base: remote.value, baseAt: remote.updatedAt });
      }
      return;
    }
    if (!remote) return void (await upload(local, null, null));
    // Nothing to send: the server already has exactly this.
    if (same(local, remote.value)) return setMeta({ ...meta, base: remote.value, baseAt: remote.updatedAt, dirty: false });
    if (remote.updatedAt === meta.baseAt) return void (await upload(local, meta.baseAt, meta.base));
    const m = mergeFlat(meta.base ?? b.empty, local, remote.value);
    if (m.ok === false) {
      open = { conflicts: m.conflicts, remote };
      b.onState({ unsynced: true, conflicts: m.conflicts });
      return;
    }
    b.setLocal(m.value);
    if (same(m.value, remote.value)) setMeta({ ...meta, base: remote.value, baseAt: remote.updatedAt, dirty: false });
    else await upload(m.value, remote.updatedAt, remote.value);
  }

  return {
    sync,
    /** Call after the value changed here: marks it unsynced and uploads after a short pause. */
    edited() {
      if (!alive()) return;
      setMeta({ ...meta, dirty: true, editedAt: new Date().toISOString() });
      if (open) return; // While a conflict is open nothing is uploaded: the choice comes first.
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; void upload(b.getLocal(), meta.baseAt, meta.base); }, b.debounceMs ?? 600);
    },
    /** Sends a waiting edit now (leaving the page). */
    flush() {
      if (!timer || !alive()) return;
      clearTimeout(timer);
      timer = null;
      void upload(b.getLocal(), meta.baseAt, meta.base);
    },
    /** 'local' keeps this device's values and uploads them; 'remote' takes the saved ones. */
    resolve(choice: 'local' | 'remote') {
      const c = open;
      if (!c) return;
      open = null;
      if (choice === 'remote') {
        b.setLocal(c.remote.value);
        setMeta({ ...meta, base: c.remote.value, baseAt: c.remote.updatedAt, dirty: false });
      } else {
        void upload(b.getLocal(), c.remote.updatedAt, c.remote.value);
      }
    },
    dispose() {
      disposed = true;
      if (timer) clearTimeout(timer);
    },
  };
}

/** Runs `fn` when the network returns or the tab becomes visible again. Returns the unsubscribe. */
export function listenForRetry(fn: () => void): () => void {
  const run = () => { if (globalThis.document?.visibilityState !== 'hidden') fn(); };
  globalThis.addEventListener?.('online', run);
  globalThis.document?.addEventListener?.('visibilitychange', run);
  return () => {
    globalThis.removeEventListener?.('online', run);
    globalThis.document?.removeEventListener?.('visibilitychange', run);
  };
}
