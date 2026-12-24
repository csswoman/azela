import { IN_APP_ARTICLES } from '@/data/articlesData';
import type { ArticleAudience, ArticleCategory, InAppArticle } from '@/types/articles';

export type ArticleLang = 'es' | 'en';
export type AudienceFilter = ArticleAudience;
export type PathKey = 'pmos' | 'regular';

export interface ArticleGroup {
  es: string;
  en: string;
  ids: string[];
}

export const ARTICLE_CATEGORIES: ArticleCategory[] = ['training', 'nutrition', 'pmos', 'recovery', 'tracking'];

/** Reading order inside each topic. Articles missing here still show, at the end of their topic. */
export const ARTICLE_GROUPS: Record<ArticleCategory, ArticleGroup[]> = {
  training: [
    {
      es: 'Entrenar con tu ciclo',
      en: 'Train with your cycle',
      ids: [
        'ciclo-y-entrenamiento',
        'mapa-cuatro-fases',
        'menstruacion-entrenar-segun-sientes',
        'fase-folicular-rendimiento',
        'ovulacion-rendimiento-cuidado',
        'fase-lutea-progresar',
        'flexibilidad-movilidad-ciclo',
      ],
    },
    {
      es: 'Fuerza',
      en: 'Strength',
      ids: [
        'entrenamiento-fuerza-fisiologia-femenina',
        'la-masa-muscular-importa-pmos',
        'arma-tu-semana-de-entrenamiento',
        'programacion-fuerza-intensidad-objetivos',
        'sobrecarga-progresiva-ciclo',
        'tipos-de-ejercicio-libres-maquinas',
        'prioriza-tus-grupos-musculares',
        'anatomia-femenina-entrenamiento-seguro',
      ],
    },
    {
      es: 'Cardio',
      en: 'Cardio',
      ids: [
        'recomendaciones-actividad-fisica-oms',
        'cardio-y-perdida-de-grasa-pmos',
        'metodos-entrenamiento-aerobico',
        'zonas-frecuencia-cardiaca-karvonen',
        'ambiente-optimo-oxidar-grasa',
      ],
    },
    {
      es: 'Anticonceptivos, embarazo y lactancia',
      en: 'Contraception, pregnancy and breastfeeding',
      ids: [
        'anticonceptivos-hormonales-entrenamiento',
        'ejercicio-embarazo-lactancia',
      ],
    },
  ],
  nutrition: [
    {
      es: 'Comer con tu ciclo',
      en: 'Eat with your cycle',
      ids: [
        'alimentacion-fase-lutea',
        'alimentacion-fase-folicular',
        'sensibilidad-insulina-ciclo',
        'grasas-balance-calorico-salud-hormonal',
      ],
    },
    {
      es: 'Entender tu plato',
      en: 'Understand your plate',
      ids: [
        'macronutrientes-y-fibra-basico',
        'fibra-guia-completa',
        'densidad-calorica-comer-mas-con-menos-calorias',
      ],
    },
    {
      es: 'Calorías y macros',
      en: 'Calories and macros',
      ids: [
        'calcula-tu-gasto-energetico',
        'gasto-energetico-total-como-estimarlo',
        'division-de-macronutrientes-paso-a-paso',
        'superavit-o-deficit-calorico-como-ajustarlo',
      ],
    },
    {
      es: 'Perder grasa sin perder músculo',
      en: 'Lose fat, keep muscle',
      ids: [
        'perder-grasa-no-es-perder-peso',
        'perder-grasa-cuidando-tu-musculo',
        'alimentacion-composicion-corporal-pmos',
      ],
    },
    {
      es: 'Suplementos',
      en: 'Supplements',
      ids: [
        'suplementos-guia-por-nivel-de-evidencia',
        'suplementacion-evidencia-mujeres',
      ],
    },
  ],
  pmos: [
    {
      es: 'Entender el SOMP',
      en: 'Understand PMOS',
      ids: [
        'resistencia-insulina-motor-sop',
        'criterios-rotterdam-diagnostico-sop',
        'pmos-opciones-de-tratamiento',
        'faq-ciclo-entrenamiento-pmos',
      ],
    },
    {
      es: 'Vivir con SOMP',
      en: 'Live with PMOS',
      ids: [
        'salud-mental-ansiedad-y-sop',
        'monitoreo-ovulacion-sop-regla-90-dias',
        'fertilidad-embarazo-y-sop-mitos-realidades',
        'pmos-que-cambia-seguimiento',
      ],
    },
    {
      es: 'Tu cuerpo y tus metas',
      en: 'Your body and your goals',
      ids: [
        'composicion-corporal-mas-que-el-peso',
        'pmos-objetivos-composicion-corporal',
        'progreso-mas-alla-del-espejo-pmos',
      ],
    },
  ],
  recovery: [
    {
      es: 'Descansar mejor',
      en: 'Rest better',
      ids: [
        'sueno-recuperacion-ciclo',
        'estres-entrenamiento-ciclo',
        'ardor-agujetas-y-lactato',
      ],
    },
    {
      es: 'Días difíciles y cambios',
      en: 'Hard days and changes',
      ids: [
        'sindrome-premenstrual-dias-dificiles',
        'hidratacion-retencion-liquidos',
        'menopausia-hueso-corazon',
        'cuando-el-peso-se-estanca-pmos',
      ],
    },
  ],
  tracking: [
    {
      es: 'Conocer tu ciclo',
      en: 'Know your cycle',
      ids: [
        'fases-del-ciclo-guia-completa',
        'tu-propio-patron-tres-ciclos',
        'cuando-el-ciclo-se-altera',
        'ciclos-irregulares-sintomas',
        'convertir-ciclo-datos-utiles',
      ],
    },
    {
      es: 'Peso y medidas',
      en: 'Weight and measurements',
      ids: [
        'por-que-mi-peso-fluctua-pmos',
        'como-medir-tu-progreso-pmos',
        'distribucion-grasa-femenina',
        'grasa-corporal-ciclo-menstrual',
      ],
    },
  ],
};

export const READING_PATHS: Record<PathKey, ArticleGroup> = {
  pmos: {
    es: 'Entiende tu ciclo con SOMP',
    en: 'Understand your cycle with PMOS',
    ids: ['fases-del-ciclo-guia-completa', 'mapa-cuatro-fases', 'resistencia-insulina-motor-sop', 'la-masa-muscular-importa-pmos'],
  },
  regular: {
    es: 'Entrena a favor de tu ciclo',
    en: 'Train with your cycle',
    ids: ['mapa-cuatro-fases', 'ciclo-y-entrenamiento', 'fase-folicular-rendimiento', 'fase-lutea-progresar'],
  },
};

const byId = new Map(IN_APP_ARTICLES.map((a) => [a.id, a]));

export const articlesByIds = (ids: readonly string[]): InAppArticle[] =>
  ids.map((id) => byId.get(id)).filter((a): a is InAppArticle => !!a);

/** Every article, by topic and in the reading order of its groups. */
export const ORDERED_ARTICLES: InAppArticle[] = ARTICLE_CATEGORIES.flatMap((category) => {
  const ids = ARTICLE_GROUPS[category].flatMap((g) => g.ids);
  return [
    ...articlesByIds(ids),
    ...IN_APP_ARTICLES.filter((a) => a.category === category && !ids.includes(a.id)),
  ];
});

/** Regular cycle hides the PMOS-only articles; PMOS keeps everything and puts its own first. */
export function forAudience(articles: InAppArticle[], audience: AudienceFilter): InAppArticle[] {
  if (audience === 'regular') return articles.filter((a) => a.targetAudience !== 'pmos');
  if (audience === 'pmos') {
    return [...articles.filter((a) => a.targetAudience === 'pmos'), ...articles.filter((a) => a.targetAudience !== 'pmos')];
  }
  return articles;
}

/** The groups of a topic that still have articles in `articles`; ungrouped ones go last, without a title. */
export function groupArticles(articles: InAppArticle[], category: ArticleCategory) {
  const own = articles.filter((a) => a.category === category);
  const groups: { title: ArticleGroup | null; articles: InAppArticle[] }[] = ARTICLE_GROUPS[category].map((g) => ({
    title: g,
    articles: own.filter((a) => g.ids.includes(a.id)),
  }));
  const known = new Set(ARTICLE_GROUPS[category].flatMap((g) => g.ids));
  groups.push({ title: null, articles: own.filter((a) => !known.has(a.id)) });
  return groups.filter((g) => g.articles.length > 0);
}

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/-/g, ' ').trim();

const FIELD_SCORES = [8, 5, 3, 1];
const BODY_FIELD = 3;
/** With at least this many good matches, articles that only mention the words in passing are left out. */
const ENOUGH_RESULTS = 5;

const indexes = new Map<string, string[]>();
function searchFields(a: InAppArticle, lang: ArticleLang): string[] {
  const key = `${lang}:${a.id}`;
  let fields = indexes.get(key);
  if (!fields) {
    const c = a[lang];
    fields = [
      c.title,
      a.tags.join(' '),
      `${c.summary} ${c.keyTakeaway}`,
      [c.regularCycleTips, c.pmosTips, ...c.fullText].join(' '),
    ].map(normalize);
    indexes.set(key, fields);
  }
  return fields;
}

/** Best matches first. Ignores accents and case, and every word has to appear. */
export function searchInAppArticles(articles: InAppArticle[], query: string, lang: ArticleLang): InAppArticle[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return articles;
  const hits: { article: InAppArticle; score: number; bodyOnly: boolean }[] = [];
  for (const article of articles) {
    const found = words.map((w) => searchFields(article, lang).findIndex((f) => f.includes(w)));
    if (found.includes(-1)) continue;
    hits.push({
      article,
      score: found.reduce((sum, i) => sum + FIELD_SCORES[i], 0),
      bodyOnly: found.includes(BODY_FIELD),
    });
  }
  hits.sort((a, b) => b.score - a.score);
  const strong = hits.filter((x) => !x.bodyOnly);
  return (strong.length >= ENOUGH_RESULTS ? strong : hits).map((x) => x.article);
}

/** Previous and next: along the reading path if the article is on it, otherwise inside its topic. */
export function articleNeighbors(article: InAppArticle, path: PathKey, audience: AudienceFilter) {
  const onPath = READING_PATHS[path].ids.includes(article.id);
  const list = onPath
    ? articlesByIds(READING_PATHS[path].ids)
    : ORDERED_ARTICLES.filter(
        (a) => a.category === article.category && (audience !== 'regular' || a.targetAudience !== 'pmos' || a.id === article.id),
      );
  const i = list.findIndex((a) => a.id === article.id);
  return { onPath, previous: list[i - 1] ?? null, next: list[i + 1] ?? null };
}
