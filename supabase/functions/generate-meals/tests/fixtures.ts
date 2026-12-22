// Made-up foods for the tests (values per 100 g, roughly like FSANZ).
import type { Food, Preferences } from "../types.ts";

const food = (
  id: number,
  name: string,
  kcal: number,
  p: number,
  f: number,
  c: number,
  groups: string[] = [],
  each: number | null = null,
): Food => ({
  food_id: id,
  food_name: name,
  kcal_per_100g: kcal,
  protein_g_per_100g: p,
  fat_g_per_100g: f,
  carbs_g_per_100g: c,
  food_groups: groups,
  each_g: each,
  packaged: false,
  ingredients_text: null,
});

export const FOODS: Record<string, Food> = {
  "rolled oats": food(1, "Oats, rolled, uncooked", 380, 11, 8, 57, ["gluten"]),
  "greek yoghurt": food(2, "Yoghurt, Greek style, plain", 130, 9, 9, 4, ["dairy", "lactose"]),
  "banana": food(3, "Banana, cavendish, peeled, raw", 90, 1.2, 0.3, 20),
  "chicken breast": food(4, "Chicken, breast, lean flesh, raw", 106, 23, 1.2, 0, ["meat", "poultry"]),
  "brown rice": food(5, "Rice, brown, uncooked", 360, 7.5, 2.5, 75),
  "broccoli": food(6, "Broccoli, raw", 30, 3.6, 0.4, 2),
  "eggs": food(7, "Egg, chicken, whole, raw", 135, 12.5, 9, 0.3, ["egg"], 50),
  "olive oil": food(8, "Oil, olive", 880, 0, 100, 0),
  "almonds": food(9, "Almond, with skin, raw", 610, 20, 52, 5, ["tree_nut"]),
  "milk": food(10, "Milk, cow, fluid, regular fat", 64, 3.4, 3.5, 4.9, ["dairy", "lactose"]),
  "water": food(11, "Water, tap", 0, 0, 0, 0),
  "salt": food(12, "Salt, table", 0, 0, 0, 0),
  "black pepper": food(13, "Pepper, black, ground", 250, 10, 3, 40),
};

/** A fake matchFoods: knows the foods above, nothing else. */
export function fakeMatch(names: string[]): Promise<Map<string, Food | null>> {
  return Promise.resolve(new Map(names.map((n) => [n, FOODS[n.toLowerCase()] ?? null])));
}

export const NO_PREFS: Preferences = { cuisine_like: [], cuisine_dislike: [], exclude_food: [], exclude_group: [] };
