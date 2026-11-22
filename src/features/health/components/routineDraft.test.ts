import { describe, it, expect, beforeEach } from 'vitest';
import { installBrowser } from '../../../test/hookHarness';
import { readRoutineDraft, writeRoutineDraft } from './routineDraft';
import { clearPersonalKeys, removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';

let storage: ReturnType<typeof installBrowser>;
beforeEach(() => { storage = installBrowser(); });

describe('routine draft', () => {
  it('A\'s draft is invisible to B and to the guest', () => {
    writeRoutineDraft('a', { name: 'Pierna A', selected: [] });
    expect(readRoutineDraft('a')?.name).toBe('Pierna A');
    expect(readRoutineDraft('b')).toBeNull();
    expect(readRoutineDraft(null)).toBeNull();
  });

  it('null removes only that account\'s draft', () => {
    writeRoutineDraft('a', { name: 'A' });
    writeRoutineDraft('b', { name: 'B' });
    writeRoutineDraft('a', null);
    expect(readRoutineDraft('a')).toBeNull();
    expect(readRoutineDraft('b')?.name).toBe('B');
  });

  it('sign-out cleanup removes account drafts but keeps the guest draft', () => {
    writeRoutineDraft('a', { name: 'A' });
    writeRoutineDraft(null, { name: 'Guest' });
    clearPersonalKeys();
    expect(readRoutineDraft('a')).toBeNull();
    expect(readRoutineDraft(null)?.name).toBe('Guest');
  });

  it('the old global draft is deleted, not given to whoever signs in', () => {
    storage.setItem('cyclesync.routineBuilder.draft.v1', JSON.stringify({ name: 'legacy' }));
    removeLegacyGlobalKeys();
    expect(storage.getItem('cyclesync.routineBuilder.draft.v1')).toBeNull();
    expect(readRoutineDraft('b')).toBeNull();
  });

  it('non-object stored values read as no draft', () => {
    storage.setItem('cs:u:a:routine_builder_draft', '[1,2]');
    expect(readRoutineDraft('a')).toBeNull();
  });
});
