import type { Recipe } from '../api';

export const RECIPE: Recipe = {
  recipe_id: 7,
  name: 'Banana porridge',
  cuisine: 'Australian',
  servings: 1,
  ingredients: [
    { name: 'rolled oats', food_id: 1, food_name: 'Oats, rolled, uncooked', grams: 80 },
    { name: 'banana', food_id: 3, food_name: 'Banana, raw', grams: 100 },
  ],
  steps: ['Simmer the oats', 'Top with banana'],
  prep_minutes: 10,
  nutrition: { kcal: 520, protein_g: 15, fat_g: 9, carbs_g: 80 },
  liked: false,
  saved: false,
};
