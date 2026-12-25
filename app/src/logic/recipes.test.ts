import { describe, expect, it } from '@jest/globals';

import { capitalise, foodDetail, formatGrams, gramsForServings, slotLabel } from './recipes';
import { longDate, todayIso } from './today';

describe('recipe helpers', () => {
  it('scales ingredients with the servings', () => {
    expect(gramsForServings(150, 1, 3)).toBe(450);
    expect(gramsForServings(450, 3, 1)).toBe(150);
    expect(gramsForServings(1, 4, 1)).toBe(1); // a pinch never becomes nothing
  });

  it('formats amounts', () => {
    expect(formatGrams(85)).toBe('85 g');
    expect(formatGrams(1250)).toBe('1.25 kg');
    expect(formatGrams(2000)).toBe('2 kg');
  });

  it('numbers snacks only when there are several', () => {
    expect(slotLabel('snack', 1, 1)).toBe('Snack');
    expect(slotLabel('snack', 2, 2)).toBe('Snack 2');
    expect(slotLabel('dinner', 1, 2)).toBe('Dinner');
    expect(capitalise('')).toBe('');
  });

  it('shows calories for packaged foods, and the full name of plain ones when it says more', () => {
    const food = { name: 'greek yoghurt', food_name: 'Yoghurt, Greek style, plain', packaged: false, kcal_per_100g: 129.6 };
    expect(foodDetail(food)).toBe('Yoghurt, Greek style, plain');
    expect(foodDetail({ ...food, food_name: food.name })).toBeNull();
    expect(foodDetail({ ...food, packaged: true })).toBe('Packaged, 130 kcal per 100 g');
  });
});

describe('dates', () => {
  it('uses the phone’s own calendar', () => {
    expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('writes a date in words', () => {
    expect(longDate('2026-12-22')).toBe('Tuesday 22 December');
  });
});
