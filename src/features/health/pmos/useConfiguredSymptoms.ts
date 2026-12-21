'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readUserJson, removeLegacyGlobalKeys, writeUserJson } from '@/lib/privacy/userStorage';
import { SYMPTOM_KEYS, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import {
  sanitizeDetailsByDate,
  sanitizeFocusConfig,
  type SymptomDayDetail,
  type SymptomDetailsByDate,
  type SymptomFocusConfig,
} from '@/lib/pmos/symptomTracking';
import { useAppStore } from '@/stores/appStore';

const STORAGE_NAME = 'configured_symptoms';
const FOCUS_STORAGE_NAME = 'tracked_symptom_focus';
const DETAILS_STORAGE_NAME = 'symptom_day_details';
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

/** Symptoms the user explicitly chooses to monitor for the coming weeks (account-scoped on device). */
export function useSymptomFocus(): [SymptomFocusConfig | null, (next: SymptomFocusConfig | null) => void] {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [focus, setFocusState] = useState<SymptomFocusConfig | null>(null);
  const live = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    const parsed = sanitizeFocusConfig(readUserJson(userId, FOCUS_STORAGE_NAME));
    setFocusState(parsed && parsed.keys.length > 0 ? parsed : null);
    return () => { live.current = undefined; };
  }, [authReady, userId]);

  const setFocus = useCallback((next: SymptomFocusConfig | null) => {
    if (!authReady || live.current !== userId) return;
    const clean = next && next.keys.length > 0 ? next : null;
    setFocusState(clean);
    writeUserJson(userId, FOCUS_STORAGE_NAME, clean);
  }, [authReady, userId]);

  return [focus, setFocus];
}

/**
 * Per-date evolution status (resolved/improved/same/worsened) and daily-life interference (0..3),
 * stored under the account's own key so symptom_scores stays strictly 0..3 for the DB constraint.
 */
export function useSymptomDetails() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [details, setDetails] = useState<SymptomDetailsByDate>({});
  const live = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!authReady) return;
    live.current = userId;
    setDetails(sanitizeDetailsByDate(readUserJson(userId, DETAILS_STORAGE_NAME)));
    return () => { live.current = undefined; };
  }, [authReady, userId]);

  const updateDetail = useCallback((date: string, key: SymptomKey, patch: Partial<SymptomDayDetail> | null) => {
    if (!authReady || live.current !== userId) return;
    setDetails((prev) => {
      const day = { ...(prev[date] ?? {}) };
      if (patch === null) {
        delete day[key];
      } else {
        const merged: SymptomDayDetail = { ...(day[key] ?? {}), ...patch };
        if (merged.status === undefined && merged.interference === undefined) {
          delete day[key];
        } else {
          day[key] = merged;
        }
      }
      const next: SymptomDetailsByDate = { ...prev };
      if (Object.keys(day).length === 0) {
        delete next[date];
      } else {
        next[date] = day;
      }
      writeUserJson(userId, DETAILS_STORAGE_NAME, next);
      return next;
    });
  }, [authReady, userId]);

  const detailsFor = useCallback(
    (date: string): Partial<Record<SymptomKey, SymptomDayDetail>> => details[date] ?? {},
    [details],
  );

  return { details, detailsFor, updateDetail };
}
