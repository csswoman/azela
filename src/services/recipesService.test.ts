import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as any }));
vi.mock('@/lib/supabase', async () => {
  const { createFakeSupabase } = await import('../test/fakeSupabase');
  h.fake = createFakeSupabase();
  return { supabase: h.fake.supabase };
});

import { installBrowser } from '../test/hookHarness';
import { listLibrary, listRecipePhotos, saveUserState, createCustomRecipe, deleteOwnRecipe, migrateLegacyRecipes } from './recipesService';
import { CATALOG_RECIPES } from '@/data/seedRecipes';
import { clearPersonalKeys, userKey, writeUserJson } from '@/lib/privacy/userStorage';
import type { NewRecipe } from '@/types/recipes';

const fake = () => h.fake as ReturnType<typeof import('../test/fakeSupabase').createFakeSupabase>;
let storage: ReturnType<typeof installBrowser>;
const realFrom = fake().supabase.from;
const catalogId = CATALOG_RECIPES[0].id;
const input: NewRecipe = { language: 'es', title: 'Mi receta', ingredients: ['a'], steps: ['b'], tags: [] } as NewRecipe;

beforeEach(() => {
  fake().supabase.from = realFrom;
  storage = installBrowser();
  const f = fake();
  f.state.tables = {};
  f.state.writes = [];
  f.state.hold = false;
  f.state.failReads = false;
  f.state.sessionUserId = null;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

const fav = async () => (await listLibrary()).find((r) => r.id === catalogId)?.isFavorite;

describe('dashboard recipe photos', () => {
  it('requests only photo fields rather than the full remote library', async () => {
    fake().state.sessionUserId = 'a';
    fake().state.tables.recipes = [{ title: 'Soup', image_url: '/soup.webp', ingredients: ['private content'] }];
    const query = realFrom('recipes');
    const select = vi.spyOn(query, 'select');
    fake().supabase.from = () => query;
    expect(await listRecipePhotos()).toEqual([{ title: 'Soup', imageUrl: '/soup.webp' }]);
    expect(select).toHaveBeenCalledWith('title, image_url');
  });

  it('keeps guest photo references without assigning them to another account', async () => {
    await createCustomRecipe({ ...input, imageUrl: '/guest.webp' });
    expect(await listRecipePhotos()).toEqual([{ title: input.title, imageUrl: '/guest.webp' }]);
    fake().state.sessionUserId = 'b';
    expect(await listRecipePhotos()).toEqual([]);
  });

  it('preserves inferred dish photos for remote recipes without an image', async () => {
    fake().state.sessionUserId = 'a';
    fake().state.tables.recipes = [{ title: 'Hamburguesa especial', image_url: null }];
    const photos = await listRecipePhotos();
    expect(photos[0].title).toBe('Hamburguesa especial');
    expect(photos[0].imageUrl).toBeTruthy();
  });

  it('retains the current account local photo references when remote reads fail', async () => {
    fake().state.sessionUserId = 'a';
    writeUserJson('a', 'custom_recipes', [{ ...input, id: 'local', imageUrl: '/local.webp' }]);
    fake().state.failReads = true;
    expect(await listRecipePhotos()).toEqual([{ title: input.title, imageUrl: '/local.webp' }]);
  });
});

describe('recipesService local storage', () => {
  it('A\'s favorites do not show for B on the same device', async () => {
    fake().state.sessionUserId = 'a';
    await saveUserState(catalogId, { isFavorite: true, myTags: ['mia'] });
    expect(await fav()).toBe(true);
    fake().state.sessionUserId = 'b';
    expect(await fav()).toBe(false);
    fake().state.sessionUserId = null;
    expect(await fav()).toBe(false);
  });

  it('writes remote rows only for the current user', async () => {
    fake().state.sessionUserId = 'a';
    await saveUserState(catalogId, { isFavorite: true, myTags: [] });
    expect(fake().state.writes).toHaveLength(1);
    expect(fake().foreignWrites()).toEqual([]);
  });

  it('a recipe saved locally because the server failed stays with its author', async () => {
    fake().state.sessionUserId = 'a';
    const original = fake().supabase.from;
    fake().supabase.from = () => { throw new Error('offline'); };
    const mine = await createCustomRecipe(input);
    fake().supabase.from = original;
    expect(mine.ownerId).toBe('a');
    expect(storage.getItem(userKey('a', 'custom_recipes'))).toContain('Mi receta');
    fake().state.failReads = true;
    fake().supabase.from = () => { throw new Error('offline'); };
    expect((await listLibrary()).some((r) => r.title === 'Mi receta')).toBe(true);
    fake().state.sessionUserId = 'b';
    expect((await listLibrary()).some((r) => r.title === 'Mi receta')).toBe(false);
    fake().state.sessionUserId = null;
    expect((await listLibrary()).some((r) => r.title === 'Mi receta')).toBe(false);
  });

  it('guest recipes stay in the guest namespace, are not shown to accounts, and survive sign-out cleanup', async () => {
    const g = await createCustomRecipe(input);
    expect(g.ownerId).toBe('guest');
    fake().state.sessionUserId = 'a';
    fake().state.failReads = true;
    expect((await listLibrary()).some((r) => r.title === 'Mi receta')).toBe(false);
    clearPersonalKeys();
    fake().state.sessionUserId = null;
    expect((await listLibrary()).some((r) => r.title === 'Mi receta')).toBe(true);
  });

  it('sign-out cleanup removes the account\'s recipe keys', async () => {
    fake().state.sessionUserId = 'a';
    await saveUserState(catalogId, { isFavorite: true, myTags: [] });
    clearPersonalKeys();
    expect(storage.keys().filter((k) => k.startsWith('cs:u:'))).toEqual([]);
    expect(await fav()).toBe(false);
  });

  it('includes local fallback recipes when online and removes them via deleteOwnRecipe', async () => {
    fake().state.sessionUserId = 'a';
    const original = fake().supabase.from;
    fake().supabase.from = () => { throw new Error('offline'); };
    const localRecipe = await createCustomRecipe(input);
    fake().supabase.from = original;
    expect((await listLibrary()).some((r) => r.id === localRecipe.id)).toBe(true);
    await deleteOwnRecipe(localRecipe.id);
    expect((await listLibrary()).some((r) => r.id === localRecipe.id)).toBe(false);
  });
});

describe('legacy recipe keys', () => {
  const legacyRecipe = (id: string, ownerId: unknown) => ({ id, ownerId, title: id, source: 'custom', tags: [], myTags: [], ingredients: [], steps: [] });

  it('moves recipes to their recorded owner, drops unowned ones and the old favorites map', () => {
    storage.setItem('cycle_sync_local_custom_recipes', JSON.stringify([
      legacyRecipe('r-a', 'a'), legacyRecipe('r-g', 'guest'), legacyRecipe('r-x', undefined),
    ]));
    storage.setItem('cycle_sync_local_recipe_state', JSON.stringify({ [catalogId]: { isFavorite: true, tags: [] } }));
    migrateLegacyRecipes();
    expect(storage.getItem('cycle_sync_local_custom_recipes')).toBeNull();
    expect(storage.getItem('cycle_sync_local_recipe_state')).toBeNull();
    expect(storage.getItem(userKey('a', 'custom_recipes'))).toContain('r-a');
    expect(storage.getItem(userKey(null, 'custom_recipes'))).toContain('r-g');
    expect(storage.getItem(userKey('b', 'custom_recipes'))).toBeNull();
    expect(storage.dump()).not.toHaveProperty('cycle_sync_local_recipe_state');
    expect(JSON.stringify(storage.dump())).not.toContain('r-x');
  });

  it('the old favorites are not shown to whoever signs in', async () => {
    storage.setItem('cycle_sync_local_recipe_state', JSON.stringify({ [catalogId]: { isFavorite: true, tags: ['legacy'] } }));
    fake().state.sessionUserId = 'b';
    expect(await fav()).toBe(false);
  });

  it('corrupt legacy data is discarded without throwing', () => {
    storage.setItem('cycle_sync_local_custom_recipes', '{not json');
    expect(() => migrateLegacyRecipes()).not.toThrow();
    expect(storage.getItem('cycle_sync_local_custom_recipes')).toBeNull();
  });
});
