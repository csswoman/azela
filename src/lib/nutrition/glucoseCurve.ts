export interface GlucosePoint {
  timeMinutes: number;
  glucoseMgDl: number;
}

export interface GlucoseCurveSimulation {
  points: GlucosePoint[];
  baseline: number;
  peak: number;
  peakTimeMinutes: number;
  riseMgDl: number;
  spikeRisk: 'low' | 'moderate' | 'high';
}

/**
 * Simulates postprandial glucose dynamics (0 to 180 min)
 * based on meal macronutrients (carbs, fiber, protein, fat).
 * Baseline is calibrated at 85 mg/dL (fasting/pre-meal).
 */
export function simulateGlucoseCurve(params: {
  carbs: number; // in grams
  fiber?: number;
  sugars?: number;
  protein?: number;
  fat?: number;
}): GlucoseCurveSimulation {
  const carbs = Math.max(0, params.carbs);
  const fiber = Math.max(0, params.fiber ?? 0);
  const protein = Math.max(0, params.protein ?? 0);
  const fat = Math.max(0, params.fat ?? 0);

  const sugars = Math.min(carbs, Math.max(0, params.sugars ?? 0));
  const baseline = 85;

  // If negligible carbs, glucose stays virtually baseline
  if (carbs <= 3) {
    const points: GlucosePoint[] = [0, 30, 60, 90, 120, 150, 180].map((t) => ({
      timeMinutes: t,
      glucoseMgDl: baseline + (t === 60 ? (protein > 15 ? 4 : 1) : 0),
    }));
    return {
      points,
      baseline,
      peak: baseline + (protein > 15 ? 4 : 1),
      peakTimeMinutes: 60,
      riseMgDl: protein > 15 ? 4 : 1,
      spikeRisk: 'low',
    };
  }

  // Net carbs & buffering factors
  const netCarbs = Math.max(0, carbs - fiber * 0.7);
  // Fiber, protein and fat delay absorption and blunt peak amplitude
  const damping = 1 + (fiber * 0.08) + (protein * 0.03) + (fat * 0.04);
  const maxRise = Math.min(95, Math.round((netCarbs * 1.5 + sugars * 0.25) / damping));

  // Time of peak: higher fat/protein/fiber shifts peak later (40m -> 65m)
  const peakTimeMinutes = Math.min(85, Math.round(35 - Math.min(8, sugars * 0.2) + (fiber * 1.5) + (fat * 0.8) + (protein * 0.5)));

  // Generate continuous-like points every 15 min from 0 to 180
  const intervals = [...new Set([0, 15, 30, 45, 60, 75, 90, 105, 120, 150, 180, peakTimeMinutes])].sort((a, b) => a - b);
  const points: GlucosePoint[] = intervals.map((t) => {
    let mgDl = baseline;
    if (t <= peakTimeMinutes) {
      // Ascending sigmoid-like rise
      const progress = t / peakTimeMinutes;
      mgDl = baseline + maxRise * Math.sin((progress * Math.PI) / 2);
    } else {
      // Descending curve back towards baseline
      const decayTime = 180 - peakTimeMinutes;
      const progress = (t - peakTimeMinutes) / decayTime;
      // Possible mild reactive dip if high spike and low fiber
      const dip = maxRise > 45 && fiber < 3 && t >= 120 && t <= 150 ? 5 : 0;
      mgDl = baseline - dip + maxRise * Math.cos((progress * Math.PI) / 2);
    }
    return {
      timeMinutes: t,
      glucoseMgDl: Math.round(Math.max(78, mgDl)),
    };
  });

  const peak = Math.max(...points.map((p) => p.glucoseMgDl));
  const riseMgDl = peak - baseline;

  let spikeRisk: 'low' | 'moderate' | 'high' = 'low';
  if (riseMgDl >= 45) {
    spikeRisk = 'high';
  } else if (riseMgDl >= 25) {
    spikeRisk = 'moderate';
  }

  return {
    points,
    baseline,
    peak,
    peakTimeMinutes,
    riseMgDl,
    spikeRisk,
  };
}
