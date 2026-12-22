import { describe, expect, it } from 'vitest';
import {
  buildRestWorkout,
  buildShortenedWorkout,
  computeActivityExperience,
  formatNotesWithDistance,
  formatNotesWithEnergy,
  isDistanceCompatibleActivity,
  parseDistanceFromNotes,
  parseEnergyFromNotes,
  pickLighterAlternative,
  pickMobilityAlternative,
  shortenDuration,
} from './adaptiveMovement';
import type { WorkoutVideo } from '@/types/exercises';

const VIDEOS: WorkoutVideo[] = [
  { id: 'v1', url: '', videoId: 'y1', title: 'HIIT Intenso', channelName: 'A', category: 'gym', phases: ['follicular'], durationMinutes: 30, intensity: 'high' },
  { id: 'v2', url: '', videoId: 'y2', title: 'Caminata en casa', channelName: 'B', category: 'dance', phases: ['any'], durationMinutes: 20, intensity: 'low' },
  { id: 'v3', url: '', videoId: 'y3', title: 'Yoga suave y movilidad', channelName: 'C', category: 'yoga', phases: ['menstrual'], durationMinutes: 15, intensity: 'low' },
];

describe('adaptiveMovement', () => {
  it('shortens durations to ~60% rounded to 5 min with a 10 min floor', () => {
    expect(shortenDuration(40)).toBe(25);
    expect(shortenDuration(30)).toBe(20);
    expect(shortenDuration(12)).toBe(10);
    expect(shortenDuration(null)).toBe(15);
  });

  it('builds a shortened workout keeping video reference', () => {
    const out = buildShortenedWorkout({ kind: 'video', videoId: 'v1', title: 'HIIT Intenso', durationMinutes: 30 });
    expect(out).toEqual({ kind: 'video', videoId: 'v1', title: 'HIIT Intenso', durationMinutes: 20 });
  });

  it('picks a lighter low-intensity alternative video and mobility video', () => {
    const base = { kind: 'video' as const, videoId: 'v1', title: 'HIIT Intenso', durationMinutes: 30 };
    expect(pickLighterAlternative(base, VIDEOS, 'es').videoId).toBe('v2');
    expect(pickMobilityAlternative(base, VIDEOS, 'es').videoId).toBe('v3');
  });

  it('falls back cleanly when no videos are available', () => {
    const base = { kind: 'gym' as const, videoId: null, title: 'Fuerza', durationMinutes: 45 };
    expect(pickLighterAlternative(base, [], 'es').durationMinutes).toBe(20);
    expect(pickMobilityAlternative(base, [], 'es').durationMinutes).toBe(15);
    expect(buildRestWorkout('es')).toEqual({ kind: 'rest', videoId: null, title: 'Día de descanso', durationMinutes: null });
  });

  it('encodes and parses pre/post energy tags without losing notes', () => {
    const encoded = formatNotesWithEnergy('Me sentí ligera', 4, 7);
    expect(encoded).toBe('Me sentí ligera · [energía: 4→7]');
    expect(parseEnergyFromNotes(encoded)).toEqual({
      energyBefore: 4,
      energyAfter: 7,
      cleanNotes: 'Me sentí ligera',
    });
    expect(formatNotesWithEnergy(null, 5, null)).toBe('[energía-antes: 5]');
    expect(parseEnergyFromNotes('[energía-antes: 5]')).toEqual({
      energyBefore: 5,
      energyAfter: null,
      cleanNotes: null,
    });
  });

  it('summarizes activity experience and excludes rest days', () => {
    const logs = [
      { date: '2026-12-01', exercise: 'Caminata suave', sets: null, weightKg: null, durationMinutes: 20, feeling: 5, notes: '[energía: 4→7]' },
      { date: '2026-12-02', exercise: 'Yoga suave', sets: null, weightKg: null, durationMinutes: 15, feeling: 4, notes: '[energía: 3→6]' },
      { date: '2026-12-03', exercise: 'Fuerza tren inferior', sets: 3, weightKg: 20, durationMinutes: 40, feeling: 3, notes: '[energía: 5→5]' },
      { date: '2026-12-04', exercise: 'Día de descanso', sets: null, weightKg: null, durationMinutes: null, feeling: 4, notes: null },
    ];
    const summary = computeActivityExperience(logs, 3);
    expect(summary.enoughData).toBe(true);
    expect(summary.totalLogs).toBe(3);
    expect(summary.items[0].key).toBe('walk');
    expect(summary.items[0].avgEnergyDelta).toBe(3);
    expect(summary.items[1].key).toBe('mobility');
    expect(summary.items[2].key).toBe('strength');
    expect(summary.items[2].avgEnergyDelta).toBe(0);
  });

  it('reports not enough data below threshold', () => {
    const summary = computeActivityExperience([
      { date: '2026-12-01', exercise: 'Caminata', sets: null, weightKg: null, durationMinutes: 20, feeling: 4, notes: null },
    ], 3);
    expect(summary.enoughData).toBe(false);
    expect(summary.totalLogs).toBe(1);
  });

  it('encodes and parses optional distance only for compatible activities', () => {
    expect(isDistanceCompatibleActivity('walk')).toBe(true);
    expect(isDistanceCompatibleActivity('bike')).toBe(true);
    expect(isDistanceCompatibleActivity('strength')).toBe(false);
    const encoded = formatNotesWithDistance('Moderada', 4.5);
    expect(encoded).toBe('Moderada · [distancia: 4.5 km]');
    expect(parseDistanceFromNotes(encoded)).toEqual({ distanceKm: 4.5, cleanNotes: 'Moderada' });
    expect(parseDistanceFromNotes('Moderada')).toEqual({ distanceKm: null, cleanNotes: 'Moderada' });
  });
});
