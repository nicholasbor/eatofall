// A real day from the first live run (11 Dec 2026, plan 3), with the real
// FSANZ values for each food. Before macro fitting this day was fat +18%,
// carbs -14%, protein -11%. These tests check the fit pulls it within ±5%
// without changing any recipe beyond recognition.

import { assert, assertEquals } from "@std/assert";
import { generatePlan, type PlanInput } from "../plan.ts";
import type { AiMeal } from "../recipeSchema.ts";
import type { Food } from "../types.ts";
import { NO_PREFS } from "./fixtures.ts";

const f = (
  id: number,
  name: string,
  kcal: number,
  p: number,
  fat: number,
  c: number,
  groups: string[] = [],
  each: number | null = null,
): Food => ({
  food_id: id,
  food_name: name,
  kcal_per_100g: kcal,
  protein_g_per_100g: p,
  fat_g_per_100g: fat,
  carbs_g_per_100g: c,
  food_groups: groups,
  each_g: each,
  packaged: false,
  ingredients_text: null,
});

// From match_ingredients() on the real FSANZ data
const REAL: Record<string, Food> = {
  "rolled oats": f(289, "Oats, rolled, uncooked", 373.8, 12.2, 9.5, 54.5, ["gluten"]),
  "milk": f(470, "Milk, cow, fluid, regular fat (~3.5%)", 64.5, 3.3, 3.4, 5.4, ["dairy", "lactose"]),
  "banana": f(606, "Banana, cavendish, peeled, raw", 95.4, 1.4, 0.2, 19.9, [], 120),
  "greek yoghurt": f(491, "Yoghurt, natural, regular fat (~3%)", 73.1, 5.1, 3.2, 5.0, ["dairy", "lactose"]),
  "almonds": f(1134, "Nut, almond, with skin, raw, unsalted", 570.3, 19.7, 50.5, 5.4, ["tree_nut"]),
  "chicken breast": f(1021, "Chicken, breast, lean flesh, raw", 98.5, 22.5, 0.8, 0, ["meat", "poultry"]),
  "pasta": f(361, "Pasta, white wheat flour, dry", 348.5, 12.7, 1.4, 68.5, ["gluten"]),
  "tinned tomatoes": f(1573, "Tomato, whole, canned in tomato juice, undrained", 18.9, 0.9, 0, 3.0),
  "spinach": f(1545, "Spinach, baby, fresh, raw", 16.3, 2.8, 0, 0),
  "onion": f(1474, "Onion, mature, brown skinned, peeled, raw", 32.5, 1.3, 0, 5.8, [], 150),
  "garlic": f(1450, "Garlic, peeled, fresh, raw", 124.8, 6.1, 2.8, 10.2),
  "olive oil": f(565, "Oil, olive", 883.1, 0, 99.9, 0),
  "water": f(119, "Water, tap", 0, 0, 0, 0),
  "salt": f(20, "Salt, table, iodised", 0, 0, 0, 0),
  "black pepper": f(14, "Pepper, black, ground", 276.3, 10.4, 3.3, 38.6),
  "beef mince": f(791, "Beef, mince, regular fat, raw", 169.7, 22.4, 8.9, 0, ["meat", "red_meat"]),
  "sweet potato": f(1557, "Sweet potato, orange flesh, peeled, fresh, raw", 65.2, 1.4, 0.2, 13.2),
  "apple": f(599, "Apple, red skin, unpeeled, raw", 57.8, 0.2, 0, 13.1, [], 150),
};

const meal = (slot: AiMeal["slot"], name: string, ingredients: [string, number][]): AiMeal => ({
  slot,
  name,
  cuisine: "",
  servings: 1,
  ingredients: ingredients.map(([n, grams]) => ({ name: n, grams })),
  steps: ["Cook it"],
  prep_minutes: 10,
});

const PLAN_3: AiMeal[] = [
  meal("breakfast", "Banana almond porridge", [["rolled oats", 45], ["milk", 185], ["banana", 75], [
    "greek yoghurt",
    110,
  ], ["almonds", 10]]),
  meal("lunch", "Chicken and tomato pasta", [
    ["chicken breast", 145],
    ["pasta", 85],
    ["tinned tomatoes", 195],
    ["spinach", 60],
    ["onion", 50],
    ["garlic", 5],
    ["olive oil", 10],
    ["water", 965],
    ["salt", 2],
    ["black pepper", 1],
  ]),
  meal("dinner", "Beef and sweet potato skillet", [
    ["beef mince", 215],
    ["sweet potato", 265],
    ["onion", 65],
    ["garlic", 5],
    ["tinned tomatoes", 160],
    ["spinach", 65],
    ["olive oil", 10],
    ["salt", 2],
    ["black pepper", 1],
  ]),
  meal("snack", "Yoghurt with apple and almonds", [["greek yoghurt", 120], ["apple", 80], ["almonds", 10]]),
];

const REQUEST: PlanInput = {
  plan_date: "2026-12-12",
  target: { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 },
  meals_per_day: 3,
  snacks_per_day: 1,
  pantry: Object.keys(REAL).filter((n) => !["water", "salt", "black pepper"].includes(n)),
  preferences: NO_PREFS,
};

const deps = {
  matchFoods: (names: string[]) => Promise.resolve(new Map(names.map((n) => [n, REAL[n] ?? null]))),
  writeMeals: () => Promise.resolve({ ok: true as const, plan: { meals: PLAN_3 } }),
};

Deno.test("real day: macro fitting brings protein, fat and carbs within ±5%", async () => {
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok, JSON.stringify(r));
  assert(Math.abs(r.deviation.kcal) <= 0.05, `kcal ${r.deviation.kcal}`);
  assert(Math.abs(r.deviation.protein_g) <= 0.05, `protein ${r.deviation.protein_g}`);
  assert(Math.abs(r.deviation.fat_g) <= 0.05, `fat ${r.deviation.fat_g}`);
  assert(Math.abs(r.deviation.carbs_g) <= 0.05, `carbs ${r.deviation.carbs_g}`);
});

Deno.test("real day: every meal keeps roughly its calorie share and its ingredients", async () => {
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok);
  const shares = [500, 600, 700, 200];
  r.meals.forEach((m, i) => {
    assert(Math.abs(m.nutrition.kcal - shares[i]) / shares[i] <= 0.15, `${m.slot} is ${m.nutrition.kcal} kcal`);
    assertEquals(m.ingredients.map((x) => x.name), PLAN_3[i].ingredients.map((x) => x.name));
  });
  // Salt, pepper and water are left exactly as the AI wrote them
  const lunch = r.meals[1].ingredients;
  assertEquals(lunch.find((x) => x.name === "salt")?.grams, 2);
  assertEquals(lunch.find((x) => x.name === "water")?.grams, 965);
});
