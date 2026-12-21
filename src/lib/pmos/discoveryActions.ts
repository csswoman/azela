import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

export interface DiscoveryState {
  saved?: boolean;
  dismissed?: boolean;
  contextNote?: string;
  updatedAt?: string;
}

export type DiscoveryStateMap = Record<string, DiscoveryState>;

const STORAGE_KEY = 'discovery_actions';

export function sanitizeDiscoveryStateMap(raw: unknown): DiscoveryStateMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: DiscoveryStateMap = {};
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const o = val as Record<string, unknown>;
    out[id] = {
      saved: typeof o.saved === 'boolean' ? o.saved : undefined,
      dismissed: typeof o.dismissed === 'boolean' ? o.dismissed : undefined,
      contextNote: typeof o.contextNote === 'string' ? o.contextNote.slice(0, 280) : undefined,
      updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
    };
  }
  return out;
}

export function readDiscoveryStates(userId: string | null): DiscoveryStateMap {
  return sanitizeDiscoveryStateMap(readUserJson(userId, STORAGE_KEY));
}

export function updateDiscoveryState(
  userId: string | null,
  insightId: string,
  patch: Partial<DiscoveryState>,
): DiscoveryStateMap {
  const current = readDiscoveryStates(userId);
  const next: DiscoveryStateMap = {
    ...current,
    [insightId]: {
      ...current[insightId],
      ...patch,
      updatedAt: new Date().toISOString(),
    },
  };
  writeUserJson(userId, STORAGE_KEY, next);
  return next;
}

export function insightSourceMeta(insightId: string, lang: 'es' | 'en'): { source: string; category: string; limit: string } {
  const es = lang === 'es';
  if (insightId.startsWith('cycle-')) {
    return {
      category: es ? 'Cambio reciente' : 'Recent change',
      source: es ? 'Fechas de regla y medicación' : 'Period dates & medications',
      limit: es ? 'Basado en tus ciclos registrados; otros factores pueden influir.' : 'Based on logged cycles; other factors may also apply.',
    };
  }
  if (insightId.startsWith('glucose')) {
    return {
      category: es ? 'Coincidencia' : 'Overlap',
      source: es ? 'Glucosa en ayunas y medicación' : 'Fasting glucose & medications',
      limit: es ? 'Compara promedios propios; manda el criterio de tu médica.' : 'Compares your own averages; your clinician guides decisions.',
    };
  }
  if (insightId.startsWith('sleep') || insightId.startsWith('workout') || insightId.startsWith('steps')) {
    return {
      category: es ? 'Patrón recurrente' : 'Recurring pattern',
      source: es ? 'Diario, sueño y actividad' : 'Daily log, sleep & activity',
      limit: es ? 'Observación de coincidencia, no prueba de causa y efecto.' : 'Temporal overlap observation, not proof of causality.',
    };
  }
  return {
    category: es ? 'Tema para consulta' : 'Topic for visit',
    source: es ? 'Registros de síntomas y hábitos' : 'Symptom & habit logs',
    limit: es ? 'Depende de los días evaluados y puede cambiar con más registros.' : 'Depends on evaluated days and may shift with more entries.',
  };
}
