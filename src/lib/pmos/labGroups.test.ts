import { describe, expect, it } from 'vitest';
import { LAB_TOPICS, topicOf } from './labGroups';
import { LAB_MARKERS } from './metrics';

describe('lab topics', () => {
  it('holds every marker exactly once, plus the free androgen index', () => {
    const listed = LAB_TOPICS.flatMap((t) => t.markers);
    expect([...listed].sort()).toEqual([...LAB_MARKERS.map((m) => m.key), 'fai'].sort());
  });
  it('finds the topic of a marker', () => {
    expect(topicOf('hba1c')).toBe('glucose');
    expect(topicOf('fai')).toBe('androgens');
  });
});
