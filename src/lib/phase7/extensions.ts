import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

/**
 * Optional Phase 7 extension flags, stored per account.
 * Turning an extension off hides its UI while preserving all saved history
 * and leaving the basic daily/cycle logging untouched.
 */
export interface Phase7Extensions {
  menstrualProducts: boolean;
  perimenopause: boolean;
  gardenRecognitions: boolean;
}

export const DEFAULT_PHASE7_EXTENSIONS: Phase7Extensions = {
  menstrualProducts: false,
  perimenopause: false,
  gardenRecognitions: true,
};

const STORAGE_KEY = 'phase7_extensions_v1';

export function parsePhase7Extensions(raw: unknown): Phase7Extensions {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    menstrualProducts: o.menstrualProducts === true,
    perimenopause: o.perimenopause === true,
    gardenRecognitions: o.gardenRecognitions !== false,
  };
}

export function readPhase7Extensions(userId: string | null | undefined): Phase7Extensions {
  return parsePhase7Extensions(readUserJson(userId ?? null, STORAGE_KEY));
}

export function savePhase7Extensions(
  userId: string | null | undefined,
  patch: Partial<Phase7Extensions>,
): Phase7Extensions {
  const next = parsePhase7Extensions({ ...readPhase7Extensions(userId), ...patch });
  writeUserJson(userId ?? null, STORAGE_KEY, next);
  return next;
}
