import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/lib/offlineDb';
import { queueInventoryOpOffline } from '@/lib/offlineHelpers';
import { syncInventoryOps } from './useOfflineSync';
const server = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: server.rpc } }));
const entry = { name: 'tomate', itemKey: 'tomate', deltaQty: -2, unit: 'u', location: null } as const;
beforeEach(async () => { await db.inventoryOps.clear(); server.rpc.mockReset(); });
describe('offline inventory undo', () => {
  it('waits for the original receipt and reverses the applied quantity', async () => {
    await queueInventoryOpOffline({ userId: 'a', operationId: 'cook', kind: 'cook_recipe', weekStart: null, title: null, entries: [entry] });
    await queueInventoryOpOffline({ userId: 'a', operationId: 'undo-cook', kind: 'undo', weekStart: null, title: null, entries: [{ ...entry, deltaQty: 2 }] });
    server.rpc.mockResolvedValueOnce({ error: null, data: { movementId: '00000000-0000-0000-0000-000000000001', applied: [{ ...entry, deltaQty: -1 }] } });
    server.rpc.mockResolvedValueOnce({ error: null, data: { applied: [{ ...entry, deltaQty: 1 }] } });
    await syncInventoryOps('a');
    expect(server.rpc).toHaveBeenCalledTimes(2);
    expect(server.rpc.mock.calls[1][1]).toMatchObject({ p_operation_id: 'undo-cook', p_entries: [{ deltaQty: 1 }], p_reverted_id: '00000000-0000-0000-0000-000000000001' });
    expect((await db.inventoryOps.toArray()).every((op) => op.status === 'synced')).toBe(true);
  });
  it('does not send the undo when the original operation fails', async () => {
    await queueInventoryOpOffline({ userId: 'a', operationId: 'cook', kind: 'cook_recipe', weekStart: null, title: null, entries: [entry] });
    await queueInventoryOpOffline({ userId: 'a', operationId: 'undo-cook', kind: 'undo', weekStart: null, title: null, entries: [{ ...entry, deltaQty: 2 }] });
    server.rpc.mockResolvedValue({ error: { message: 'offline' } });
    await syncInventoryOps('a');
    expect(server.rpc).toHaveBeenCalledTimes(1);
    expect((await db.inventoryOps.where('operationId').equals('undo-cook').first())?.status).toBe('pending');
  });
});
