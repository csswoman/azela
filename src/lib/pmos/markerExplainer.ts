import { markerInfo, type LabMarker } from './metrics';
import { findUnit, normalizeUnit } from './units';

export type MarkerValueKind = 'measurement' | 'calculation' | 'estimate';

export interface MarkerExplainer {
  kind: MarkerValueKind;
  whatEs: string;
  whatEn: string;
  contextEs: string;
  contextEn: string;
  questionEs: string;
  questionEn: string;
  /** True when results from different lab methods should not be compared directly without noting the method. */
  methodSensitive?: boolean;
}

export const KIND_LABEL: Record<MarkerValueKind, { es: string; en: string }> = {
  measurement: { es: 'Medición de laboratorio', en: 'Lab measurement' },
  calculation: { es: 'Cálculo derivado', en: 'Calculated index' },
  estimate: { es: 'Estimación orientativa', en: 'Estimate' },
};

const SPECIFIC: Partial<Record<LabMarker | 'fai', MarkerExplainer>> = {
  homa_ir: {
    kind: 'calculation',
    whatEs: 'Estima la sensibilidad a la insulina combinando glucosa e insulina en ayunas del mismo día.',
    whatEn: 'Estimates insulin sensitivity from same-day fasting glucose and fasting insulin.',
    contextEs: 'Solo tiene sentido si ambas muestras se tomaron en ayunas y el mismo día. No diagnostica por sí solo.',
    contextEn: 'Only meaningful when both samples were taken fasting on the same day. Not a diagnosis on its own.',
    questionEs: '¿Cómo interpretamos mi HOMA-IR junto con mi glucosa, mi HbA1c y mis síntomas?',
    questionEn: 'How should we interpret my HOMA-IR alongside my glucose, HbA1c, and symptoms?',
  },
  fai: {
    kind: 'calculation',
    whatEs: 'Calcula la proporción estimada de testosterona libre a partir de testosterona total y SHBG del mismo día.',
    whatEn: 'Calculates the estimated free testosterone ratio from same-day total testosterone and SHBG.',
    contextEs: 'Si faltan testosterona total o SHBG del mismo día, el cálculo queda incompleto. El método del laboratorio importa.',
    contextEn: 'If total testosterone or SHBG from the same day is missing, the calculation is incomplete. Lab method matters.',
    questionEs: '¿Mi índice de andrógenos libres encaja con mis síntomas y el método de este laboratorio?',
    questionEn: 'Does my free androgen index match my symptoms and this lab’s assay method?',
    methodSensitive: true,
  },
  free_testosterone: {
    kind: 'measurement',
    whatEs: 'Mide la fracción de testosterona que no está unida a proteínas en sangre.',
    whatEn: 'Measures the fraction of testosterone not bound to proteins in blood.',
    contextEs: 'Varía mucho entre métodos (inmunoensayo directo vs. diálisis). No conviene comparar resultados de métodos distintos.',
    contextEn: 'Varies greatly across methods (direct immunoassay vs. dialysis). Avoid comparing values from different methods.',
    questionEs: '¿Qué método se usó para mi testosterona libre y cuál es el rango aplicable?',
    questionEn: 'Which assay method was used for my free testosterone and what reference range applies?',
    methodSensitive: true,
  },
  testosterone: {
    kind: 'measurement',
    whatEs: 'Mide la testosterona total circulante en sangre.',
    whatEn: 'Measures total circulating testosterone in blood.',
    contextEs: 'El método y el momento del ciclo o uso de anticonceptivos influyen en la interpretación.',
    contextEn: 'Assay method, cycle timing, and hormonal contraception affect interpretation.',
    questionEs: '¿Es necesario repetir la testosterona en otra fase o con otro método?',
    questionEn: 'Should we repeat testosterone at another cycle phase or with another method?',
    methodSensitive: true,
  },
  fasting_glucose: {
    kind: 'measurement',
    whatEs: 'Mide el nivel de glucosa en sangre tras varias horas de ayuno.',
    whatEn: 'Measures blood glucose after several hours of fasting.',
    contextEs: 'Las lecturas capilares en casa sirven para seguimiento diario, pero no sustituyen al análisis de laboratorio.',
    contextEn: 'Home finger-prick readings help with daily tracking, but do not replace a laboratory blood test.',
    questionEs: '¿Basta con mi glucosa en ayunas o conviene acompañarla de HbA1c o curva de tolerancia?',
    questionEn: 'Is fasting glucose enough or should we pair it with HbA1c or an OGTT?',
  },
  hba1c: {
    kind: 'measurement',
    whatEs: 'Refleja el promedio aproximado de glucosa en sangre durante los últimos 2 a 3 meses.',
    whatEn: 'Reflects approximate average blood glucose over the past 2 to 3 months.',
    contextEs: 'Puede verse alterada por anemia o cambios en los glóbulos rojos; tu médica valora el contexto completo.',
    contextEn: 'Can be affected by anemia or red-blood-cell changes; your clinician interprets it in context.',
    questionEs: '¿Cómo ha evolucionado mi HbA1c y cada cuánto conviene repetirla?',
    questionEn: 'How has my HbA1c changed and how often should we recheck it?',
  },
  fasting_insulin: {
    kind: 'measurement',
    whatEs: 'Mide cuánta insulina circula en ayunas.',
    whatEn: 'Measures circulating insulin while fasting.',
    contextEs: 'Los rangos de laboratorio son amplios y varían según el método. Suele revisarse junto con glucosa.',
    contextEn: 'Lab ranges are wide and vary by method. Usually interpreted together with glucose.',
    questionEs: '¿Qué información aporta mi insulina en ayunas junto con mi glucosa?',
    questionEn: 'What does my fasting insulin tell us alongside my glucose?',
    methodSensitive: true,
  },
  lh: {
    kind: 'measurement',
    whatEs: 'Mide la hormona luteinizante, que cambia mucho según la fase del ciclo.',
    whatEn: 'Measures luteinizing hormone, which shifts significantly across cycle phases.',
    contextEs: 'Sin saber el día del ciclo o si hay anticonceptivos hormonales, un valor aislado dice poco.',
    contextEn: 'Without cycle day or contraception context, a single value gives limited information.',
    questionEs: '¿En qué fase del ciclo se tomó mi muestra de LH y qué significa ese valor?',
    questionEn: 'Which cycle phase was my LH drawn in and what does it mean?',
  },
  fsh: {
    kind: 'measurement',
    whatEs: 'Mide la hormona foliculoestimulante, clave para valorar el eje hormonal según la fase del ciclo.',
    whatEn: 'Measures follicle-stimulating hormone, interpreted according to cycle phase.',
    contextEs: 'Suele evaluarse junto con LH y estradiol en los primeros días del ciclo cuando procede.',
    contextEn: 'Often reviewed alongside LH and estradiol in the early follicular phase when relevant.',
    questionEs: '¿Conviene revisar FSH junto con LH y estradiol en mi próximo análisis?',
    questionEn: 'Should we review FSH alongside LH and estradiol on my next lab panel?',
  },
  progesterone: {
    kind: 'measurement',
    whatEs: 'Mide la progesterona en sangre; en la segunda mitad del ciclo puede respaldar si hubo ovulación.',
    whatEn: 'Measures blood progesterone; in the luteal phase it can support whether ovulation occurred.',
    contextEs: 'El día exacto de la toma es esencial. En ciclos largos puede no coincidir con la fase esperada.',
    contextEn: 'Exact cycle timing is critical. In long cycles a single draw may miss the expected phase.',
    questionEs: '¿El día en que me saqué la progesterona era el adecuado para evaluar ovulación?',
    questionEn: 'Was my progesterone drawn on the right day to evaluate ovulation?',
  },
  androstenedione: {
    kind: 'measurement',
    whatEs: 'Mide un andrógeno que puede participar en síntomas como acné o vello facial.',
    whatEn: 'Measures an androgen that can contribute to symptoms such as acne or facial hair.',
    contextEs: 'El rango varía según el método del laboratorio.',
    contextEn: 'Reference range varies by laboratory assay method.',
    questionEs: '¿Qué aporta este valor de androstenediona según el método de mi laboratorio?',
    questionEn: 'What does this androstenedione result add given my lab’s method?',
    methodSensitive: true,
  },
};

export function getMarkerExplainer(key: LabMarker | 'fai'): MarkerExplainer {
  if (SPECIFIC[key]) return SPECIFIC[key]!;
  const info = markerInfo(key as LabMarker);
  return {
    kind: 'measurement',
    whatEs: `Mide ${info.labelEs} en laboratorio.`,
    whatEn: `Measures ${info.label} in the laboratory.`,
    contextEs: info.noteEs ?? info.refEs ?? 'Interpreta siempre el resultado con el rango de referencia que imprime tu laboratorio.',
    contextEn: info.noteEn ?? info.refEn ?? "Always interpret the result using the reference range printed by your lab.",
    questionEs: `¿Cómo encaja este valor de ${info.labelEs} con mi evolución y mi plan de seguimiento?`,
    questionEn: `How does this ${info.label} result fit with my trend and follow-up plan?`,
  };
}

export interface LabCompatibilityReport {
  /** Distinct normalized units found across the provided rows for this marker. */
  distinctUnits: string[];
  /** True when at least one row uses a unit that cannot be converted safely for this marker. */
  hasIncompatibleUnit: boolean;
  /** True when rows mix different unit spellings/scales that require caution before comparing. */
  hasMixedUnits: boolean;
  /** Rows missing a lab reference range (low or high). */
  missingRangeCount: number;
  /** True for calculated markers when required pair data is missing on one or more dates. */
  incompletePair: boolean;
}

export function inspectLabCompatibility(
  marker: LabMarker | 'fai',
  rows: { date: string; unit?: string | null; ref_low?: number | null; ref_high?: number | null; value?: number | null }[],
  opts?: { pairedDates?: Set<string> },
): LabCompatibilityReport {
  const unitSet = new Set<string>();
  let hasIncompatibleUnit = false;
  let missingRangeCount = 0;

  for (const r of rows) {
    if (r.ref_low == null && r.ref_high == null) missingRangeCount += 1;
    const rawUnit = r.unit?.trim();
    if (rawUnit) {
      unitSet.add(normalizeUnit(rawUnit));
      if (marker !== 'fai' && !findUnit(marker, rawUnit)) {
        hasIncompatibleUnit = true;
      }
    }
  }

  const distinctUnits = [...unitSet];
  const hasMixedUnits = distinctUnits.length > 1;
  const incompletePair = opts?.pairedDates
    ? rows.some((r) => !opts.pairedDates!.has(r.date.slice(0, 10)))
    : false;

  return {
    distinctUnits,
    hasIncompatibleUnit,
    hasMixedUnits,
    missingRangeCount,
    incompletePair,
  };
}
