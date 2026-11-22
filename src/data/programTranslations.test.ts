import { describe, it, expect } from 'vitest';
import {
  PROGRAM_TRANSLATIONS,
  ROUTINE_TRANSLATIONS,
  programDisplayName,
  programDisplayDescription,
  routineDisplayName,
  routineDisplayDescription,
} from './programTranslations';
import programsData from './programsDataset.json';
import { formatBodyPartLocalized, formatEquipmentLocalized } from '@/services/exercisesService';
import { formatTargetLocalized, formatPhaseLocalized } from '@/features/health/components/RoutinesComponents';

describe('Routines and exercises bilingual translations', () => {
  it('covers all programs in programsDataset with English names and descriptions', () => {
    const all = [...(programsData.homePrograms || []), ...(programsData.gymPrograms || [])];
    for (const p of all) {
      expect(PROGRAM_TRANSLATIONS[p.id], `Program ${p.id} translation`).toBeDefined();
      expect(PROGRAM_TRANSLATIONS[p.id].nameEn.length).toBeGreaterThan(0);
      expect(PROGRAM_TRANSLATIONS[p.id].descEn.length).toBeGreaterThan(0);

      expect(programDisplayName(p, 'es')).toBe(p.name);
      expect(programDisplayName(p, 'en')).toBe(PROGRAM_TRANSLATIONS[p.id].nameEn);
      expect(programDisplayDescription(p, 'es')).toBe(p.description);
      expect(programDisplayDescription(p, 'en')).toBe(PROGRAM_TRANSLATIONS[p.id].descEn);
    }
  });

  it('covers all routines in programsDataset with English names and descriptions', () => {
    const all = [...(programsData.homePrograms || []), ...(programsData.gymPrograms || [])];
    for (const p of all) {
      for (const r of p.routines) {
        expect(ROUTINE_TRANSLATIONS[r.id], `Routine ${r.id} translation`).toBeDefined();
        expect(ROUTINE_TRANSLATIONS[r.id].nameEn.length).toBeGreaterThan(0);
        expect(ROUTINE_TRANSLATIONS[r.id].descEn.length).toBeGreaterThan(0);

        expect(routineDisplayName(r, 'es')).toBe(r.name);
        expect(routineDisplayName(r, 'en')).toBe(ROUTINE_TRANSLATIONS[r.id].nameEn);
        expect(routineDisplayDescription(r, 'es')).toBe(r.description);
        expect(routineDisplayDescription(r, 'en')).toBe(ROUTINE_TRANSLATIONS[r.id].descEn);
      }
    }
  });

  it('localizes body parts and equipment properly in both Spanish and English', () => {
    expect(formatBodyPartLocalized('chest', 'es')).toBe('Pecho');
    expect(formatBodyPartLocalized('chest', 'en')).toBe('Chest');

    expect(formatEquipmentLocalized('dumbbell', 'es')).toBe('Mancuernas');
    expect(formatEquipmentLocalized('dumbbell', 'en')).toBe('Dumbbell');

    expect(formatTargetLocalized('abs', 'es')).toBe('Abdominales');
    expect(formatTargetLocalized('abs', 'en')).toBe('Abs');

    expect(formatPhaseLocalized('follicular', 'es')).toBe('Fase Folicular');
    expect(formatPhaseLocalized('follicular', 'en')).toBe('Follicular Phase');
  });
});
