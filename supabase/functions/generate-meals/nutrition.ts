// Calories and macros from grams and the foods table: the only place the
// app's nutrition numbers come from (CLAUDE.md rule 1).

import type { Food, Macros } from "./types.ts";

export const ZERO: Macros = { kcal: 0, protein_g: 0, fat_g: 0, carbs_g: 0 };

/** Nutrition in `grams` of one food. */
export function nutritionOf(food: Food, grams: number): Macros {
  const f = grams / 100;
  return {
    kcal: food.kcal_per_100g * f,
    protein_g: food.protein_g_per_100g * f,
    fat_g: food.fat_g_per_100g * f,
    carbs_g: food.carbs_g_per_100g * f,
  };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return {
    kcal: a.kcal + b.kcal,
    protein_g: a.protein_g + b.protein_g,
    fat_g: a.fat_g + b.fat_g,
    carbs_g: a.carbs_g + b.carbs_g,
  };
}

export function divideMacros(m: Macros, by: number): Macros {
  return { kcal: m.kcal / by, protein_g: m.protein_g / by, fat_g: m.fat_g / by, carbs_g: m.carbs_g / by };
}

/** Total nutrition of a list of ingredients. */
export function totalOf(items: { food: Food; grams: number }[]): Macros {
  return items.reduce((sum, i) => addMacros(sum, nutritionOf(i.food, i.grams)), ZERO);
}

/** Rounded for showing and saving: kcal to whole numbers, grams to 1 decimal place. */
export function roundMacros(m: Macros): Macros {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { kcal: Math.round(m.kcal), protein_g: r1(m.protein_g), fat_g: r1(m.fat_g), carbs_g: r1(m.carbs_g) };
}

/**
 * How far each value is from its target, as a fraction: 0.04 = 4% over,
 * -0.1 = 10% under. A target of 0 counts as on target.
 */
export function deviation(actual: Macros, target: Macros): Macros {
  const d = (a: number, t: number) => (t === 0 ? 0 : (a - t) / t);
  return {
    kcal: d(actual.kcal, target.kcal),
    protein_g: d(actual.protein_g, target.protein_g),
    fat_g: d(actual.fat_g, target.fat_g),
    carbs_g: d(actual.carbs_g, target.carbs_g),
  };
}
