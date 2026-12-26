import { describe, expect, it } from 'vitest';
import { generateMedicalReport, selectReportData, type ReportData } from './medicalReportService';
import { DEFAULT_REPORT_SECTIONS, effectiveReportSections, REPORT_SECTION_KEYS, type ReportSections } from '@/lib/reports/sections';
import { withHealthSleep } from '@/lib/health/dailyMeasurements';
import { buildReportDocument } from '@/lib/reports/reportDocument';

const none = Object.fromEntries(REPORT_SECTION_KEYS.map((key) => [key, false])) as ReportSections;
const fixture = (): ReportData => ({
  lang: 'es', userName: 'Persona de prueba', generatedAt: '2026-11-23',
  cycleInfo: null, cycleLength: 37, lastPeriodStart: '2026-10-17',
  dailyLogs: [{ date: '2026-11-23', energy_level: 8, sleep_hours: 7, symptoms: ['SINTOMA_PRIVADO'] }] as ReportData['dailyLogs'],
  pmosEntries: [], habits: [], habitLogs: [],
  pmos: {
    cycleLengths: [37], daysSinceLastPeriod: 37, ovulation: [],
    bleeding: { flags: [], periods: [{ start: '2026-10-17', days: [] }] },
    medications: [{ name: 'MEDICAMENTO_PRIVADO', dose: '500', schedule: 'diario', notes: null, adherencePct: null, since: null }],
    sideEffects: [{ medication: 'MEDICAMENTO_PRIVADO', entries: [{ date: '2026-11-20', effect: 'EFECTO_PRIVADO', severity: 'leve' }] }],
    labs: [{ label: 'LAB_PRIVADO', value: '42', date: '2026-11-01', flag: null }],
    bloodPressure: { value: '123/78', date: '2026-11-01', category: 'normal' },
    hirsutism: { scores: [{ total: 13, date: '2026-11-02' }] },
    wellbeing: { date: '2026-11-02', phq2: 3, gad2: 2, sleepSigns: 0 },
    diagnosis: { phenotype: null, diagnosedOn: null, criteria: [], notes: 'NOTA_PRIVADA', events: [] },
    questions: ['PREGUNTA_ELEGIDA'],
  },
});

/** Capture the text sent to the real renderer, without a browser or a disk download. */
function render(data: ReportData): string {
  const output: string[] = [];
  class Document {
    constructor() {
      return new Proxy(this, {
        get: (_, key) => {
          if (key === 'text') return (value: string | string[]) => output.push(...[value].flat());
          if (key === 'splitTextToSize') return (value: string) => [value];
          if (key === 'getNumberOfPages') return () => 1;
          if (key === 'getTextWidth') return (value: string) => value.length * 2;
          return () => undefined;
        },
      });
    }
  }
  generateMedicalReport(data, Document as unknown as Parameters<typeof generateMedicalReport>[1]);
  return output.join('\n');
}

describe('medical report sharing choices', () => {
  it('does not count imported-sleep-only dates as days with symptom records', () => {
    const data = fixture();
    data.dailyLogs = withHealthSleep('owner', data.dailyLogs, [
      { date: '2026-11-22', sleep_duration_seconds: 25200 },
      { date: '2026-11-21', sleep_duration_seconds: 25200 },
    ]);
    const doc = buildReportDocument(data);
    const rows = doc.sections.flatMap((section) => section.blocks)
      .flatMap((block) => block.kind === 'progress' ? block.rows : []);
    expect(rows.find((row) => row.label === 'SINTOMA_PRIVADO')).toMatchObject({ pct: 1, right: '1 de 1 días' });
  });
  it('keeps medical history and mental-health screening opt-in', () => {
    expect(DEFAULT_REPORT_SECTIONS.history).toBe(false);
    expect(DEFAULT_REPORT_SECTIONS.wellbeing).toBe(false);
    const output = render({ ...fixture(), sections: DEFAULT_REPORT_SECTIONS });
    expect(output).not.toContain('NOTA_PRIVADA');
    expect(output).not.toContain('PHQ-2');
    expect(output).toContain('PREGUNTA_ELEGIDA');
  });

  it('renders only questions when every other section is deselected', () => {
    const output = render({ ...fixture(), sections: { ...none, questions: true } });
    expect(output).toContain('PREGUNTA_ELEGIDA');
    for (const privateText of ['SINTOMA_PRIVADO', 'MEDICAMENTO_PRIVADO', 'EFECTO_PRIVADO', 'LAB_PRIVADO', '123/78', 'NOTA_PRIVADA', '2026-10-17', 'mFG', 'PHQ-2']) {
      expect(output).not.toContain(privateText);
    }
    expect(output).toContain('Persona de prueba');
  });

  it('does not leak daily-log symptoms through the energy and sleep section', () => {
    const output = render({ ...fixture(), sections: { ...none, daily: true } });
    expect(output).toContain('8.0 / 10');
    expect(output).not.toContain('SINTOMA_PRIVADO');
  });

  it('includes symptoms independently from daily wellbeing', () => {
    const output = render({ ...fixture(), sections: { ...none, symptoms: true } });
    expect(output).toContain('SINTOMA_PRIVADO');
    expect(output).not.toContain('8.0 / 10');
  });

  it('removes each linked PMOS payload and does not mutate the original data', () => {
    const data = { ...fixture(), sections: none };
    const selected = selectReportData(data);
    expect(selected.pmos).toEqual({
      cycleLengths: [], cycleStarts: undefined, nextPeriod: null, daysSinceLastPeriod: null, ovulation: [], bleeding: undefined,
      medications: [], sideEffects: undefined, labs: [], homaNeedsInsulin: false, bloodPressure: null, postMealGlucose: undefined,
      hirsutism: null, diagnosis: undefined, questions: [], wellbeing: null,
    });
    expect(data.pmos?.medications).toHaveLength(1);
    expect(data.dailyLogs).toHaveLength(1);
  });

  it('includes explicitly selected sensitive sections', () => {
    const output = render({ ...fixture(), sections: { ...none, history: true, wellbeing: true } });
    expect(output).toContain('NOTA_PRIVADA');
    expect(output).toContain('PHQ-2');
    expect(output).toContain('3 / 6');
    expect(output).not.toContain('MEDICAMENTO_PRIVADO');
  });

  it('does not export hirsutism when its controls are hidden', () => {
    const effective = effectiveReportSections(DEFAULT_REPORT_SECTIONS, false);
    expect(render({ ...fixture(), sections: effective })).not.toContain('mFG');
    expect(DEFAULT_REPORT_SECTIONS.hirsutism).toBe(true);
  });

  it('draws lab evolution with its dates, values and range, only when labs are shared', () => {
    const data = fixture();
    data.pmos!.labTrends = [{
      label: 'TENDENCIA_PRIVADA', unit: 'ng/dL', low: 15, high: 70, fromLab: true, total: 3,
      points: [{ date: '2026-01-10', value: 91.5 }, { date: '2026-01-12', value: 80 }, { date: '2026-11-01', value: 62 }],
    }];
    const output = render({ ...data, sections: { ...none, labs: true } });
    for (const shown of ['Evolución de análisis', 'TENDENCIA_PRIVADA', '91,5', '80', '62', '10/01/2026', '12/01/2026', '01/11/2026', 'Rango del laboratorio: 15–70 ng/dL']) {
      expect(output).toContain(shown);
    }
    expect(render({ ...data, sections: { ...none, questions: true } })).not.toContain('TENDENCIA_PRIVADA');
    expect(render({ ...data, hideNumbers: true })).not.toContain('TENDENCIA_PRIVADA');
  });

  it('supports callers that have not added section selection', () => {
    const data = fixture();
    expect(selectReportData(data)).toBe(data);
    expect(render(data)).toContain('MEDICAMENTO_PRIVADO');
  });

  it('averages only recorded finite values and reports a sample count for each metric', () => {
    const data = fixture();
    data.dailyLogs = [
      { date: '2026-11-23', energy_level: 8, sleep_hours: null },
      { date: '2026-11-22', energy_level: null, sleep_hours: 6 },
      { date: '2026-11-21', energy_level: 0, sleep_hours: 8 },
      { date: '2026-11-20', energy_level: NaN, sleep_hours: Infinity },
    ] as ReportData['dailyLogs'];
    const output = render({ ...data, sections: { ...none, daily: true } });
    expect(output).toContain('4.0 / 10');
    expect(output).toContain('7.0 horas');
    expect(output.match(/^n=2$/gm)).toHaveLength(2);
    expect(output).not.toContain('NaN');
    expect(output).not.toContain('Infinity');
  });

  it('does not invent a zero average when every value is missing', () => {
    const data = fixture();
    data.dailyLogs = [{ date: '2026-11-23', energy_level: null, sleep_hours: null }] as ReportData['dailyLogs'];
    const output = render({ ...data, sections: { ...none, daily: true } });
    expect(output).not.toContain('0.0 / 10');
    expect(output).not.toContain('0.0 horas');
  });

  it('counts a repeated symptom once per recorded day', () => {
    const data = fixture();
    data.dailyLogs[0].symptoms = ['SINTOMA_PRIVADO', 'SINTOMA_PRIVADO'];
    const output = render({ ...data, sections: { ...none, symptoms: true } });
    expect(output).toContain('SINTOMA_PRIVADO');
    expect(output).toContain('1 de 1 días');
    expect(output).not.toContain('2 de 1 días');
  });

  it('includes extended scores without treating missing ratings as zero or exporting skin notes', () => {
    const data = fixture();
    data.pmosEntries = [
      { date: '2026-11-20', acne: 0, symptom_scores: { acanthosis: 2 }, skin_notes: 'NOTA_PIEL_PRIVADA', skin_areas: ['neck'] },
      { date: '2026-11-21', acne: 0, symptom_scores: {} },
      { date: '2026-11-22', acne: 0, symptom_scores: { acanthosis: 0 } },
    ] as ReportData['pmosEntries'];
    const output = render({ ...data, dailyLogs: [], sections: { ...none, symptoms: true } });
    expect(output).toContain('1.0 / 3 (n=2)');
    expect(output).not.toContain('NOTA_PIEL_PRIVADA');
    expect(output).not.toContain('neck');
    expect(output).not.toContain('Acné:');
    expect(render({ ...data, sections: { ...none, questions: true } })).not.toContain('acantosis');
  });

  it('switches the cycle pattern independently from the cycle history', () => {
    const withPattern = render({ ...fixture(), sections: { ...none, cycle: true, pattern: true } });
    expect(withPattern).toContain('Duración de los últimos ciclos');
    const without = render({ ...fixture(), sections: { ...none, cycle: true } });
    expect(without).toContain('Resumen del ciclo');
    expect(without).not.toContain('Duración de los últimos ciclos');
    expect(selectReportData({ ...fixture(), sections: { ...none, cycle: true } }).pmos?.cycleLengths).toEqual([]);
  });

  it('labels time-bound sections with the chosen range', () => {
    const output = render({ ...fixture(), rangeDays: 90, today: '2026-11-30', sections: { ...none, daily: true } });
    expect(output).toContain('Últimos 3 meses · 1 registro');
    expect(output).toContain('Período: 2 de septiembre al 30');
  });

  it('labels the period since the last visit when sinceLastVisit is provided', () => {
    const output = render({
      ...fixture(),
      sinceLastVisit: '2026-11-10',
      today: '2026-11-30',
      sections: { ...none, daily: true },
    });
    expect(output).toContain('Desde última consulta');
    expect(output).toContain('10/11/2026');
  });

  it('includes post-meal glucose summary and meal breakdown under labs section', () => {
    const data = fixture();
    data.pmos!.labs = [];
    data.pmos!.bloodPressure = null;
    data.pmos!.postMealGlucose = {
      count: 4,
      averageMgDl: 136,
      count120: 2,
      average120MgDl: 145,
      spikes120: 1,
      meals: [{ label: 'Arepa con queso', averageMgDl: 145, count: 2, aboveThreshold: true }],
    };
    const output = render({ ...data, sections: { ...none, labs: true } });
    expect(output).toContain('Glucosa post-comida');
    expect(output).toContain('136 mg/dL');
    expect(output).toContain('145 mg/dL');
    expect(output).toContain('Arepa con queso');
    expect(output).toContain('2 h > 140 mg/dL');
    expect(render({ ...data, sections: { ...none, daily: true } })).not.toContain('Arepa con queso');
  });

  it('includes per-zone Ferriman-Gallwey evolution across dates when zone scores are present', () => {
    const data = fixture();
    data.pmos!.hirsutism = {
      scores: [
        { date: '2026-10-02', total: 14, areas: { upper_lip: 2, chin: 3, upper_abdomen: 2, lower_abdomen: 2, upper_arm: 1, thigh: 2, chest: 1, upper_back: 1, lower_back: 0 } },
        { date: '2026-11-02', total: 11, areas: { upper_lip: 1, chin: 2, upper_abdomen: 2, lower_abdomen: 2, upper_arm: 1, thigh: 2, chest: 1, upper_back: 0, lower_back: 0 } },
      ],
    };
    const output = render({ ...data, sections: { ...none, hirsutism: true } });
    expect(output).toContain('Evolución por zona (0 a 4)');
    expect(output).toContain('Labio superior');
    expect(output).toContain('Mentón y mandíbula');
    expect(output).toContain('2/4');
    expect(output).toContain('1/4');
  });

  it('includes side effect severity even when no active medications remain', () => {
    const data = fixture();
    data.pmos!.medications = [];
    data.pmos!.sideEffects = [{ medication: 'Metformina', entries: [{ date: '2026-11-20', effect: 'Náuseas', severity: 'Fuerte' }] }];
    const output = render({ ...data, sections: { ...none, medications: true } });
    expect(output).toContain('Metformina');
    expect(output).toContain('Náuseas (Fuerte)');
  });

  it('excludes numeric sections and medication adherence when hideNumbers is true, even if enabled', () => {
    const allEnabled = {
      cycle: true, pattern: true, daily: true, symptoms: true, habits: true, medications: true,
      labs: true, hirsutism: true, history: true, questions: true, wellbeing: true,
    };
    const selected = selectReportData({ ...fixture(), sections: allEnabled, hideNumbers: true });
    expect(selected.dailyLogs).toEqual([]);
    expect(selected.pmosEntries).toEqual([]);
    expect(selected.habits).toEqual([]);
    expect(selected.pmos?.cycleLengths).toEqual([]);
    expect(selected.pmos?.labs).toEqual([]);
    expect(selected.pmos?.hirsutism).toBeNull();
    expect(selected.pmos?.wellbeing).toBeNull();
    expect(selected.pmos?.medications).toHaveLength(1);
    expect(selected.pmos?.questions).toHaveLength(1);

    const output = render({ ...fixture(), sections: allEnabled, hideNumbers: true });
    expect(output).not.toContain('HOMA-IR');
    expect(output).not.toContain('Energía media');
    expect(output).not.toContain('Escala de vello');
    expect(output).not.toContain('93%');
    expect(output).toContain('MEDICAMENTO_PRIVADO');
    expect(output).toContain('PREGUNTA_ELEGIDA');
  });

  it('phase 1 closure: reports 2 of 3 evaluated days and clarifies BBT does not confirm ovulation alone', () => {
    const data = fixture();
    data.pmosEntries = [
      { date: '2026-12-14', acne: 0, symptom_scores: { pelvic_pain: 2 } },
      { date: '2026-12-15', acne: 0, symptom_scores: { pelvic_pain: 1 } },
      { date: '2026-12-16', acne: 0, symptom_scores: { pelvic_pain: 0 } },
      { date: '2026-12-17', acne: 0, symptom_scores: {} },
    ] as ReportData['pmosEntries'];
    data.pmos!.cycleLengths = [28];
    data.pmos!.ovulation = [{ start: '2026-11-20', length: 28, status: 'confirmed' }];

    const output = render({ ...data, dailyLogs: [], sections: { ...none, pattern: true, symptoms: true } });
    expect(output).toContain('2 de 3 días · 1.0 / 3 (n=3)');
    expect(output).toContain('la temperatura por sí sola no confirma ovulación');
    expect(output).not.toContain('confirmada en 1');
  });
});
