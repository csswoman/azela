'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readUserJson, removeLegacyGlobalKeys, writeUserJson } from '@/lib/privacy/userStorage';
import { SYMPTOM_KEYS, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { useAppStore } from '@/stores/appStore';

const STORAGE_NAME = 'configured_symptoms';
const DEFAULT_SYMPTOMS = ['acne', 'bloating', 'cravings', 'fatigue', 'hair_loss', 'hirsutism', 'mood_swings', 'headache'];

/** Symptoms the user wants in their daily routine, kept on this device under the account's own key. */
export function useConfiguredSymptoms(): [string[], (next: string[]) => void] {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [configured, setConfiguredState] = useState<string[]>(DEFAULT_SYMPTOMS);
  // Account whose list is on screen; a call from a stale closure of another account is ignored.
  const live = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    removeLegacyGlobalKeys();
    const parsed = readUserJson(userId, STORAGE_NAME);
    setConfiguredState(
      Array.isArray(parsed) && parsed.length > 0 ? parsed.filter((s): s is string => typeof s === 'string' && SYMPTOM_KEYS.includes(s as SymptomKey)) : DEFAULT_SYMPTOMS,
    );
    return () => { live.current = undefined; };
  }, [authReady, userId]);

  const setConfigured = useCallback((next: string[]) => {
    if (!authReady || live.current !== userId) return;
    setConfiguredState(next);
    writeUserJson(userId, STORAGE_NAME, next);
  }, [authReady, userId]);
  return [configured, setConfigured];
}
