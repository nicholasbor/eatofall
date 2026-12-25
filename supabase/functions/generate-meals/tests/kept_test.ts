// Tests for swapping one meal: the other meals stay, and the day stays within ±5%.

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { fromBatches, keptExclusion, type KeptMeal, keptTotal, openSlots, splitForSwap } from "../kept.ts";
import { generatePlan, type PlanDeps, type PlanInput } from "../plan.ts";
import type { AiMeal } from "../recipeSchema.ts";
import { fakeMatch, FOODS, NO_PREFS } from "./fixtures.ts";

const TARGET = { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 };
const kept = (slot: KeptMeal["slot"], kcal: number, p: number, f: number, c: number, position = 1): KeptMeal => ({
  slot,
  position,
  recipe_id: 1,
  name: `Kept ${slot}`,
  ingredients: [{ name: "milk", food_id: 10, food_name: "Milk", grams: 100 }],
  nutrition: { kcal, protein_g: p, fat_g: f, carbs_g: c },
});
const BREAKFAST = kept("breakfast", 500, 30, 15, 60);
const LUNCH = kept("lunch", 600, 50, 18, 60);
const SNACK = kept("snack", 200, 10, 8, 22);
const DINNER_SWAP: PlanInput = {
  plan_date: "2026-12-25",
  target: TARGET,
  meals_per_day: 3,
  snacks_per_day: 1,
  pantry: ["chicken breast", "brown rice", "broccoli", "olive oil", "almonds"],
  preferences: NO_PREFS,
  kept: [BREAKFAST, LUNCH, SNACK],
  only: { slot: "dinner", position: 1 },
};
const CHICKEN: AiMeal = {
  slot: "dinner",
  name: "Chicken and rice",
  cuisine: "",
  servings: 1,
  ingredients: [
    { name: "chicken breast", grams: 200 },
    { name: "brown rice", grams: 90 },
    { name: "olive oil", grams: 12 },
  ],
  steps: ["Cook the rice", "Pan-fry the chicken in the oil"],
  prep_minutes: 25,
};

function ai(...answers: AiMeal[][]): PlanDeps & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    prompts,
    matchFoods: fakeMatch,
    writeMeals: (_system, user) => {
      prompts.push(user);
      return Promise.resolve({ ok: true, plan: { meals: answers.shift() ?? [] } });
    },
  };
}

Deno.test("a swap asks for one meal the size of what's left, and only returns that one", async () => {
  const deps = ai([CHICKEN]);
  const r = await generatePlan(DINNER_SWAP, deps);
  assert(r.ok, JSON.stringify(r));
  assertStringIncludes(deps.prompts[0], '- dinner (slot "dinner"): about 700 kcal, 60 g protein, 19 g fat, 73 g carbs');
  assertEquals(deps.prompts[0].includes("lunch"), false);
  assertEquals(r.meals.map((m) => m.slot), ["dinner"]);
  // The total is the kept meals plus the new one, and the whole day is within 5%
  const used = keptTotal(DINNER_SWAP.kept!);
  assertEquals(r.totals.kcal, used.kcal + r.meals[0].nutrition.kcal);
  for (const d of Object.values(r.deviation)) assert(Math.abs(d) <= 0.05, JSON.stringify(r.deviation));
});

Deno.test("a new meal that would push the day outside 5% is never accepted", async () => {
  const fatty: AiMeal = {
    ...CHICKEN,
    name: "Almond rice",
    ingredients: [{ name: "almonds", grams: 90 }, { name: "brown rice", grams: 40 }],
    steps: ["Cook the rice", "Top with the almonds"],
  };
  const r = await generatePlan(DINNER_SWAP, ai([fatty], [fatty], [fatty]));
  assert(!r.ok);
  assertStringIncludes(r.message, "too little protein");
});

Deno.test("a swap never takes the day under the safe minimum", async () => {
  const r = await generatePlan({ ...DINNER_SWAP, min_kcal: 1990 }, ai([CHICKEN]));
  assert(r.ok, JSON.stringify(r));
  assert(r.totals.kcal >= 1990, `${r.totals.kcal}`);
});

Deno.test("no AI call when the other meals leave no room", async () => {
  const deps = ai();
  // The rest of the day already has 30% too much fat, whatever dinner is
  const oily = { ...LUNCH, nutrition: { ...LUNCH.nutrition, fat_g: 55 } };
  const tooMuch = await generatePlan({ ...DINNER_SWAP, kept: [BREAKFAST, oily, SNACK] }, deps);
  assert(!tooMuch.ok);
  assertEquals(tooMuch.error, "no_room");
  assertStringIncludes(tooMuch.message, "no room for a different dinner");
  // Or it has used up the calories, after the target dropped
  const full = await generatePlan(
    { ...DINNER_SWAP, target: { kcal: 1300, protein_g: 90, fat_g: 41, carbs_g: 142 } },
    deps,
  );
  assertEquals(!full.ok && full.error, "no_room");
  assertEquals(deps.prompts.length, 0);
});

Deno.test("with room but the wrong food, it says what to add", async () => {
  const r = await generatePlan({ ...DINNER_SWAP, pantry: ["brown rice", "olive oil"] }, ai());
  assert(!r.ok);
  assertEquals(r.error, "pantry_short");
  assertStringIncludes(r.message, "a lean source of protein");
});

Deno.test("openSlots shares what's left between the open slots", () => {
  const open = openSlots(TARGET, 3, 1, [BREAKFAST, SNACK]);
  assertEquals(open.map((t) => t.slot), ["lunch", "dinner"]);
  assertEquals(Math.round(open[0].kcal), 600); // 1,300 left, split 30 : 35
  assertEquals(Math.round(open[1].kcal), 700);
  assertEquals(openSlots(TARGET, 3, 1, []).length, 4);
});

const PLAN = {
  plan_id: 5,
  meals: [
    { slot: "lunch" as const, position: 1, recipe: { ...LUNCH, recipe_id: 7 } },
    { slot: "snack" as const, position: 1, recipe: { ...SNACK, recipe_id: 8 } },
    { slot: "snack" as const, position: 2, recipe: { ...SNACK, recipe_id: 9 } },
  ],
};

Deno.test("splitForSwap keeps every meal but the one swapped", () => {
  const r = splitForSwap(PLAN, { plan_id: 5, slot: "snack", position: 1 });
  assert(r.ok);
  assertEquals(r.kept.map((m) => [m.slot, m.position, m.recipe_id]), [["lunch", 1, 7], ["snack", 2, 9]]);
});

Deno.test("splitForSwap refuses a plan that has changed, or a meal it doesn't have", () => {
  assert(!splitForSwap(null, { plan_id: 5, slot: "lunch", position: 1 }).ok);
  assert(!splitForSwap(PLAN, { plan_id: 4, slot: "lunch", position: 1 }).ok);
  assert(!splitForSwap(PLAN, { plan_id: 5, slot: "dinner", position: 1 }).ok);
});

Deno.test("a kept meal with a food the user now leaves out is found", () => {
  const foods = new Map([[10, FOODS["milk"]]]);
  assertEquals(keptExclusion([LUNCH], foods, NO_PREFS), null);
  assertEquals(keptExclusion([LUNCH], foods, { ...NO_PREFS, exclude_group: ["lactose"] }), {
    meal: LUNCH,
    reason: "contains lactose",
  });
});

// --- Batch cooking ------------------------------------------------------------

const { only: _only, ...WHOLE_DAY } = DINNER_SWAP;
const CHILLI = { ...LUNCH, name: "Chilli", batch_id: 4 };

Deno.test("a day is planned around its batch portions, which don't change", async () => {
  const deps = ai([
    { ...CHICKEN, slot: "breakfast", name: "Chicken and rice breakfast" },
    CHICKEN,
    {
      ...CHICKEN,
      slot: "snack",
      name: "Almonds and rice",
      ingredients: [{ name: "almonds", grams: 20 }, { name: "brown rice", grams: 30 }],
      steps: ["Cook the rice", "Top with the almonds"],
    },
  ]);
  const r = await generatePlan({ ...WHOLE_DAY, kept: [CHILLI] }, deps);
  assert(r.ok, JSON.stringify(r));
  assertEquals(deps.prompts[0].includes('slot "lunch"'), false);
  assertEquals(r.meals.map((m) => m.slot), ["breakfast", "dinner", "snack"]);
  assertEquals(r.totals.kcal, 600 + r.meals.reduce((sum, m) => sum + m.nutrition.kcal, 0));
  for (const d of Object.values(r.deviation)) assert(Math.abs(d) <= 0.05, JSON.stringify(r.deviation));
});

Deno.test("a day filled by batch portions needs no AI, but still has to be within 5%", async () => {
  const one = { ...WHOLE_DAY, meals_per_day: 1, snacks_per_day: 0 };
  const whole = {
    ...CHILLI,
    slot: "dinner" as const,
    nutrition: { kcal: 1980, protein_g: 148, fat_g: 61, carbs_g: 212 },
  };
  const good = await generatePlan({ ...one, kept: [whole] }, ai());
  assert(good.ok, JSON.stringify(good));
  assertEquals([good.ai_calls, good.meals.length], [0, 0]);

  const small = { ...whole, nutrition: LUNCH.nutrition };
  const bad = await generatePlan({ ...one, kept: [small] }, ai());
  assertEquals(!bad.ok && bad.error, "no_room");
});

Deno.test("batch portions that crowd out the other meals are refused before the AI", async () => {
  const huge = { ...CHILLI, nutrition: { kcal: 1900, protein_g: 140, fat_g: 58, carbs_g: 200 } };
  const r = await generatePlan({ ...WHOLE_DAY, kept: [huge] }, ai());
  assert(!r.ok);
  assertStringIncludes(r.message, "Today’s batch portions leave no room");
});

Deno.test("a batch portion can't be swapped, and keeps its batch when another meal is", () => {
  const plan = { ...PLAN, meals: PLAN.meals.map((m, i) => (i === 0 ? { ...m, batch: { batch_id: 4 } } : m)) };
  const locked = splitForSwap(plan, { plan_id: 5, slot: "lunch", position: 1 });
  assertEquals(!locked.ok && locked.error, "locked");
  const other = splitForSwap(plan, { plan_id: 5, slot: "snack", position: 1 });
  assertEquals(other.ok && other.kept.map((m) => m.batch_id), [4, undefined]);
});

Deno.test("batch portions become kept meals", () => {
  const [meal] = fromBatches([{ slot: "lunch", position: 1, batch_id: 4, recipe: { ...LUNCH, recipe_id: 7 } }]);
  assertEquals([meal.slot, meal.recipe_id, meal.batch_id, meal.nutrition.kcal], ["lunch", 7, 4, 600]);
});

Deno.test("asking for batch-friendly meals reaches the AI", async () => {
  const deps = ai([CHICKEN]);
  await generatePlan({ ...DINNER_SWAP, batch_friendly: true }, deps);
  assertStringIncludes(deps.prompts[0], "The user wants to batch cook");
  const plain = ai([CHICKEN]);
  await generatePlan(DINNER_SWAP, plain);
  assertEquals(plain.prompts[0].includes("batch cook"), false);
});
