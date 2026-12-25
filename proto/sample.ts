import type { PatternDay, PhaseAverages, PhaseKey, SymptomStat } from '@/lib/cycle/patterns';
import { weekDates, type SkinProduct } from '@/lib/skincare/skincare';
import { BOARD_SLOTS, type WeekPlan } from '@/lib/planner/weekBoard';
import { addDays, toISODate } from '@/lib/cycle/cycleEngine';

/** Example data for the landing demos. Recipes and pictures come from the app's own catalog. */
export const today = toISODate(new Date());

const pic = (f: string) => `/recipes/thumbs/${f}.webp`;
export const WEEK_MENU: Record<string, { img: string; protein: number }> = {
  'Avena con plátano y canela': { img: pic('avena-con-platano-y-canela'), protein: 12 },
  'Pan con palta y huevo': { img: pic('pan-con-palta-y-huevo'), protein: 16 },
  'Yogurt con granola y frutas': { img: pic('yogurt-con-granola-y-frutas'), protein: 15 },
  'Huevos revueltos con tomate': { img: pic('huevos-revueltos-con-tomate-y-cebolla'), protein: 18 },
  'Panqueques de avena con plátano': { img: pic('panqueques-de-avena-con-platano'), protein: 14 },
  'Shakshuka verde': { img: pic('shakshuka-verde-con-huevos-pochados'), protein: 19 },
  'Overnight oats de cacao': { img: pic('overnight-oats-de-cacao-y-yogur-griego'), protein: 18 },
  'Bowl de lentejas y aguacate': { img: pic('bowl-de-lentejas-y-aguacate'), protein: 18 },
  'Aguadito de pollo': { img: pic('aguadito-de-pollo'), protein: 30 },
  'Salmón con espárragos': { img: pic('salmon-al-horno-con-esparragos'), protein: 34 },
  'Bibimbap con carne magra': { img: pic('bibimbap-saludable-con-carne-magra-y-verduras-salteadas'), protein: 31 },
  'Arepa de pollo y frijoles': { img: pic('arepa-rellena-de-pollo-mechado-con-frijoles-negros-y-aguacate'), protein: 37 },
  'Bocaditos de avena y cacao': { img: pic('bocaditos-energeticos-de-avena-y-cacao'), protein: 4 },
  'Tostada de camote': { img: pic('tostada-de-camote-con-mantequilla-de-almendras'), protein: 7 },
  'Crema de zapallo con pollo': { img: pic('crema-de-zapallo-con-pollo-deshilachado'), protein: 22 },
  'Ensalada de quinua con pollo': { img: pic('ensalada-de-quinua-con-pollo'), protein: 30 },
  'Trucha con ensalada': { img: pic('trucha-a-la-plancha-con-ensalada'), protein: 32 },
  'Teriyaki de salmón': { img: pic('teriyaki-de-salmon-con-brocoli-y-semillas-de-sesamo'), protein: 33 },
  'Ensalada de atún con palta': { img: pic('ensalada-de-atun-con-palta'), protein: 28 },
};

const MENU = {
  breakfast: ['Avena con plátano y canela', 'Pan con palta y huevo', 'Yogurt con granola y frutas', 'Huevos revueltos con tomate', 'Panqueques de avena con plátano', 'Shakshuka verde', 'Overnight oats de cacao'],
  lunch: ['Bowl de lentejas y aguacate', 'Aguadito de pollo', 'Salmón con espárragos', 'Bibimbap con carne magra', 'Arepa de pollo y frijoles', 'Aguadito de pollo', 'Bowl de lentejas y aguacate'],
  snack: ['Bocaditos de avena y cacao', 'Tostada de camote', 'Yogurt con granola y frutas', 'Bocaditos de avena y cacao', 'Tostada de camote', 'Bocaditos de avena y cacao', 'Yogurt con granola y frutas'],
  dinner: ['Crema de zapallo con pollo', 'Ensalada de quinua con pollo', 'Trucha con ensalada', 'Teriyaki de salmón', 'Ensalada de atún con palta', 'Crema de zapallo con pollo', 'Ensalada de quinua con pollo'],
};
const MOVES = [['gym', 'Fuerza: piernas'], ['video', 'Yoga suave'], ['gym', 'Fuerza: espalda'], ['rest', 'Descanso'], ['video', 'Pilates'], ['gym', 'Caminata larga'], ['rest', 'Descanso']] as const;

const days = weekDates(today);
export const BLANK_WEEK_FILL: WeekPlan = {
  meals: days.flatMap((date, i) => (['breakfast', 'lunch', 'snack', 'dinner'] as const).map((slot) => ({
    id: `${date}-${slot}`, date, slot, title: MENU[slot][i], ingredients: [], done: false,
  }))),
  workouts: days.map((date, i) => ({ id: `${date}-workout`, date, kind: MOVES[i][0], videoId: null, title: MOVES[i][1], durationMinutes: 30, done: false })),
};
/** Some slots are taken and some are free, so there is something to fill. */
const START = ['0workout', '0breakfast', '0lunch', '0dinner', '1breakfast', '1lunch', '2workout', '2lunch', '2dinner', '3breakfast', '4lunch', '4workout', '5dinner'];
const keep = (date: string, slot: string) => START.includes(`${days.indexOf(date)}${slot}`);
const past = (date: string) => date < today;
export const PLAN_START: WeekPlan = {
  meals: BLANK_WEEK_FILL.meals.filter((m) => keep(m.date, m.slot)).map((m) => ({ ...m, done: past(m.date) })),
  workouts: BLANK_WEEK_FILL.workouts.filter((w) => keep(w.date, 'workout')).map((w) => ({ ...w, done: past(w.date) })),
};
void BOARD_SLOTS;

export const DOSES = [
  { med: { id: 'm1', name: 'Metformina', dose: '850 mg' }, time: '08:00' },
  { med: { id: 'm2', name: 'Vitamina D', dose: '1 cápsula' }, time: '14:00' },
] as never as { med: { id: string } & Record<string, never>; time: string }[] as never as import('react').ComponentProps<typeof import('@/features/cycle/components/DoseCapsules').DoseCapsules>['doses'];

const stat = (key: string, bySeverity: [number, number, number], topPhase: PhaseKey | null): SymptomStat => {
  const total = bySeverity[0] + bySeverity[1] + bySeverity[2];
  return { key, days: total, evaluatedDays: total, bySeverity: { 0: 0, 1: bySeverity[0], 2: bySeverity[1], 3: bySeverity[2] }, topPhase, phases: { menstrual: 0, follicular: 0, ovulation: 0, luteal: 0 }, cycleDays: [] };
};
export const SYMPTOM_STATS = [
  stat('cravings', [4, 6, 4], 'luteal'), stat('fatigue', [5, 5, 1], 'luteal'), stat('bloating', [4, 3, 0], 'menstrual'),
  stat('acne', [5, 1, 0], 'luteal'), stat('sleep_difficulty', [3, 1, 0], null), stat('cramps', [1, 2, 1], 'menstrual'), stat('headache', [2, 1, 0], 'ovulation'),
];

const AVG: Record<PhaseKey, [number, number, number, number]> = { menstrual: [4.2, 7.6, 2.8, 5], follicular: [7.4, 7.2, 4.1, 16], ovulation: [7.9, 6.9, 4.3, 3], luteal: [5.1, 6.4, 3.1, 12] };
export const PHASE_AVERAGES = Object.fromEntries(Object.entries(AVG).map(([p, [energy, sleep, mood, count]]) => [p, {
  energy: { avg: energy, count }, sleep: { avg: sleep, count }, mood: { avg: mood, count },
}])) as PhaseAverages;

/** Days whose averages match the numbers above. */
export const demoDays = (): PatternDay[] => (Object.keys(AVG) as PhaseKey[]).flatMap((phase) => {
  const [energy, sleep, mood, count] = AVG[phase];
  return Array.from({ length: count }, () => ({ phase, energy, sleep, mood, logged: true, cycleDay: 1 }));
}).map((d, i, all) => ({ ...d, iso: toISODate(addDays(new Date(), i - all.length + 1)) }));

const product = (id: string, title: string, category: SkinProduct['category'], am: number | null, pm: number | null, remaining: SkinProduct['remaining_amount'], concentration = ''): SkinProduct => ({
  id, title, category, concentration, details: '', zones: ['face'], entry_date: null, end_date: null, paused_at: null, remaining_amount: remaining,
  routine_times: [...(am === null ? [] : ['morning' as const]), ...(pm === null ? [] : ['evening' as const])], morning_position: am, evening_position: pm,
});
export const PRODUCTS = [
  product('p1', 'Limpiador suave', 'cleanser', 0, 0, 'medium'),
  product('p2', 'Niacinamida', 'treatment', 1, null, 'full', '10%'),
  product('p3', 'Hidratante', 'hydration', 2, 2, 'medium'),
  product('p4', 'Protector solar', 'sunscreen', 3, null, 'low', 'SPF 50'),
  product('p5', 'Ácido azelaico', 'exfoliant', null, 1, 'full', '10%'),
  product('p6', 'Crema de noche', 'night', null, 3, 'full'),
];
