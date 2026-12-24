import { describe, expect, it } from 'vitest';
import { parseProduct } from './skincare';
import { photoPair, timelineMoments, timelinePositions, togglePick, type PhotoRef } from './changes';

const product = (id: string, entry_date: string | null) => parseProduct({ id, title: id, category: 'cleanser', entry_date });
const photo = (id: string, date: string, area: PhotoRef['area'] = 'face', view: PhotoRef['view'] = 'front'): PhotoRef => ({ id, date, area, view });

describe('timelineMoments', () => {
  it('joins products and photos of the same day, oldest first, and skips undated products', () => {
    const days = timelineMoments(
      [product('b', '2026-12-10'), product('a', '2026-12-01'), product('x', null)],
      [photo('f', '2026-12-10')],
    );
    expect(days.map((d) => d.date)).toEqual(['2026-12-01', '2026-12-10']);
    expect(days[1].products.map((p) => p.id)).toEqual(['b']);
    expect(days[1].photos.map((p) => p.id)).toEqual(['f']);
  });
});

describe('timelinePositions', () => {
  it('centers a single moment', () => {
    expect(timelinePositions(['2026-12-01'], '2026-12-24', 400)).toEqual([200]);
  });
  it('keeps close dates apart and inside the edges', () => {
    const x = timelinePositions(['2026-01-01', '2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-24', 600);
    expect(x[0]).toBeGreaterThanOrEqual(32);
    expect(x[3]).toBeLessThanOrEqual(568);
    for (let i = 1; i < x.length; i++) expect(x[i] - x[i - 1]).toBeGreaterThanOrEqual(72);
  });
  it('squeezes the gap when there is no room', () => {
    const x = timelinePositions(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-24', 160);
    expect(x[1] - x[0]).toBeGreaterThan(0);
    expect(x[2]).toBeLessThanOrEqual(128);
  });
});

describe('photoPair', () => {
  const photos = [photo('back', '2026-12-05', 'back', 'back'), photo('new', '2026-12-20'), photo('old', '2026-12-01'), photo('mid', '2026-12-10')];
  it('pairs the newest photo with the oldest of the same area and angle', () => {
    expect(photoPair(photos).map((p) => p.id)).toEqual(['old', 'new']);
  });
  it('honours the pick, oldest first', () => {
    expect(photoPair(photos, ['new', 'back']).map((p) => p.id)).toEqual(['back', 'new']);
  });
  it('returns the only photo when nothing matches', () => {
    expect(photoPair([photo('a', '2026-12-01'), photo('b', '2026-12-02', 'face', 'side')]).map((p) => p.id)).toEqual(['b']);
  });
});

describe('togglePick', () => {
  it('keeps two at most and never empties the pair', () => {
    expect(togglePick(['a', 'b'], 'c')).toEqual(['b', 'c']);
    expect(togglePick(['a', 'b'], 'a')).toEqual(['b']);
    expect(togglePick(['b'], 'b')).toEqual(['b']);
  });
});
