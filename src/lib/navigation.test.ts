import { describe, expect, it } from 'vitest';
import { activeNav, buildNavGroups, guestBarLinks, guestLinks, mobileSections } from './navigation';

const all = () => true;
const build = (over: Partial<Parameters<typeof buildNavGroups>[0]> = {}) =>
  buildNavGroups({ es: true, showPmos: true, isVisible: all, ...over });
const group = (id: string, groups = build()) => groups.find((g) => g.id === id)!;

describe('buildNavGroups', () => {
  it('keeps the same five groups in order', () => {
    expect(build().map((g) => g.label)).toEqual(['Inicio', 'Ciclo', 'Registrar', 'Mi salud', 'Cuidarme']);
  });

  it('lists each section once, under a single group', () => {
    expect(group('health').sections.map((s) => s.label)).toEqual(['SOMP', 'Patrones', 'Seguimientos', 'Mi progreso', 'Consulta']);
    expect(group('care').sections.map((s) => s.label)).toEqual(['Alimentación', 'Movimiento', 'Hábitos y piel', 'Plan semanal', 'Artículos']);
    const hrefs = build().flatMap((g) => g.sections.map((s) => s.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('leaves PMOS out and opens Mi salud on patterns without PMOS tools', () => {
    const health = group('health', build({ showPmos: false }));
    expect(health.sections.some((s) => s.href === '/pmos')).toBe(false);
    expect(health.href).toBe('/trends');
  });

  it('opens a group on its first prioritized section and keeps the others reachable', () => {
    const care = group('care', build({ isVisible: (id) => id !== 'nutrition' }));
    expect(care.href).toBe('/routines');
    expect(care.sections.find((s) => s.href === '/nutrition')?.prioritized).toBe(false);
  });
});

describe('activeNav', () => {
  it.each([
    ['/dashboard', 'home'],
    ['/garden', 'home'],
    ['/period-history', 'cycle'],
    ['/medications', 'log'],
    ['/export', 'health'],
    ['/planner', 'care'],
  ])('%s belongs to %s', (path, id) => {
    expect(activeNav(build(), path).group?.id).toBe(id);
  });

  it('marks Consulta while exporting the report', () => {
    expect(activeNav(build(), '/export').section?.href).toBe('/visit');
  });

  it('has no active group on settings or on paths that only share a prefix', () => {
    expect(activeNav(build(), '/settings').group).toBeUndefined();
    expect(activeNav(build(), '/logout').group).toBeUndefined();
  });

  it('still marks Mi salud on /pmos when the kit is hidden', () => {
    expect(activeNav(build({ showPmos: false }), '/pmos').group?.id).toBe('health');
  });
});

describe('mobileSections', () => {
  const care = group('care', build({ isVisible: (id) => id !== 'planner' }));

  it('shows only prioritized sections', () => {
    expect(mobileSections(care, '/nutrition').map((s) => s.href)).not.toContain('/planner');
  });

  it('includes a hidden section while it is open', () => {
    expect(mobileSections(care, '/planner').map((s) => s.href)).toContain('/planner');
  });
});

describe('guest navigation', () => {
  it('splits every screen into open and locked', () => {
    const { open, locked } = guestLinks(build());
    expect(open.map((l) => l.label)).toEqual(['Inicio', 'SOMP', 'Alimentación', 'Movimiento', 'Artículos']);
    expect(locked.map((l) => l.label)).toEqual([
      'Ciclo', 'Registrar', 'Patrones', 'Seguimientos', 'Mi progreso', 'Consulta', 'Hábitos y piel', 'Plan semanal',
    ]);
  });

  it('puts only open screens in the bottom bar', () => {
    const bar = ['/dashboard', '/nutrition', '/routines', '/articles'];
    expect(guestBarLinks(build()).map((l) => l.href)).toEqual(bar);
    expect(guestBarLinks(build({ showPmos: false })).map((l) => l.href)).toEqual(bar);
  });
});
