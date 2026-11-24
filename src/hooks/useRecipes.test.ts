import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
  lists: {} as Record<string, any[]>,
  hold: false,
  held: [] as (() => void)[],
  who: { id: null as string | null },
  saved: [] as { user: string | null; id: string }[],
}));
vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/stores/appStore', async () => ({ useAppStore: (await import('../test/hookHarness')).createAppStoreMock() }));
vi.mock('@/services/recipesService', () => ({
  // Answers for whoever the session was at call time, possibly late.
  listLibrary: () => {
    const who = h.who.id ?? 'guest';
    return new Promise((resolve) => {
      const done = () => resolve(h.lists[who] ?? []);
      if (h.hold) h.held.push(done); else done();
    });
  },
  saveUserState: async (id: string) => { h.saved.push({ user: h.who.id, id }); },
  createCustomRecipe: async (i: any) => ({ ...i, id: 'new', ownerId: h.who.id, tags: [], myTags: [], isFavorite: false }),
  deleteOwnRecipe: async () => undefined,
  cleanTags: (t: string[]) => t,
}));

import { renderHook, flush, cleanupHooks } from '../test/hookHarness';
import { useAppStore } from '@/stores/appStore';
import { useRecipes } from './useRecipes';

const recipe = (id: string) => ({ id, title: id, ownerId: null, tags: [], myTags: [], ingredients: [], isFavorite: false });
const switchTo = (id: string | null) => {
  h.who.id = id;
  (useAppStore as any).setState({ user: id ? { id } : null, authReady: true });
};

afterEach(() => cleanupHooks());

beforeEach(() => {
  h.lists = { a: [recipe('A-fav')], b: [recipe('B-one')] };
  h.hold = false; h.held = []; h.saved = [];
  h.who.id = null;
  (useAppStore as any).setState({ user: null, authReady: false });
});

describe('useRecipes country filter', () => {
  it('lists the countries present and filters by one', async () => {
    switchTo('a');
    h.lists.a = [{ ...recipe('p'), country: 'peru' }, { ...recipe('v'), country: 'venezuela' }, recipe('n')];
    const hook = renderHook(() => useRecipes());
    await flush();
    expect(hook.result.current.countryOptions).toEqual(['peru', 'venezuela']);
    hook.result.current.setFilters({ ...hook.result.current.filters, country: 'peru' });
    await flush();
    expect(hook.result.current.filtered.map((r) => r.id)).toEqual(['p']);
  });

  it('translates tag options according to language', async () => {
    switchTo('a');
    h.lists.a = [{ ...recipe('r1'), tags: ['antiinflamatorio', 'bajo ig'] }];
    const hookEs = renderHook(() => useRecipes(undefined, 'es'));
    await flush();
    expect(hookEs.result.current.tagOptions.map((t) => t.label)).toEqual(['Antiinflamatorio', 'Bajo IG']);

    const hookEn = renderHook(() => useRecipes(undefined, 'en'));
    await flush();
    expect(hookEn.result.current.tagOptions.map((t) => t.label)).toEqual(['Anti-inflammatory', 'Low GI']);
  });
});
describe('useRecipes', () => {
  it('does not load before auth is ready', async () => {
    const hook = renderHook(() => useRecipes());
    await flush();
    expect(hook.result.current.recipes).toEqual([]);
    expect(hook.result.current.loading).toBe(true);
  });

  it('switching accounts without unmounting empties the list and shows only B\'s', async () => {
    switchTo('a');
    const hook = renderHook(() => useRecipes());
    await flush();
    expect(hook.result.current.recipes.map((r) => r.id)).toEqual(['A-fav']);
    h.hold = true;
    switchTo('b');
    await flush();
    expect(hook.result.current.recipes).toEqual([]);
    h.hold = false;
    h.held.splice(0).forEach((f) => f());
    await flush();
    expect(hook.result.current.recipes.map((r) => r.id)).toEqual(['B-one']);
  });

  it('a late answer for A never replaces B\'s list', async () => {
    switchTo('a');
    h.hold = true;
    const hook = renderHook(() => useRecipes());
    await flush();
    const lateA = h.held.splice(0);
    h.hold = false;
    switchTo('b');
    await flush();
    lateA.forEach((f) => f());
    await flush();
    expect(hook.result.current.recipes.map((r) => r.id)).toEqual(['B-one']);
  });

  it('a stale toggleFavorite from A does not save after the switch', async () => {
    switchTo('a');
    const hook = renderHook(() => useRecipes());
    await flush();
    const staleToggle = hook.result.current.toggleFavorite;
    const aRecipe = hook.result.current.recipes[0];
    switchTo('b');
    await flush();
    await staleToggle(aRecipe);
    expect(h.saved).toEqual([]);
    expect(hook.result.current.recipes.map((r) => r.id)).toEqual(['B-one']);
  });

  it('sign-out from another tab empties the list', async () => {
    switchTo('a');
    const hook = renderHook(() => useRecipes());
    await flush();
    switchTo(null);
    await flush();
    expect(hook.result.current.recipes).toEqual([]);
  });
});
