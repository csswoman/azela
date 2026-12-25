import { describe, expect, it } from 'vitest';
import { energyTier, greetingFor, splitClock, weekEnergyHeadline } from './homeSummary';

describe('greetingFor', () => {
  it('follows the time of day and works without a name', () => {
    expect(greetingFor(8, 'es', 'Ana')).toBe('Buenos días, Ana');
    expect(greetingFor(15, 'es', 'Ana')).toBe('Buenas tardes, Ana');
    expect(greetingFor(2, 'es')).toBe('Buenas noches');
  });
});

describe('splitClock', () => {
  it('converts 24 h times and rejects anything else', () => {
    expect(splitClock('14:00', 'es')).toEqual({ clock: '2:00', period: 'p. m.' });
    expect(splitClock('00:05', 'en')).toEqual({ clock: '12:05', period: 'AM' });
    expect(splitClock('12:30:00', 'es')).toEqual({ clock: '12:30', period: 'p. m.' });
    expect(splitClock('25:00', 'es')).toBeNull();
    expect(splitClock(undefined, 'es')).toBeNull();
  });
});

describe('energyTier', () => {
  it('uses the same cuts as the chart labels', () => {
    expect([null, 3, 6, 7, 8].map(energyTier)).toEqual([null, 'low', 'mid', 'mid', 'high']);
  });
});

describe('weekEnergyHeadline', () => {
  const energy = [9, 6, 6, 3, 3, 6, null];
  const sleep = [7.8, 7.5, 7.2, 5.9, 6.2, 7.4, 7.2];

  it('mentions sleep when every low day followed a short night', () => {
    expect(weekEnergyHeadline(energy, sleep, 'es')).toBe('Tus dos días de energía baja llegaron tras dormir unas 6 horas');
    expect(weekEnergyHeadline([9, 6, 3], [8, 8, 5], 'es')).toBe('Tu día de energía baja llegó tras dormir unas 5 horas');
  });

  it('stays quiet about sleep when a night is missing or was not short', () => {
    expect(weekEnergyHeadline(energy, [7.8, 7.5, 7.2, 5.9, null, 7.4, 7.2], 'es')).toBe('Tu energía fue sobre todo media');
    expect(weekEnergyHeadline(energy, [7.8, 7.5, 7.2, 8, 6.2, 7.4, 7.2], 'es')).toBe('Tu energía fue sobre todo media');
  });

  it('stays quiet about sleep when the other days were just as short', () => {
    expect(weekEnergyHeadline(energy, [6, 6, 6, 5.9, 6.2, 6, 6], 'es')).toBe('Tu energía fue sobre todo media');
  });

  it('asks for more logs before three days', () => {
    expect(weekEnergyHeadline([9, null, 3], [8, 8, 5], 'es')).toBe('Con 3 registros verás tu tendencia');
  });

  it('leaves figures out in no-numbers mode', () => {
    expect(weekEnergyHeadline(energy, sleep, 'es', true)).toBe('Tus dos días de energía baja llegaron tras dormir menos');
    expect(weekEnergyHeadline([9], [8], 'es', true)).not.toMatch(/\d/);
  });
});
