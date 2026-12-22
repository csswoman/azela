/** Legacy user_metadata key holding the ISO date the user accepted sending data to the AI provider. */
export const AI_CONSENT_KEY = 'ai_consent_at';

/** Granular per-scope consent map stored in user_metadata. */
export const AI_CONSENTS_KEY = 'ai_consents';

export const AI_CONSENT_SCOPES = ['food', 'labs', 'media', 'chat', 'wellbeing'] as const;
export type AiConsentScope = (typeof AI_CONSENT_SCOPES)[number];
export type AiConsentState = Record<AiConsentScope, boolean>;

export const AI_CONSENT_SCOPE_META: Record<
  AiConsentScope,
  { icon: string; es: { title: string; desc: string }; en: { title: string; desc: string } }
> = {
  food: {
    icon: 'restaurant',
    es: {
      title: 'Comidas, recibos y cocina',
      desc: 'Analizar fotos o descripciones de platos, recibos de compra o fotos del refri (no se guardan por defecto), crear recetas y planificar menús.',
    },
    en: {
      title: 'Meals, receipts and kitchen',
      desc: 'Analyze meal photos or descriptions, grocery receipts or fridge photos (not stored by default), create recipes and plan menus.',
    },
  },
  labs: {
    icon: 'science',
    es: {
      title: 'Lectura de análisis',
      desc: 'Extraer valores de fotos o PDFs de tus resultados de laboratorio.',
    },
    en: {
      title: 'Lab reading',
      desc: 'Extract values from photos or PDFs of your lab results.',
    },
  },
  media: {
    icon: 'photo_camera',
    es: {
      title: 'Fotos y videos en el asistente',
      desc: 'Analizar imágenes o videos cortos que subas en las pestañas Imagen y Video.',
    },
    en: {
      title: 'Assistant photos and videos',
      desc: 'Analyze images or short clips you upload in the Image and Video tabs.',
    },
  },
  chat: {
    icon: 'chat_circle_dots',
    es: {
      title: 'Chat con el asistente',
      desc: 'Responder tus mensajes y usar las categorías de salud física que adjuntes en cada charla.',
    },
    en: {
      title: 'Assistant chat',
      desc: 'Answer your messages and use any physical health categories you attach per chat.',
    },
  },
  wellbeing: {
    icon: 'psychology',
    es: {
      title: 'Salud mental y ánimo en el chat',
      desc: 'Leer tu estado de ánimo y cuestionarios de bienestar (PHQ-2, GAD-2) cuando los adjuntes.',
    },
    en: {
      title: 'Mental health & mood in chat',
      desc: 'Read your mood logs and wellbeing questionnaires (PHQ-2, GAD-2) when attached.',
    },
  },
};

export function normalizeConsentScopes(scopes?: AiConsentScope | AiConsentScope[]): AiConsentScope[] {
  const list = scopes === undefined ? ['chat' as AiConsentScope] : Array.isArray(scopes) ? scopes : [scopes];
  const valid = new Set<string>(AI_CONSENT_SCOPES);
  return AI_CONSENT_SCOPES.filter((s) => list.includes(s) && valid.has(s));
}

export function getAiConsentState(meta?: Record<string, unknown> | null): AiConsentState {
  const rawMap = meta?.[AI_CONSENTS_KEY];
  if (rawMap && typeof rawMap === 'object' && !Array.isArray(rawMap)) {
    const rec = rawMap as Record<string, unknown>;
    return {
      food: Boolean(rec.food),
      labs: Boolean(rec.labs),
      media: Boolean(rec.media),
      chat: Boolean(rec.chat),
      wellbeing: Boolean(rec.wellbeing),
    };
  }
  const legacy = Boolean(meta?.[AI_CONSENT_KEY]);
  return {
    food: legacy,
    labs: legacy,
    media: legacy,
    chat: legacy,
    wellbeing: legacy,
  };
}

export function hasAiScopeConsent(meta: Record<string, unknown> | undefined | null, scope: AiConsentScope): boolean {
  return getAiConsentState(meta)[scope];
}

export function hasAnyAiConsent(meta: Record<string, unknown> | undefined | null): boolean {
  const state = getAiConsentState(meta);
  return AI_CONSENT_SCOPES.some((s) => state[s]);
}

export function missingAiConsentScopes(
  meta: Record<string, unknown> | undefined | null,
  required?: AiConsentScope | AiConsentScope[],
): AiConsentScope[] {
  const state = getAiConsentState(meta);
  return normalizeConsentScopes(required).filter((s) => !state[s]);
}

export function buildConsentMetadataPatch(
  currentMeta: Record<string, unknown> | undefined | null,
  updates: Partial<Record<AiConsentScope, boolean>>,
  nowIso = new Date().toISOString(),
): Record<string, unknown> {
  const prevState = getAiConsentState(currentMeta);
  const rawPrev = currentMeta?.[AI_CONSENTS_KEY];
  const prevMap = rawPrev && typeof rawPrev === 'object' && !Array.isArray(rawPrev)
    ? (rawPrev as Record<string, unknown>)
    : {};
  const legacyTs = typeof currentMeta?.[AI_CONSENT_KEY] === 'string' ? (currentMeta[AI_CONSENT_KEY] as string) : null;

  const nextMap: Record<AiConsentScope, string | null> = {
    food: null,
    labs: null,
    media: null,
    chat: null,
    wellbeing: null,
  };

  for (const scope of AI_CONSENT_SCOPES) {
    const enabled = scope in updates ? Boolean(updates[scope]) : prevState[scope];
    if (enabled) {
      const existing = typeof prevMap[scope] === 'string' ? (prevMap[scope] as string) : legacyTs;
      nextMap[scope] = existing || nowIso;
    } else {
      nextMap[scope] = null;
    }
  }

  const anyActive = AI_CONSENT_SCOPES.some((s) => nextMap[s] !== null);
  return {
    [AI_CONSENTS_KEY]: nextMap,
    [AI_CONSENT_KEY]: anyActive ? (legacyTs || nowIso) : null,
  };
}
