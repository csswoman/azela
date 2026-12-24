import type { SuggestedQuestion } from './suggestedQuestions';

/** Topics a suggested question is about, as ids of CONCERN_OPTIONS. */
const TOPICS_BY_ID: Record<string, string[]> = {
  'heavy-after-gap': ['irregular_cycle'],
  'heavy-bleeding': ['irregular_cycle', 'pain'],
  'period-gap': ['irregular_cycle'],
  exclusions: ['labs'],
  'screen-glucose': ['glucose', 'labs'],
  'screen-lipids': ['labs'],
  'screen-blood_pressure': ['labs'],
  'screen-vitamin_b12': ['medication', 'labs'],
  homa: ['glucose', 'labs'],
  fai: ['acne', 'hirsutism', 'labs'],
  fg: ['hirsutism'],
  'no-ovulation': ['irregular_cycle', 'fertility'],
};
const TOPICS_BY_PREFIX: [string, string[]][] = [
  ['side-effects-', ['medication']],
  ['checkpoint-', ['medication']],
  ['adh-', ['medication']],
];

export function questionTopics(id: string): string[] {
  return TOPICS_BY_ID[id] ?? TOPICS_BY_PREFIX.find(([prefix]) => id.startsWith(prefix))?.[1] ?? [];
}

/** General ideas for everyone who sees the PMOS tools. `sameAs` is the question from her data that replaces it. */
export const QUESTION_IDEAS: (SuggestedQuestion & { topics: string[]; sameAs?: string })[] = [
  { id: 'idea-insulin', topics: ['glucose', 'labs'], es: '¿Mis análisis muestran resistencia a la insulina?', en: 'Do my labs show insulin resistance?' },
  { id: 'idea-checks', topics: ['labs', 'glucose'], es: '¿Cada cuánto reviso glucosa, lípidos y presión?', en: 'How often should I check glucose, lipids and blood pressure?' },
  { id: 'idea-lining', sameAs: 'period-gap', topics: ['irregular_cycle'], es: '¿Necesito algo para proteger mi endometrio si paso meses sin regla?', en: 'Do I need anything to protect my uterine lining if I go months without a period?' },
  { id: 'idea-b12', sameAs: 'screen-vitamin_b12', topics: ['medication'], es: '¿Debería revisar mi vitamina B12 por la metformina?', en: 'Should I check my vitamin B12 because of metformin?' },
  { id: 'idea-skin', topics: ['acne', 'hirsutism'], es: '¿Qué opciones tengo para el acné o el vello además de lo que tomo?', en: 'What options do I have for acne or hair growth besides what I take?' },
];

export interface VisitSuggestion { id: string; text: string; topics: string[]; fromData: boolean }

/** Suggestions from her data first, then general ideas, without the questions she already has. */
export function visitSuggestions(fromData: SuggestedQuestion[], lang: 'es' | 'en', existing: string[]): VisitSuggestion[] {
  const all = [
    ...fromData.map((q) => ({ id: q.id, text: q[lang], topics: questionTopics(q.id), fromData: true })),
    ...QUESTION_IDEAS.filter((q) => !fromData.some((d) => d.id === q.sameAs)).map((q) => ({ id: q.id, text: q[lang], topics: q.topics, fromData: false })),
  ];
  return all.filter((s, i) => !existing.includes(s.text) && all.findIndex((o) => o.text === s.text) === i);
}

/** What to show first: the chosen topics, or what comes from her data when she has chosen none. */
export function pickSuggestions(all: VisitSuggestion[], topics: string[]): VisitSuggestion[] {
  return topics.length ? all.filter((s) => s.topics.some((t) => topics.includes(t))) : all.filter((s) => s.fromData);
}
