import { describe, it, expect, beforeEach } from 'vitest';
import { installBrowser } from '../../test/hookHarness';
import { readNutritionLocal, writeNutritionLocal } from './nutritionLocal';

let storage: ReturnType<typeof installBrowser>;
beforeEach(() => { storage = installBrowser(); });

describe('nutritionLocal', () => {
  it('B reads nothing of A\'s height or meal settings', () => {
    writeNutritionLocal('a', 'heightCm', 170);
    writeNutritionLocal('a', 'mealsPerDay', 3);
    writeNutritionLocal('a', 'firstMealTime', '07:30');
    expect(readNutritionLocal('a')).toEqual({ heightCm: 170, mealsPerDay: 3, firstMealTime: '07:30' });
    expect(readNutritionLocal('b')).toEqual({});
  });

  it('guests read and store nothing', () => {
    writeNutritionLocal(null, 'heightCm', 170);
    expect(storage.keys()).toEqual([]);
    expect(readNutritionLocal(null)).toEqual({});
  });

  it('ignores invalid stored values and removes with null', () => {
    storage.setItem('cs:u:a:user_height_cm', '90');
    storage.setItem('cs:u:a:meals_per_day', '5');
    storage.setItem('cs:u:a:first_meal_time', '"7am"');
    // Weight is no longer kept on the device: an old stored value is ignored.
    storage.setItem('cs:u:a:user_weight_kg', '80');
    expect(readNutritionLocal('a')).toEqual({});
    writeNutritionLocal('a', 'heightCm', 170);
    writeNutritionLocal('a', 'heightCm', null);
    expect(storage.getItem('cs:u:a:user_height_cm')).toBeNull();
  });
});
