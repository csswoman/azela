import { describe, it, expect } from 'vitest';
import { addDays, weekDays, weekStartOf } from './week';
import { buildGroceryList, formatGroceryQuantity, groceryDepartment, groceryLabel } from './grocery';
import { parsePlanJson } from './plan';

describe('week helpers', () => {
  it('uses Monday as the start of the week', () => {
    expect(weekStartOf(new Date(2026, 3, 26))).toBe('2026-04-20'); // Sunday
    expect(weekStartOf(new Date(2026, 3, 20))).toBe('2026-04-20'); // Monday
  });
  it('crosses month boundaries', () => {
    expect(addDays('2026-04-28', 5)).toBe('2026-05-03');
    expect(weekDays('2026-04-27')).toHaveLength(7);
  });
});

describe('buildGroceryList', () => {
  it('sums compatible quantities without merging different units', () => {
    const list = buildGroceryList([['1 kg de tomate', '250g de tomate'], ['0,5 kg de tomate', '2 tomates']], []);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ key: 'tomate', count: 2, quantities: { g: 1750, unit: 2 } });
  });

  it('parses fractions and converts liters to milliliters', () => {
    const list = buildGroceryList([['½ taza de avena', '¼ taza de avena', '½ l de leche', '250 ml de leche']], []);
    expect(list.find((item) => item.key === 'avena')?.quantities).toEqual({ cup: 0.75 });
    expect(list.find((item) => item.key === 'leche')?.quantities).toEqual({ ml: 750 });
  });

  it('classifies departments and formats quantities', () => {
    expect(groceryDepartment('tomate')).toBe('produce');
    expect(groceryDepartment('huevo')).toBe('protein');
    expect(groceryDepartment('queso')).toBe('dairy');
    expect(groceryDepartment('arroz')).toBe('grains');
    expect(groceryDepartment('aceite de oliva')).toBe('pantry');
    expect(groceryDepartment('mantequilla de almendra')).toBe('pantry');
    expect(formatGroceryQuantity({ key: 'avena', label: 'Avena', count: 1, quantities: { cup: 0.75 } }, false))
      .toBe('0.75 cup');
  });

  it('merges repeated items ignoring case and accents, and skips exact pantry matches without partial collisions', () => {
    const list = buildGroceryList(
      [['Huevos', 'Arroz integral', 'Espinaca', 'Leche de coco'], ['huevos', 'Limón']],
      ['arroz', 'leche', 'arroz integral'],
    );
    expect(list.map((i) => i.label)).toEqual(['Espinaca', 'Huevos', 'Leche de coco', 'Limón']);
    expect(list.find((i) => i.key === 'huevo')?.count).toBe(2);
  });
});

describe('groceryLabel', () => {
  it('drops preparation and size words', () => {
    expect(groceryLabel('zanahoria picada')).toBe('Zanahoria');
    expect(groceryLabel('cebolla roja grande en juliana fina')).toBe('Cebolla roja');
    expect(groceryLabel('zanahoria cruda rallada')).toBe('Zanahoria');
    expect(groceryLabel('cebolla finamente picada')).toBe('Cebolla');
    expect(groceryLabel('harina de arroz o harina de trigo')).toBe('Harina de arroz');
    expect(groceryLabel('jugo de 5 limones')).toBe('Limones');
    expect(groceryLabel('diente de ajo')).toBe('Ajo');
    expect(groceryLabel('aceite de oliva extra virgen')).toBe('Aceite');
  });
  it('merges lemon juice, whole lemons and every oil into one line each', () => {
    const list = buildGroceryList([['jugo de 5 limones', 'aceite de oliva'], ['limón', 'aceite vegetal', 'aceite']], []);
    expect(list.map((i) => i.label).sort()).toEqual(['Aceite', 'Limón'].sort());
  });
  it('merges the same vegetable written several ways', () => {
    const list = buildGroceryList([['zanahoria picada', '2 zanahorias'], ['zanahoria en cubos']], []);
    expect(list).toHaveLength(1);
    expect(list[0].count).toBe(2); // counted once per meal
  });
  it('consolidates 1 tomate, tomates, 500g de tomates and queso without repeats and skips agua tibia', () => {
    const list = buildGroceryList(
      [
        ['1 tomate', '30g de queso', '1-2 cucharadas de agua tibia si es necesario'],
        ['tomates en rodajas', 'queso rallado', '250ml de agua'],
        ['500g de tomates muy maduros', '1/2 taza de queso fresco', 'agua tibia'],
      ],
      [],
    );
    expect(list.map((i) => i.label)).toEqual(['Queso', 'Tomate']);
    expect(list.find((i) => i.key === 'tomate')?.count).toBe(3);
    expect(list.find((i) => i.key === 'queso')?.count).toBe(3);
    expect(list.find((i) => i.key.includes('agua'))).toBeUndefined();
  });
});
describe('parsePlanJson', () => {
  const ids = new Set(['v1']);
  it('keeps valid rows and drops invalid ones', () => {
    const plan = parsePlanJson(
      JSON.stringify({
        meals: [
          { day: 0, slot: 'lunch', title: 'Ensalada', ingredients: ['lechuga', ''] },
          { day: 9, slot: 'lunch', title: 'x', ingredients: [] },
          { day: 1, slot: 'brunch', title: 'x', ingredients: [] },
          { day: 0, slot: 'lunch', title: 'duplicado', ingredients: [] },
        ],
        workouts: [
          { day: 0, kind: 'video', videoId: 'v1', title: 'Yoga', durationMinutes: 20 },
          { day: 1, kind: 'video', videoId: 'unknown', title: 'Falso', durationMinutes: 20 },
          { day: 2, kind: 'rest', videoId: null, title: 'Descanso', durationMinutes: 30 },
        ],
      }),
      ids,
    );
    expect(plan.meals).toEqual([{ day: 0, slot: 'lunch', title: 'Ensalada', ingredients: ['lechuga'] }]);
    expect(plan.workouts.map((w) => [w.day, w.kind, w.durationMinutes])).toEqual([[0, 'video', 20], [2, 'rest', null]]);
  });
  it('returns an empty plan for invalid JSON', () => {
    expect(parsePlanJson('nope', ids)).toEqual({ meals: [], workouts: [] });
  });
});

import { buildPlanFromRecipes, ingredientName } from './fromRecipes';

describe('ingredientName', () => {
  it('drops quantities, units and "de"', () => {
    expect(ingredientName('200 g de lentejas')).toBe('lentejas');
    expect(ingredientName('2 huevos')).toBe('huevos');
    expect(ingredientName('1 cup oats (rolled)')).toBe('oats');
    expect(ingredientName('Huevos')).toBe('Huevos');
  });
});

describe('buildPlanFromRecipes', () => {
  const mk = (id: string, tag: string, ing: string[] = ['2 huevos']) => ({ id, title: id, ingredients: ing, tags: [tag] });
  const base = { pantry: [], avoid: [], likes: [], random: () => 0.5 };

  it('fills every slot, avoids repeats while candidates remain and reports gaps', () => {
    const recipes = [mk('a', 'Desayuno'), mk('b', 'Desayuno'), mk('c', 'Almuerzo'), mk('d', 'Cena')];
    const r = buildPlanFromRecipes(recipes, base);
    expect(r.meals.filter((m) => m.slot === 'breakfast')).toHaveLength(7);
    expect(r.meals.slice(0, 0)).toEqual([]);
    const firstTwo = r.meals.filter((m) => m.slot === 'breakfast').slice(0, 2).map((m) => m.title);
    expect(new Set(firstTwo).size).toBe(2);
    expect(r.missing.filter((m) => m.slot === 'snack')).toHaveLength(7);
  });

  it('skips avoided foods and slots already taken', () => {
    const r = buildPlanFromRecipes([mk('a', 'Almuerzo', ['pollo asado']), mk('b', 'Almuerzo', ['lentejas'])], {
      ...base,
      avoid: ['pollo'],
      taken: new Set(['0-lunch']),
    });
    expect(r.meals.some((m) => m.title === 'a')).toBe(false);
    expect(r.meals.some((m) => m.day === 0 && m.slot === 'lunch')).toBe(false);
  });
});
