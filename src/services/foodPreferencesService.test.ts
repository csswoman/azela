import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  session: { id: 'a' as string | null },
  upsert: vi.fn(),
  query: { error: null as unknown, data: null as unknown },
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: h.session.id ? { user: { id: h.session.id } } : null } }) },
    from: () => ({
      upsert: (...args: unknown[]) => { h.upsert(...args); return Promise.resolve({ error: null }); },
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: h.query.data, error: h.query.error }) }) }),
    }),
  },
}));

import { createFoodPreferencesSaver, fetchRemoteFoodPreferences, saveRemoteFoodPreferences } from './foodPreferencesService';
import { EMPTY_FOOD_PREFERENCES } from '@/lib/nutrition/foodPreferences';

const prefs = { ...EMPTY_FOOD_PREFERENCES, likes: ['pollo'] };

beforeEach(() => { h.session.id = 'a'; h.upsert.mockClear(); h.query.error = null; h.query.data = null; vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

describe('food preferences service', () => {
  it('saves for the signed-in user', async () => {
    await saveRemoteFoodPreferences('a', prefs);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0][0]).toMatchObject({ user_id: 'a', likes: ['pollo'] });
  });

  it('a save scheduled by A never writes after the session becomes B', async () => {
    const saver = createFoodPreferencesSaver('a', 600);
    saver.schedule(prefs);
    h.session.id = 'b';
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('a flush after sign-out writes nothing', async () => {
    const saver = createFoodPreferencesSaver('a', 600);
    saver.schedule(prefs);
    h.session.id = null;
    saver.flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('cancel drops the waiting edit; the normal debounce saves once', async () => {
    const dropped = createFoodPreferencesSaver('a', 600);
    dropped.schedule(prefs);
    dropped.cancel();
    const saver = createFoodPreferencesSaver('a', 600);
    saver.schedule(prefs);
    saver.schedule({ ...prefs, likes: ['pollo', 'arroz'] });
    await vi.advanceTimersByTimeAsync(1000);
    expect(h.upsert).toHaveBeenCalledTimes(1);
    expect(h.upsert.mock.calls[0][0].likes).toEqual(['pollo', 'arroz']);
  });

  it('a read error throws instead of reporting "no preferences", and uploads nothing', async () => {
    h.query.error = { message: 'boom' };
    await expect(fetchRemoteFoodPreferences('a')).rejects.toBeTruthy();
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('a read for A is rejected once the session is B', async () => {
    h.session.id = 'b';
    await expect(fetchRemoteFoodPreferences('a')).rejects.toThrow();
  });

  it('no row means null', async () => {
    await expect(fetchRemoteFoodPreferences('a')).resolves.toBeNull();
  });
});
