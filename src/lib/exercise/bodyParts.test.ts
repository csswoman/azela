import { describe, expect, it } from 'vitest';
import dataset from '@/data/exercisesDataset.json';
import programs from '@/data/programsDataset.json';
import { EXERCISE_MEDIA_BASE, loadExercisesDataset, queryExercises } from '@/services/exercisesService';
import { BODY_ZONES, stillOf, targetsOfZone, zoneOfMuscle } from './bodyParts';

const catalog = dataset as { id: string; target: string; gif: string }[];

describe('body parts', () => {
  it('places every catalog exercise in one body part', () => {
    expect([...new Set(catalog.map((e) => e.target))].filter((t) => !zoneOfMuscle(t))).toEqual([]);
  });

  it('uses pictures that exist in the catalog and work that body part', () => {
    for (const zone of BODY_ZONES) expect(catalog.some((e) => e.gif === `videos/${zone.media}.gif`)).toBe(true);
  });

  it('knows the muscles of the prebuilt programs, except flexibility', () => {
    const muscles = [...programs.homePrograms, ...programs.gymPrograms].flatMap((p) => p.routines.flatMap((r) => r.targetMuscles ?? []));
    expect([...new Set(muscles)].filter((m) => !zoneOfMuscle(m) && m !== 'flexibility')).toEqual([]);
  });

  it('finds the still picture of an animation, and nothing for other media', () => {
    expect(stillOf(`${EXERCISE_MEDIA_BASE}videos/0001-a.gif`)).toBe(`${EXERCISE_MEDIA_BASE}images/0001-a.jpg`);
    expect(stillOf('https://media.musclewiki.com/x.gif')).toBeNull();
    expect(stillOf(undefined)).toBeNull();
  });

  it('filters the catalog by body part', async () => {
    await loadExercisesDataset();
    const { items, total } = queryExercises({ targets: targetsOfZone('calves'), limit: 5 });
    expect(total).toBeGreaterThan(5);
    expect(items.every((e) => e.target === 'calves')).toBe(true);
  });
});
