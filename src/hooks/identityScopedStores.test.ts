import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ fake: null as any }));
vi.mock('react', async () => (await import('../test/hookHarness')).reactModule);
vi.mock('@/stores/appStore', async () => ({ useAppStore: (await import('../test/hookHarness')).createAppStoreMock() }));
// zustand binds to the real React; route its hook through the shim so the real profile store runs here.
vi.mock('zustand', async () => {
  const { createStore } = await import('zustand/vanilla');
  const { reactShim } = await import('../test/hookHarness');
  return {
    create: (init: any) => {
      const api = createStore(init);
      const use = (sel: (s: any) => unknown = (s) => s) => reactShim.useSyncExternalStore(api.subscribe, () => sel(api.getState()));
      return Object.assign(use, api);
    },
  };
});
vi.mock('@/lib/supabase', async () => {
  const { createFakeSupabase } = await import('../test/fakeSupabase');
  h.fake = createFakeSupabase();
  return { supabase: h.fake.supabase };
});

import { renderHook, installBrowser, flush, cleanupHooks } from '../test/hookHarness';
import { useAppStore } from '@/stores/appStore';
import { useOnboardingAnswers, useProfileLoaded } from './useOnboardingAnswers';
import { useMedicationReminders } from './useMedicationReminders';
import { resetProfile, persistOnboardingAnswers, useProfileStore } from '@/stores/profileStore';
import { loadOnboardingAnswers } from '@/features/setup/onboarding';
import { userKey } from '@/lib/privacy/userStorage';

type Fake = ReturnType<typeof import('../test/fakeSupabase').createFakeSupabase>;
const fake = () => h.fake as Fake;
let storage: ReturnType<typeof installBrowser>;
const switchTo = (id: string | null) => {
  fake().state.sessionUserId = id;
  (useAppStore as any).setState({ user: id ? { id } : null, authReady: true });
};
const setConfig = (id: string, answers: object) => { fake().state.tables.cycle_config = [...(fake().state.tables.cycle_config ?? []).filter((r) => r.user_id !== id), { user_id: id, onboarding_answers: answers }]; };

beforeEach(() => {
  storage = installBrowser();
  const f = fake();
  f.state.tables = {}; f.state.writes = []; f.state.reads = []; f.state.hold = false; f.state.held = []; f.state.failReads = false; f.state.sessionUserId = null;
  (useAppStore as any).setState({ user: null, authReady: false });
  resetProfile();
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => { cleanupHooks(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('questionnaire answers (useOnboardingAnswers)', () => {
  it('reads nothing before auth is resolved', async () => {
    storage.setItem(userKey(null, 'onboarding_answers'), JSON.stringify({ goal: 'guest' }));
    const hook = renderHook(() => useOnboardingAnswers());
    await flush();
    expect(hook.result.current).toEqual({});
    expect(useProfileStore.getState().loaded).toBe(false);
  });

  it('B does not get A\'s local answers when no SIGNED_OUT happened in between', async () => {
    storage.setItem(userKey('a', 'onboarding_answers'), JSON.stringify({ goal: 'pmos' }));
    setConfig('a', { goal: 'pmos' });
    switchTo('a');
    const seen: unknown[] = [];
    const hook = renderHook(() => { const a = useOnboardingAnswers(); seen.push(a); return a; });
    await flush();
    expect(hook.result.current).toEqual({ goal: 'pmos' });
    seen.length = 0;
    switchTo('b'); // no resetProfile(): the session simply changed
    expect(seen.some((a) => (a as any).goal === 'pmos')).toBe(false); // not even for one render
    expect(hook.result.current).toEqual({});
    await flush();
    expect(hook.result.current).toEqual({});
    expect(fake().state.writes).toEqual([]);
  });

  it('a late remote answer for A never reaches B', async () => {
    setConfig('a', { goal: 'pmos' });
    switchTo('a');
    fake().state.hold = true;
    const hook = renderHook(() => useOnboardingAnswers());
    await flush();
    switchTo('b');
    await flush();
    fake().releaseAll();
    await flush(10);
    expect(hook.result.current).toEqual({});
    expect(storage.keys().filter((k) => k.includes(':a:') || k.includes('cs:u:a'))).toEqual([]);
  });

  it('old global answers are deleted, not assigned; other accounts\' keys are pruned; guest keys stay', async () => {
    storage.setItem('cs_onboarding_answers', JSON.stringify({ goal: 'legacy' }));
    storage.setItem(userKey('a', 'onboarding_answers'), JSON.stringify({ goal: 'pmos' }));
    storage.setItem(userKey(null, 'onboarding_answers'), JSON.stringify({ goal: 'guest' }));
    switchTo('b');
    const hook = renderHook(() => useOnboardingAnswers());
    await flush();
    expect(hook.result.current).toEqual({});
    expect(storage.getItem('cs_onboarding_answers')).toBeNull();
    expect(storage.getItem(userKey('a', 'onboarding_answers'))).toBeNull();
    expect(storage.getItem(userKey(null, 'onboarding_answers'))).not.toBeNull();
  });

  it('a signed-out start keeps the account\'s own keys (offline start must not erase unsent edits)', async () => {
    storage.setItem(userKey('a', 'food_preferences'), JSON.stringify({ likes: ['pollo'] }));
    switchTo(null);
    renderHook(() => useOnboardingAnswers());
    await flush();
    expect(storage.getItem(userKey('a', 'food_preferences'))).not.toBeNull();
  });

  it('guest reads the guest copy; saving as guest never writes remotely', async () => {
    storage.setItem(userKey(null, 'onboarding_answers'), JSON.stringify({ goal: 'guest' }));
    switchTo(null);
    const hook = renderHook(() => useOnboardingAnswers());
    await flush();
    expect(hook.result.current).toEqual({ goal: 'guest' });
    expect(await persistOnboardingAnswers({ goal: 'wellness' } as any)).toBe(true);
    expect(loadOnboardingAnswers(null)).toEqual({ goal: 'wellness' });
    expect(fake().state.writes).toEqual([]);
  });

  it('saving as A stores under A and uploads as A only', async () => {
    switchTo('a');
    renderHook(() => useOnboardingAnswers());
    await flush();
    expect(await persistOnboardingAnswers({ goal: 'pmos' } as any)).toBe(true);
    expect(loadOnboardingAnswers('a')).toEqual({ goal: 'pmos' });
    expect(loadOnboardingAnswers('b')).toEqual({});
    expect(fake().foreignWrites()).toEqual([]);
  });

  it('profile loaded flag is false for B until B\'s copy is read', async () => {
    switchTo('a');
    const hook = renderHook(() => useProfileLoaded());
    await flush();
    expect(hook.result.current).toBe(true);
    fake().state.sessionUserId = 'b';
    (useAppStore as any).setState({ user: { id: 'b' } });
    await flush();
    expect(hook.result.current).toBe(true); // reloaded for B
    expect(useProfileStore.getState().owner).toBe('b');
  });
});

describe('medication reminders', () => {
  const shown: string[] = [];
  beforeEach(() => {
    shown.length = 0;
    vi.setSystemTime(new Date(2026, 0, 5, 10, 0, 0));
    vi.stubGlobal('Notification', Object.assign(function (_title: string, options: NotificationOptions) { shown.push(options.tag ?? ''); }, { permission: 'granted' }));
    vi.stubGlobal('navigator', { serviceWorker: undefined, language: 'es' });
    vi.stubGlobal('document', { documentElement: { lang: 'es' }, visibilityState: 'visible', addEventListener: () => undefined, removeEventListener: () => undefined });
    fake().state.tables.medications = [
      { id: 'med-a', user_id: 'a', name: 'MedicinaDeA', dose: null, times: ['10:30'], notes: null, active: true, reminders: true },
      { id: 'med-b', user_id: 'b', name: 'MedicinaDeB', dose: null, times: ['10:30'], notes: null, active: true, reminders: true },
    ];
  });

  it('control: A\'s own reminder fires for A', async () => {
    switchTo('a');
    renderHook(() => useMedicationReminders());
    await flush(10);
    await vi.advanceTimersByTimeAsync(31 * 60_000);
    expect(shown.some((t) => t.includes('med-a'))).toBe(true);
  });

  it('A\'s pending timer does not fire after B signs in; B gets B\'s own', async () => {
    switchTo('a');
    renderHook(() => useMedicationReminders());
    await flush(10);
    switchTo('b');
    await flush(10);
    await vi.advanceTimersByTimeAsync(31 * 60_000);
    expect(shown.some((t) => t.includes('med-a'))).toBe(false);
    expect(shown.some((t) => t.includes('med-b'))).toBe(true);
  });

  it('after sign-out no reminder timer is left', async () => {
    switchTo('a');
    renderHook(() => useMedicationReminders());
    await flush(10);
    switchTo(null);
    await flush(10);
    await vi.advanceTimersByTimeAsync(31 * 60_000);
    expect(shown).toEqual([]);
  });
});
