/** In-memory Supabase stand-in: one session, per-table rows, held reads, and a ledger of every write. */
export interface Write { table: string; op: 'upsert' | 'insert' | 'update' | 'delete'; row: any; sessionUser: string | null }

export function createFakeSupabase() {
  const state = {
    sessionUserId: null as string | null,
    tables: {} as Record<string, any[]>,
    writes: [] as Write[],
    hold: false,
    held: [] as (() => void)[],
    failReads: false,
    clock: 0,
    reads: [] as { table: string; sessionUser: string | null }[],
  };
  const gate = <T,>(make: () => T) => new Promise<T>((resolve) => {
    // The result is computed when released, like a server answering late.
    if (state.hold) state.held.push(() => resolve(make()));
    else resolve(make());
  });
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    const rows = () => (state.tables[table] ?? []).filter((r) => filters.every(([c, v]) => r[c] === v));
    let patch: any = null;
    // Stands in for the server trigger: every write gets a fresh updated_at.
    const stamp = () => `srv-${++state.clock}`;
    const result = () => {
      if (patch) {
        const hit = rows();
        const p = patch;
        patch = null;
        if (hit.length) state.writes.push({ table, op: 'update', row: { ...p, user_id: filters.find(([c]) => c === 'user_id')?.[1] }, sessionUser: state.sessionUserId });
        hit.forEach((r) => Object.assign(r, p, { updated_at: stamp() }));
        return { data: hit, error: null };
      }
      return plainResult();
    };
    const plainResult = () => (state.failReads ? { data: null, error: { message: 'read failed' } } : { data: rows(), error: null });
    const chain: any = {
      select: () => { state.reads.push({ table, sessionUser: state.sessionUserId }); return chain; },
      eq: (c: string, v: unknown) => { filters.push([c, v]); return chain; },
      order: () => chain,
      limit: () => chain,
      maybeSingle: () => gate(() => (state.failReads ? { data: null, error: { message: 'read failed' } } : { data: rows()[0] ?? null, error: null })),
      single: () => gate(() => ({ data: rows()[0] ?? null, error: null })),
      then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => gate(result).then(ok, bad),
      upsert: (row: any) => { state.writes.push({ table, op: 'upsert', row, sessionUser: state.sessionUserId }); return Promise.resolve({ error: null }); },
      insert: (row: any) => {
        const r = Array.isArray(row) ? row[0] : row;
        state.writes.push({ table, op: 'insert', row: r, sessionUser: state.sessionUserId });
        (state.tables[table] ??= []).push({ id: `row-${state.writes.length}`, created_at: '2026-01-01', updated_at: stamp(), ...r });
        filters.push(['id', `row-${state.writes.length}`]);
        return chain;
      },
      update: (row: any) => { patch = row; return chain; },
      delete: () => { state.writes.push({ table, op: 'delete', row: null, sessionUser: state.sessionUserId }); return chain; },
    };
    return chain;
  };
  const supabase = {
    auth: {
      getSession: async () => ({ data: { session: state.sessionUserId ? { user: { id: state.sessionUserId } } : null } }),
      getUser: async () => ({ data: { user: state.sessionUserId ? { id: state.sessionUserId } : null } }),
    },
    from,
  };
  return {
    supabase,
    state,
    releaseAll() { state.hold = false; state.held.splice(0).forEach((f) => f()); },
    /** Writes made while the session belonged to someone other than the row's owner. */
    foreignWrites: () => state.writes.filter((w) => w.row?.user_id && w.row.user_id !== w.sessionUser),
  };
}
