import { describe, expect, it } from 'vitest';
import { IN_APP_ARTICLES } from '@/data/articlesData';
import {
  ARTICLE_CATEGORIES, ARTICLE_GROUPS, ORDERED_ARTICLES, READING_PATHS,
  articleNeighbors, articlesByIds, forAudience, groupArticles, searchInAppArticles,
} from './library';
import { parseArticleBody } from './body';

const get = (id: string) => articlesByIds([id])[0];

describe('article groups', () => {
  it('place every article once, in its own topic', () => {
    const placed = ARTICLE_CATEGORIES.flatMap((c) => ARTICLE_GROUPS[c].flatMap((g) => g.ids.map((id) => `${c}:${id}`)));
    expect(placed.sort()).toEqual(IN_APP_ARTICLES.map((a) => `${a.category}:${a.id}`).sort());
    expect(ORDERED_ARTICLES).toHaveLength(IN_APP_ARTICLES.length);
  });

  it('keep an article that belongs to no group', () => {
    const extra = { ...IN_APP_ARTICLES[0], id: 'nuevo' };
    const groups = groupArticles([...ORDERED_ARTICLES, extra], extra.category);
    expect(groups.at(-1)).toEqual({ title: null, articles: [extra] });
  });

  it('have reading paths made of existing articles', () => {
    for (const path of Object.values(READING_PATHS)) expect(articlesByIds(path.ids)).toHaveLength(path.ids.length);
  });
});

describe('forAudience', () => {
  it('puts PMOS articles first for PMOS and leaves them out for a regular cycle', () => {
    const pmos = forAudience(ORDERED_ARTICLES, 'pmos');
    const first = pmos.findIndex((a) => a.targetAudience !== 'pmos');
    expect(pmos).toHaveLength(ORDERED_ARTICLES.length);
    expect(first).toBeGreaterThan(0);
    expect(pmos.slice(first).some((a) => a.targetAudience === 'pmos')).toBe(false);
    expect(forAudience(ORDERED_ARTICLES, 'regular').some((a) => a.targetAudience === 'pmos')).toBe(false);
  });
});

describe('searchInAppArticles', () => {
  const ids = (q: string) => searchInAppArticles(ORDERED_ARTICLES, q, 'es').map((a) => a.id);

  it('ignores accents and ranks title matches first', () => {
    expect(ids('sueno')).toEqual(ids('Sueño'));
    expect(ids('sueno')[0]).toBe('sueno-recuperacion-ciclo');
  });

  it('needs every word and returns nothing for unknown ones', () => {
    expect(ids('antojos insulina').length).toBeLessThan(ids('insulina').length);
    expect(ids('xyzxyz')).toEqual([]);
    expect(ids('  ')).toHaveLength(ORDERED_ARTICLES.length);
  });
});

describe('articleNeighbors', () => {
  it('follows the path when the article is on it', () => {
    const n = articleNeighbors(get('mapa-cuatro-fases'), 'pmos', 'all');
    expect([n.onPath, n.previous?.id, n.next?.id]).toEqual([true, 'fases-del-ciclo-guia-completa', 'resistencia-insulina-motor-sop']);
  });

  it('stays in the topic otherwise, without PMOS articles for a regular cycle', () => {
    const n = articleNeighbors(get('entrenamiento-fuerza-fisiologia-femenina'), 'pmos', 'regular');
    expect(n.onPath).toBe(false);
    expect(n.next?.category).toBe('training');
    expect(n.next?.targetAudience).not.toBe('pmos');
  });
});

describe('parseArticleBody', () => {
  const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  it('keeps every word of every article, in order', () => {
    for (const a of IN_APP_ARTICLES) {
      for (const lang of ['es', 'en'] as const) {
        const shown = parseArticleBody(a[lang].fullText)
          .map((b) => `${b.step ?? ''}${b.heading ?? ''}${b.paragraphs.join('')}`).join('');
        expect(letters(shown), `${a.id} ${lang}`).toBe(letters(a[lang].fullText.join('')));
      }
    }
  });

  it('turns numbered runs into steps', () => {
    const blocks = parseArticleBody(['Formas de progresar: 1) Más peso. 2) Más series.', 'Descargas: cada 4 semanas.']);
    expect(blocks).toEqual([
      { heading: 'Formas de progresar', step: undefined, paragraphs: [] },
      { step: 1, paragraphs: ['Más peso.'] },
      { step: 2, paragraphs: ['Más series.'] },
      { heading: 'Descargas', step: undefined, paragraphs: ['Cada 4 semanas.'] },
    ]);
  });
});
