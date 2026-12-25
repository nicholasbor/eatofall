import { describe, expect, it } from '@jest/globals';

import type { Batch, Recipe } from '../api';
import { batchWarnings, dayChoices, hasRiceOrPasta, needsFreezing, portionNote, portionsOn, slotsInDay } from './batch';

const RECIPE: Recipe = {
  recipe_id: 7,
  name: 'Curry',
  cuisine: 'Indian',
  servings: 1,
  ingredients: [],
  steps: ['Simmer'],
  prep_minutes: 40,
  nutrition: { kcal: 520, protein_g: 30, fat_g: 15, carbs_g: 60 },
  liked: false,
  saved: false,
};
const COOKED = '2026-12-25';
const withFood = (name: string, food_name = name) => ({
  ...RECIPE,
  ingredients: [{ name, food_id: 1, food_name, grams: 100 }],
});
const CURRY = withFood('chickpeas');
const FRIED_RICE = withFood('white rice', 'Rice, white, uncooked');

describe('rice and pasta', () => {
  it('finds them by the everyday name or the database name', () => {
    for (const name of ['brown rice', 'Pasta, white wheat flour, dry', 'egg noodles', 'lasagne sheets']) {
      expect(hasRiceOrPasta(withFood(name))).toBe(true);
    }
    expect(hasRiceOrPasta(withFood('basmati', 'Rice, basmati'))).toBe(true);
  });

  it('isn’t fooled by other foods made from rice', () => {
    for (const name of ['rice vinegar', 'rice bran oil', 'Oil, rice bran', 'Flour, rice', 'licorice']) {
      expect(hasRiceOrPasta(withFood(name))).toBe(false);
    }
  });
});

describe('needsFreezing', () => {
  it('allows 3 days in the fridge, but only 2 for rice and pasta', () => {
    expect(needsFreezing(CURRY, COOKED, '2026-12-28')).toBe(false);
    expect(needsFreezing(CURRY, COOKED, '2026-12-29')).toBe(true);
    expect(needsFreezing(FRIED_RICE, COOKED, '2026-12-27')).toBe(false);
    expect(needsFreezing(FRIED_RICE, COOKED, '2026-12-28')).toBe(true);
  });

  it('says so on the day the portion is eaten', () => {
    expect(portionNote(CURRY, COOKED, '2026-12-27')).toBe('Batch portion, cooked 25/12/2026.');
    expect(portionNote(CURRY, COOKED, '2026-12-30')).toBe('Batch portion, cooked 25/12/2026. Eat it only if it was frozen.');
  });
});

describe('batchWarnings', () => {
  const lunch = (eat_on: string) => ({ eat_on, slot: 'lunch' as const });

  it('is quiet when everything keeps and fits', () => {
    expect(batchWarnings(CURRY, COOKED, [lunch('2026-12-26'), lunch('2026-12-28')], 2000)).toEqual([]);
  });

  it('names the portions to freeze', () => {
    expect(batchWarnings(FRIED_RICE, COOKED, [lunch('2026-12-26'), lunch('2026-12-28')], 2000)).toEqual([
      'Cooked rice and pasta keep for 2 days in the fridge. Freeze this portion on the day you cook: Monday 28 December, lunch.',
    ]);
    const [text] = batchWarnings(CURRY, COOKED, [lunch('2026-12-29'), lunch('2026-12-30')], 2000);
    expect(text).toContain('Cooked food keeps for 3 days');
    expect(text).toContain('these portions');
  });

  it('warns when one portion is more than 60% of the day', () => {
    const big = { ...CURRY, nutrition: { ...CURRY.nutrition, kcal: 1300 } };
    expect(batchWarnings(big, COOKED, [], 2000)[0]).toContain('65% of your daily target');
    expect(batchWarnings(big, COOKED, [], 2200)).toEqual([]); // 59%
    expect(batchWarnings(big, COOKED, [], null)).toEqual([]);
  });
});

describe('choosing days', () => {
  const batch: Batch = {
    batch_id: 1,
    cooked_on: COOKED,
    recipe: RECIPE,
    portions: [
      { eat_on: '2026-12-26', slot: 'lunch', position: 1 },
      { eat_on: '2026-12-27', slot: 'dinner', position: 1 },
    ],
  };

  it('offers the user’s own meals', () => {
    expect(slotsInDay(1, 0)).toEqual(['dinner']);
    expect(slotsInDay(2, 0)).toEqual(['lunch', 'dinner']);
    expect(slotsInDay(3, 2)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
  });

  it('offers a week, without the slots another batch has', () => {
    const days = dayChoices(COOKED, ['lunch', 'dinner'], [batch]);
    expect(days).toHaveLength(7);
    expect(days[0]).toEqual({ date: COOKED, free: ['lunch', 'dinner'], taken: [] });
    expect(days[1]).toEqual({ date: '2026-12-26', free: ['dinner'], taken: ['Lunch'] });
  });

  it('finds a day’s portions', () => {
    expect(portionsOn([batch], '2026-12-27')).toEqual([{ eat_on: '2026-12-27', slot: 'dinner', position: 1, batch }]);
    expect(portionsOn([batch], '2026-12-28')).toEqual([]);
  });
});
