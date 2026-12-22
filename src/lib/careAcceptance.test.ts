import { describe, expect, it } from 'vitest';
import { evaluateRecipeAvailability, type PantryAvailabilityInput } from '@/lib/planner/availability';
import {
  applyMovementEntriesLocally,
  buildShareableShoppingText,
  buildUndoEntries,
  consolidateShoppingList,
  prepareCookUsage,
  type ShoppingPantryInput,
} from '@/lib/planner/shopping';
import { aggregateIntakeRange, buildRepeatMealDraft, type MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import {
  completeAllRoutineStepsSnapshot,
  resolveRoutineHabit,
  summarizeRoutineLog,
  toggleRoutineStepSnapshot,
} from '@/lib/skincare/skincare';
import { deriveHabitValueForDate, evaluateHabitOnDate } from '@/lib/habits/habits';
import { buildTodayAgenda } from '@/lib/today/todayAgenda';
import { DEFAULT_CARE_PREFS, parseCarePrefs } from '@/lib/carePrefs';
import type { Habit, HabitLog } from '@/types';

const USER_ID = 'u-accept';
const TODAY = '2026-12-21';
const TOMORROW = '2026-12-22';

const makePantry = (
  name: string,
  numericQty: number | null,
  unit: string | null = 'u',
  stockStatus: 'in_stock' | 'low' | 'out' = 'in_stock',
): PantryAvailabilityInput & ShoppingPantryInput => ({
  name,
  quantity: numericQty != null ? `${numericQty} ${unit ?? ''}`.trim() : null,
  numericQty,
  unit,
  stockStatus,
  expiresAt: null,
  location: 'fridge',
  minQty: null,
});

describe('Block 14 · Recorrido final de aceptación', () => {
  it('1-2. cocina, receta con faltante, compras sin privados, reposición y receta disponible', () => {
    const initialPantry = [makePantry('lechuga', 1, 'u'), makePantry('tomate', 2, 'u')];
    const recipeIngredients = ['1 lechuga', '2 tomate', '1 aguacate'];

    const before = evaluateRecipeAvailability(recipeIngredients, initialPantry, {
      today: TODAY,
      baseServings: 1,
      desiredServings: 1,
    });
    expect(before.pendingPurchaseCount).toBe(1);
    expect(before.missing[0]?.key).toContain('aguacate');

    const shopping = consolidateShoppingList({
      meals: [],
      pantry: initialPantry,
      manualItems: [
        {
          id: 'm1',
          weekStart: '2026-12-21',
          itemKey: 'aguacate',
          label: 'Aguacate',
          source: 'recipe',
          quantity: 1,
          unit: 'u',
          department: 'Verduras',
          checked: false,
          isPrivate: false,
          extraPurchase: false,
        },
        {
          id: 'm2',
          weekStart: '2026-12-21',
          itemKey: 'serum_vit_c',
          label: 'Sérum vitamina C',
          source: 'restock',
          quantity: 1,
          unit: 'u',
          department: 'Cuidado personal',
          checked: false,
          isPrivate: true,
          extraPurchase: false,
        },
      ],
      today: TODAY,
    });

    const shared = buildShareableShoppingText(
      shopping,
      new Set(['aguacate', 'serum_vit_c']),
      {},
      true,
    );
    expect(shared.toLowerCase()).toContain('aguacate');
    expect(shared.toLowerCase()).not.toContain('sérum');

    const restocked = applyMovementEntriesLocally(initialPantry, [
      { name: 'aguacate', itemKey: 'aguacate', deltaQty: 1, unit: 'u', location: 'fridge' },
    ]);
    const after = evaluateRecipeAvailability(recipeIngredients, restocked, {
      today: TODAY,
      baseServings: 1,
      desiredServings: 1,
    });
    expect(after.pendingPurchaseCount).toBe(0);
    expect(after.missing).toHaveLength(0);
  });

  it('3. preparar dos porciones, registrar una y repetir ayer sin descontar stock ni copiar foto', () => {
    const pantry = [makePantry('tomate', 4, 'u')];
    const cookPlan = prepareCookUsage(['2 tomate'], pantry, 2, TODAY);
    const cookEntries = cookPlan
      .filter((c) => c.deductQty > 0 && !c.incompatibleUnit)
      .map((c) => ({
        name: c.pantryName ?? c.label,
        itemKey: c.key,
        deltaQty: -c.deductQty,
        unit: c.unit,
        location: 'fridge' as const,
      }));
    const afterCook = applyMovementEntriesLocally(pantry, cookEntries);
    expect(afterCook[0].numericQty).toBe(0);

    // Undo restores stock cleanly.
    const reverted = applyMovementEntriesLocally(afterCook, buildUndoEntries(cookEntries));
    expect(reverted[0].numericQty).toBe(4);

    const day1Intake: MealIntakeRecord = {
      id: 'm-day1',
      created_at: '2026-12-21T13:00:00.000Z',
      thumbnail: 'data:image/jpeg;base64,ABC',
      result: {
        name: 'Ensalada fresca',
        summary: 'Ensalada fresca',
        foods: [],
        calories: { min: 400, max: 400 },
        macros: {
          protein: { min: 12, max: 12 },
          carbs: { min: 25, max: 25 },
          fat: { min: 28, max: 28 },
        },
        micronutrients: [],
        score: null,
        protein: null,
        suggestions: [],
      },
      raw: null,
      status: 'confirmed',
      consumed_date: TODAY,
      consumed_time: '13:00',
      slot: 'lunch',
      source: 'photo',
      title: 'Ensalada fresca',
      servings: 1,
    };

    const repeatedDraft = buildRepeatMealDraft(day1Intake, TOMORROW, '13:30');
    expect(repeatedDraft.consumed_date).toBe(TOMORROW);
    expect(repeatedDraft.source).toBe('repeat');
    expect('thumbnail' in repeatedDraft ? repeatedDraft.thumbnail : null).toBeNull();

    const day1Totals = aggregateIntakeRange([day1Intake], TODAY, TODAY);
    expect(day1Totals.total.count).toBe(1);
    expect(day1Totals.total.calories).toBe(400);
  });

  it('4. rutina de piel nocturna vinculada se ve una sola vez en Hoy y sin entrenamientos ocultos', () => {
    const pmHabit: Habit = {
      id: 'h-skin-pm',
      user_id: USER_ID,
      name: 'Rutina PM',
      type: 'custom',
      goal: 1,
      unit: 'rutina',
      active: true,
      tracking_mode: 'routine',
      time_of_day: 'evening',
      linked_activity_type: 'skincare',
      linked_activity_id: 'evening',
      linked_activity_rule: 'routine_done',
    };

    const resolved = resolveRoutineHabit([pmHabit], 'evening');
    expect(resolved.needsLinkMigration).toBe(false);
    expect(resolved.ambiguousCandidates).toHaveLength(0);
    expect(resolved.habit?.id).toBe('h-skin-pm');

    const partial = toggleRoutineStepSnapshot(
      [
        { id: 's1', label: 'Limpiador', done: false },
        { id: 's2', label: 'Hidratante', done: false },
      ],
      's1',
    );
    expect(partial.status).toBe('partial');

    const completed = completeAllRoutineStepsSnapshot(partial.steps);
    expect(completed.status).toBe('done');

    const log: HabitLog = {
      id: 'l1',
      user_id: USER_ID,
      habit_id: 'h-skin-pm',
      date: TODAY,
      value: 1,
      completed: true,
      status: completed.status,
      step_details: completed.steps,
    };
    const summary = summarizeRoutineLog(log);
    expect(summary.doneCount).toBe(2);
    expect(summary.totalCount).toBe(2);

    const prefs = parseCarePrefs({
      ...DEFAULT_CARE_PREFS,
      nutritionEnabled: true,
      movementEnabled: false,
      skinEnabled: true,
      habitsEnabled: false,
    });
    const agenda = buildTodayAgenda({
      date: TODAY,
      lang: 'es',
      carePrefs: prefs,
      habits: [pmHabit],
      habitLogs: [log],
      workout: { id: 'w1', date: TODAY, kind: 'custom', title: 'Fuerza', done: false } as any,
      meals: [],
      medications: [],
      checkinLogged: true,
      hideNumbers: false,
      difficultDay: false,
      hideTodayNumbersDuplicates: true,
    });
    expect(agenda.filter((a) => a.source === 'habit' && a.refId === 'h-skin-pm')).toHaveLength(1);
    expect(agenda.some((a) => a.source === 'workout')).toBe(false);
  });

  it('5. dos caminatas de 10 min completan 20 min; borrar una lo deja parcial y renombrar conserva vínculo', () => {
    const walkHabit: Habit = {
      id: 'h-walk',
      user_id: USER_ID,
      name: 'Caminar 20 minutos',
      type: 'custom',
      goal: 20,
      unit: 'min',
      active: true,
      tracking_mode: 'quantity',
      linked_activity_type: 'workout',
      linked_activity_id: 'walk',
      linked_activity_rule: 'sum_duration',
    };

    const twoWalks = [
      { id: 'w1', date: TODAY, exercise: 'Caminata', source: 'free' as const, refId: 'walk', durationMinutes: 10 },
      { id: 'w2', date: TODAY, exercise: 'Caminata', source: 'free' as const, refId: 'walk', durationMinutes: 10 },
    ];
    const derivedFull = deriveHabitValueForDate(walkHabit, TODAY, { workouts: twoWalks });
    expect(derivedFull).toBe(20);
    expect(evaluateHabitOnDate(walkHabit, TODAY, [], { workouts: twoWalks }).status).toBe('done');

    const derivedOne = deriveHabitValueForDate(walkHabit, TODAY, { workouts: [twoWalks[0]] });
    expect(derivedOne).toBe(10);
    expect(evaluateHabitOnDate(walkHabit, TODAY, [], { workouts: [twoWalks[0]] }).status).toBe('partial');

    const renamed: Habit = { ...walkHabit, name: 'Paseo diario' };
    expect(deriveHabitValueForDate(renamed, TODAY, { workouts: twoWalks })).toBe(20);
  });
});
