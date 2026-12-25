// Tests for the whole flow in plan.ts, with a fake AI and a fake food lookup,
// so they run offline, cost nothing and give the same answer every time.

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type AiResult, generatePlan, type PlanDeps, type PlanInput } from "../plan.ts";
import type { AiMeal } from "../recipeSchema.ts";
import { BASICS, buildOffer } from "../pantry.ts";
import { pickReused } from "../reuse.ts";
import { slotTargets } from "../slots.ts";
import type { SavedRecipe } from "../types.ts";
import { fakeMatch, FOODS, NO_PREFS } from "./fixtures.ts";

const REQUEST: PlanInput = {
  plan_date: "2026-12-12",
  target: { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 },
  meals_per_day: 3,
  snacks_per_day: 1,
  pantry: [
    "rolled oats",
    "banana",
    "milk",
    "chicken breast",
    "brown rice",
    "broccoli",
    "olive oil",
    "almonds",
    "dragon fruit",
  ],
  preferences: NO_PREFS,
};

const BREAKFAST: AiMeal = {
  slot: "breakfast",
  name: "Banana porridge",
  cuisine: "Australian",
  servings: 1,
  ingredients: [{ name: "rolled oats", grams: 80 }, { name: "banana", grams: 100 }, { name: "milk", grams: 150 }],
  steps: ["Simmer the oats in the milk", "Top with sliced banana"],
  prep_minutes: 10,
};
const LUNCH: AiMeal = {
  slot: "lunch",
  name: "Chicken rice bowl",
  cuisine: "Asian",
  servings: 1,
  ingredients: [
    { name: "chicken breast", grams: 150 },
    { name: "brown rice", grams: 100 },
    { name: "broccoli", grams: 150 },
    { name: "olive oil", grams: 5 },
    { name: "salt", grams: 1 },
  ],
  steps: ["Cook the rice", "Pan-fry the chicken in the oil", "Steam the broccoli"],
  prep_minutes: 30,
};
const DINNER: AiMeal = {
  ...LUNCH,
  slot: "dinner",
  name: "Chicken and broccoli rice",
  ingredients: [
    { name: "chicken breast", grams: 200 },
    { name: "brown rice", grams: 110 },
    { name: "broccoli", grams: 200 },
    { name: "olive oil", grams: 5 },
  ],
};
const SNACK: AiMeal = {
  slot: "snack",
  name: "Almonds and banana",
  cuisine: "",
  servings: 1,
  ingredients: [{ name: "almonds", grams: 30 }, { name: "banana", grams: 50 }],
  steps: ["Serve"],
  prep_minutes: 0,
};

/** A fake AI that gives the answers in `script` in turn, and records what it was asked. */
function fakeDeps(script: AiResult[]): PlanDeps & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    prompts,
    matchFoods: fakeMatch,
    writeMeals: (_system, user) => {
      prompts.push(user);
      const next = script.shift();
      if (!next) throw new Error("the AI was called more times than expected");
      return Promise.resolve(next);
    },
  };
}
const answer = (...meals: AiMeal[]): AiResult => ({ ok: true, plan: { meals } });

Deno.test("happy path: one AI call, day within 5%, nutrition from our foods", async () => {
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK)]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 1);
  assertEquals(r.meals.map((m) => m.slot), ["breakfast", "lunch", "dinner", "snack"]);
  assert(Math.abs(r.totals.kcal - 2000) <= 100, `day was ${r.totals.kcal} kcal`);
  assert(Math.abs(r.deviation.kcal) <= 0.05);

  // Every amount is a "sensible" rounded amount
  for (const m of r.meals) {
    for (const i of m.ingredients) assert(i.grams < 10 || i.grams % 5 === 0, `${i.name} ${i.grams} g`);
  }
  // The breakfast was scaled towards its 500 kcal share
  assert(Math.abs(r.meals[0].nutrition.kcal - 500) < 40, `breakfast was ${r.meals[0].nutrition.kcal}`);
  // The pantry item we couldn't find is flagged, not guessed
  assertEquals(r.flags.map((f) => f.name), ["dragon fruit"]);
  // The AI only saw allowed names, and never "dragon fruit"
  assertStringIncludes(deps.prompts[0], "- rolled oats");
  assertEquals(deps.prompts[0].includes("dragon fruit"), false);
});

Deno.test("retry: only the meals that failed are asked for again, with the reasons", async () => {
  const badLunch: AiMeal = { ...LUNCH, ingredients: [...LUNCH.ingredients, { name: "honey", grams: 20 }] };
  const deps = fakeDeps([
    answer(BREAKFAST, badLunch, DINNER), // bad lunch, no snack
    answer(LUNCH, SNACK),
  ]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 2);
  const retry = deps.prompts[1];
  assertStringIncludes(retry, '- lunch (slot "lunch")');
  assertStringIncludes(retry, '- snack 1 (slot "snack")');
  assertEquals(retry.includes("breakfast (slot"), false);
  assertStringIncludes(retry, '"honey" is not one of the allowed ingredients');
  assertStringIncludes(retry, "snack 1: no meal was written");
});

Deno.test("a meal that needs too much scaling is sent back", async () => {
  const tinyDinner: AiMeal = {
    ...DINNER,
    ingredients: [{ name: "broccoli", grams: 300 }],
    steps: ["Steam and serve"],
  }; // 90 kcal vs 700
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, tinyDinner, SNACK), answer(DINNER)]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok);
  assertStringIncludes(deps.prompts[1], "is 90 kcal per serving but should be about 700");
});

Deno.test("gives up after three bad answers", async () => {
  const deps = fakeDeps([answer(BREAKFAST), answer(BREAKFAST), answer(BREAKFAST)]);
  const r = await generatePlan(REQUEST, deps);
  assert(!r.ok);
  assertEquals(r.error, "generation_failed");
  assertEquals(r.ai_calls, 3);
  assert(r.problems.length > 0);
  assertStringIncludes(r.message, "Couldn’t write a lunch, dinner and snack that fits");
});

Deno.test("an AI error counts as an attempt and is retried", async () => {
  const deps = fakeDeps([
    { ok: false, error: "the answer was not valid recipe JSON" },
    answer(BREAKFAST, LUNCH, DINNER, SNACK),
  ]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok);
  assertEquals(r.ai_calls, 2);
});

Deno.test("excluded foods are never offered, and are rejected if used anyway", async () => {
  const req = { ...REQUEST, preferences: { ...NO_PREFS, exclude_group: ["lactose"] } };
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK), answer(BREAKFAST), answer(BREAKFAST)]);
  const r = await generatePlan(req, deps);
  assertEquals(deps.prompts[0].includes("- milk"), false);
  assert(!r.ok);
  assert(r.flags.some((f) => f.name === "milk" && f.reason === "excluded"));
});

Deno.test("a pantry with nothing usable stops before calling the AI", async () => {
  const deps = fakeDeps([]);
  const r = await generatePlan({ ...REQUEST, pantry: ["dragon fruit", "unicorn steak"] }, deps);
  assert(!r.ok);
  assertEquals(r.error, "empty_pantry");
  assertEquals(r.ai_calls, 0);
  assertEquals(deps.prompts.length, 0);
});

Deno.test("a day that misses the macros by more than 5% is tried again, told which way it was off", async () => {
  // A very low-protein day: rice and banana only
  const req = { ...REQUEST, meals_per_day: 1, snacks_per_day: 0 };
  const rice: AiMeal = {
    ...LUNCH,
    slot: "dinner",
    ingredients: [{ name: "brown rice", grams: 400 }, { name: "banana", grams: 600 }],
    steps: ["Cook and serve"],
  };
  const deps = fakeDeps([answer(rice), answer(rice), answer(rice)]);
  const r = await generatePlan(req, deps);
  assert(!r.ok);
  assertEquals(r.ai_calls, 3);
  assertStringIncludes(deps.prompts[1], "The whole day came out ");
  assertStringIncludes(deps.prompts[1], "under");
  // The user is told why, in plain words
  assertStringIncludes(r.message, "% too little protein");
  assertStringIncludes(r.message, "It has to be within 5% of your targets.");
});

Deno.test("the macro retry can succeed", async () => {
  const req = { ...REQUEST, meals_per_day: 1, snacks_per_day: 0 };
  const rice: AiMeal = {
    ...LUNCH,
    slot: "dinner",
    ingredients: [{ name: "brown rice", grams: 400 }, { name: "banana", grams: 600 }],
    steps: ["Cook and serve"],
  };
  // Second answer: a balanced chicken, rice and almond dinner
  const balanced: AiMeal = {
    ...LUNCH,
    slot: "dinner",
    ingredients: [
      { name: "chicken breast", grams: 600 },
      { name: "brown rice", grams: 280 },
      { name: "broccoli", grams: 300 },
      { name: "almonds", grams: 30 },
      { name: "olive oil", grams: 15 },
    ],
  };
  const r = await generatePlan(req, fakeDeps([answer(rice), answer(balanced)]));
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 2);
  for (const k of ["kcal", "protein_g", "fat_g", "carbs_g"] as const) {
    assert(Math.abs(r.deviation[k]) <= 0.05, `${k} ${r.deviation[k]}`);
  }
});

Deno.test("after a macro miss, only the meals doing the harm are written again", async () => {
  // Breakfast and the snack are fine; lunch and dinner have no protein or fat to speak of
  const plain = (slot: AiMeal["slot"], grams: number): AiMeal => ({
    ...LUNCH,
    slot,
    name: "Plain rice",
    ingredients: [{ name: "brown rice", grams }],
    steps: ["Boil and serve"],
  });
  const deps = fakeDeps([answer(BREAKFAST, plain("lunch", 160), plain("dinner", 190), SNACK), answer(LUNCH, DINNER)]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 2);
  assertEquals(r.meals.map((m) => m.name), [BREAKFAST.name, LUNCH.name, DINNER.name, SNACK.name]);
  assertEquals(deps.prompts[1].includes("breakfast (slot"), false);
  assertEquals(deps.prompts[1].includes("snack 1 (slot"), false);
  assertStringIncludes(deps.prompts[1], "The other meals are staying");
});

Deno.test("a rewrite that is worse than the old meal doesn't replace it", async () => {
  const noFat = (m: AiMeal): AiMeal => ({
    ...m,
    ingredients: m.ingredients.filter((i) => i.name !== "olive oil"),
    steps: ["Cook and serve"],
  });
  const rice = (slot: AiMeal["slot"]): AiMeal => ({
    ...noFat(LUNCH),
    slot,
    ingredients: [{ name: "brown rice", grams: 160 }],
  });
  const lean = [BREAKFAST, noFat(LUNCH), noFat(DINNER), { ...SNACK, ingredients: [{ name: "banana", grams: 200 }] }];
  // Call 2 makes lunch and dinner worse (plain rice); call 3 brings the oil back to one of the two
  const deps = fakeDeps([answer(...lean), answer(rice("lunch"), rice("dinner"), SNACK), answer(LUNCH, DINNER, SNACK)]);
  const r = await generatePlan(REQUEST, deps);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.meals.some((m) => m.ingredients.length === 1), false, "the plain rice is never used");
});

Deno.test("when the AI service is down, the message says so", async () => {
  const down: AiResult = { ok: false, error: "AI service error (529)" };
  const r = await generatePlan(REQUEST, fakeDeps([down, down, down]));
  assert(!r.ok);
  assertStringIncludes(r.message, "The recipe writer isn’t answering");
});

// --- Reusing saved recipes --------------------------------------------------

/** A saved copy of an AI meal, with the foods it was matched to. */
const saved = (id: number, meal: AiMeal): SavedRecipe => ({
  recipe_id: id,
  slot: meal.slot,
  name: meal.name,
  cuisine: meal.cuisine,
  servings: meal.servings,
  ingredients: meal.ingredients.map((i) => ({
    ...i,
    food_id: FOODS[i.name].food_id,
    food_name: FOODS[i.name].food_name,
  })),
  steps: meal.steps,
  prep_minutes: meal.prep_minutes,
});

Deno.test("saved recipes fill their slots, and the AI writes only the rest", async () => {
  const deps = fakeDeps([answer(LUNCH, SNACK)]);
  const r = await generatePlan(REQUEST, deps, [saved(11, BREAKFAST), saved(12, DINNER)]);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 1);
  assertEquals(r.meals.map((m) => m.origin_recipe_id), [11, null, 12, null]);
  assertEquals(deps.prompts[0].includes("breakfast (slot"), false);
  assert(Math.abs(r.deviation.kcal) <= 0.05 && Math.abs(r.deviation.protein_g) <= 0.05);
});

Deno.test("a whole day of saved recipes needs no AI call", async () => {
  const all = [saved(11, BREAKFAST), saved(12, LUNCH), saved(13, DINNER), saved(14, SNACK)];
  const r = await generatePlan(REQUEST, fakeDeps([]), all);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 0);
});

Deno.test("saved recipes that no longer fit are skipped", async () => {
  const noOats = { ...REQUEST, pantry: REQUEST.pantry.filter((p) => p !== "rolled oats") };
  const offer = buildOffer(noOats.pantry, await fakeMatch([...noOats.pantry, ...BASICS]), NO_PREFS);
  const targets = slotTargets(REQUEST.target, 3, 1);
  assertEquals(pickReused(targets, [saved(11, BREAKFAST)], offer, NO_PREFS), [], "an ingredient has run out");

  const noDairy = { ...NO_PREFS, exclude_group: ["dairy"] };
  const dairyFree = buildOffer(REQUEST.pantry, await fakeMatch([...REQUEST.pantry, ...BASICS]), noDairy);
  assertEquals(pickReused(targets, [saved(11, BREAKFAST)], dairyFree, noDairy), [], "milk is now excluded");
});

Deno.test("if a day with saved recipes misses the macros, it starts again without them", async () => {
  // Rice alone fits the calories of every slot but has almost no protein
  const riceOnly = (id: number, slot: AiMeal["slot"], grams: number) =>
    saved(id, { ...LUNCH, slot, name: "Plain rice", ingredients: [{ name: "brown rice", grams }], steps: ["Boil"] });
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK)]);
  const r = await generatePlan(REQUEST, deps, [
    riceOnly(1, "breakfast", 140),
    riceOnly(2, "lunch", 165),
    riceOnly(3, "dinner", 195),
    riceOnly(4, "snack", 55),
  ]);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.ai_calls, 1);
  assertEquals(r.meals.every((m) => m.origin_recipe_id === null), true);
});

// --- What the user feels like, and planning without the pantry ---------------

Deno.test("the user's ideas reach the AI, on every call", async () => {
  const deps = fakeDeps([answer(BREAKFAST), answer(LUNCH, DINNER, SNACK)]);
  const r = await generatePlan({ ...REQUEST, ideas: 'rice "bowls" for dinner' }, deps);
  assert(r.ok, JSON.stringify(r));
  for (const prompt of deps.prompts) {
    assertStringIncludes(prompt, 'The user feels like eating: "rice \\"bowls\\" for dinner"');
  }
});

Deno.test("without ideas, the AI isn't told about any", async () => {
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK)]);
  await generatePlan(REQUEST, deps);
  assertEquals(deps.prompts[0].includes("feels like"), false);
  assertEquals(deps.prompts[0].includes("shop"), false);
});

Deno.test("saved recipes are skipped when the user says what they feel like", async () => {
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK)]);
  const r = await generatePlan({ ...REQUEST, ideas: "chicken" }, deps, [saved(11, BREAKFAST), saved(12, DINNER)]);
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.meals.every((m) => m.origin_recipe_id === null), true);
});

Deno.test("without the pantry: exclusions still apply, but nothing is flagged as left out", async () => {
  const req: PlanInput = { ...REQUEST, source: "any", preferences: { ...NO_PREFS, exclude_group: ["lactose"] } };
  const noMilk: AiMeal = {
    ...BREAKFAST,
    ingredients: [{ name: "rolled oats", grams: 80 }, { name: "banana", grams: 100 }, { name: "almonds", grams: 15 }],
    steps: ["Simmer the oats in water", "Top with sliced banana"],
  };
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK), answer(noMilk)]);
  const r = await generatePlan(req, deps);
  assertEquals(deps.prompts[0].includes("- milk"), false);
  assertStringIncludes(deps.prompts[0], "keep the shopping list short");
  assertStringIncludes(deps.prompts[1], '"milk" is not one of the allowed ingredients');
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.flags, []);
});

Deno.test("when no day works out, the advice fits what the user chose", async () => {
  const message = async (change: Partial<PlanInput>) => {
    const r = await generatePlan({ ...REQUEST, ...change }, fakeDeps([answer(), answer(), answer()]));
    return r.ok ? "" : r.message;
  };
  assertStringIncludes(await message({}), "pantry and target. Try again, or add more pantry items.");
  assertStringIncludes(await message({ source: "any" }), "your target. Try again.");
  assertStringIncludes(
    await message({ source: "any", ideas: "cake" }),
    "Try again, or change what you feel like eating.",
  );
});

Deno.test("a planned meal has no gram amounts in its steps", async () => {
  const lunch = { ...LUNCH, steps: ["Cook 100 g rice", "Pan-fry 150 g of the chicken in the oil"] };
  const r = await generatePlan(REQUEST, fakeDeps([answer(BREAKFAST, lunch, DINNER, SNACK)]));
  assert(r.ok, JSON.stringify(r));
  assertEquals(r.meals[1].steps, ["Cook rice", "Pan-fry the chicken in the oil"]);
});

Deno.test("a day under the safe minimum is never accepted, even within 5% of the target", async () => {
  const again = () => answer(BREAKFAST, LUNCH, DINNER, SNACK);
  const run = (min_kcal: number) => generatePlan({ ...REQUEST, min_kcal }, fakeDeps([again(), again(), again()]));
  // Without a minimum these meals land at about 2,050 kcal, so 2,080 needs the fit to aim higher
  const higher = await run(2080);
  assert(higher.ok, JSON.stringify(higher));
  assert(higher.totals.kcal >= 2080, `${higher.totals.kcal}`);
  // Nothing within 5% of 2,000 can reach 2,120, so the day is refused with the reason
  const refused = await run(2120);
  assert(!refused.ok);
  assertStringIncludes(refused.message, "below your safe minimum of 2,120 kcal");
});

Deno.test("the AI is told which meals the user has had lately, on every call", async () => {
  const deps = fakeDeps([answer(BREAKFAST), answer(LUNCH, DINNER, SNACK)]);
  await generatePlan({ ...REQUEST, recent_meals: ["Chicken fried rice", 'Oats "deluxe"'] }, deps);
  assertEquals(deps.prompts.length, 2);
  for (const prompt of deps.prompts) {
    assertStringIncludes(prompt, 'Already planned lately, so write clearly different meals: "Chicken fried rice"');
    assertStringIncludes(prompt, '"Oats \\"deluxe\\""');
  }
});

Deno.test("with no recent meals, the AI isn't told about any", async () => {
  const deps = fakeDeps([answer(BREAKFAST, LUNCH, DINNER, SNACK)]);
  await generatePlan(REQUEST, deps);
  assertEquals(deps.prompts[0].includes("Already planned"), false);
});
