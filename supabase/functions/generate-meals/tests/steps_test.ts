import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { checkMeal } from "../checks.ts";
import { withoutAmounts } from "../steps.ts";
import { buildOffer } from "../pantry.ts";
import type { AiMeal } from "../recipeSchema.ts";
import type { Preferences } from "../types.ts";
import { FOODS } from "./data/runDays.ts";
import { NO_PREFS } from "./fixtures.ts";

const NAMES = Object.keys(FOODS);

/** The problems checkMeal finds in a recipe with these ingredients and steps. */
function problems(ingredients: string, steps: string[], prefs: Preferences = NO_PREFS): string[] {
  const offer = buildOffer(NAMES, new Map(NAMES.map((n) => [n, FOODS[n]])), prefs);
  const meal: AiMeal = {
    slot: "dinner",
    name: "Dinner",
    cuisine: "",
    servings: 1,
    ingredients: ingredients.split(", ").map((name) => ({ name, grams: 50 })),
    steps,
    prep_minutes: 10,
  };
  const r = checkMeal(meal, offer, prefs);
  return r.ok ? [] : r.problems;
}

const NO_DAIRY = { ...NO_PREFS, exclude_group: ["dairy"] };

Deno.test("steps can't bring in an excluded food", () => {
  const found = problems("dry pasta, garlic", ["Boil the pasta", "Stir in butter and serve"], NO_DAIRY);
  assertEquals(found, ['the steps mention "butter" but the ingredients don\'t include it']);
  assert(problems("white rice", ["Top with yoghurt"], NO_DAIRY).length === 1);
  assert(problems("white rice", ["Top with yogurt"], NO_DAIRY).length === 1);
  assert(problems("white rice", ["Sprinkle with grated parmesan"], NO_DAIRY).length === 1);
});

Deno.test("a typed exclusion is looked for in the steps too, even one we have no food for", () => {
  const prefs = { ...NO_PREFS, exclude_food: ["dragon fruit"] };
  const found = problems("natural yoghurt", ["Top with sliced dragon fruit"], prefs);
  assertEquals(found.length, 1);
  assertStringIncludes(found[0], 'the steps mention "dragon fruit", which is excluded');
});

Deno.test("steps can't use a food that isn't in the ingredients, excluded or not", () => {
  const cases: [string, string, string][] = [
    ["chicken breast", "Heat a little oil in a pan", "oil"],
    ["chicken breast, olive oil", "Add the chicken and a squeeze of lemon", "lemon"],
    ["salmon fillet, white rice", "Serve with steamed broccoli", "broccoli"],
    ["eggs", "Whisk the eggs with a splash of milk", "milk"],
    ["white rice, soy sauce", "Finish with sesame oil", "sesame oil"],
    ["peanut butter, white bread", "Butter the bread, then add the peanut butter", "butter"],
  ];
  for (const [ingredients, step, food] of cases) {
    assertEquals(problems(ingredients, [step]), [`the steps mention "${food}" but the ingredients don't include it`]);
  }
});

Deno.test("no false alarms: foods whose names contain another food", () => {
  const cases: [string, string][] = [
    ["coconut milk, white rice", "Pour in the coconut milk and simmer"],
    ["almond milk, rolled oats", "Warm the almond milk, then add the oats to the milk"],
    ["peanut butter, white bread", "Spread the peanut butter on the bread"],
    ["hummus, pita bread", "Warm the pita and serve with hummus"],
    ["cooked egg noodles, soy sauce", "Toss the egg noodles in the soy sauce"],
    ["pumpkin, stock", "Roast the pumpkin, then add the chicken stock"],
    ["eggplant, olive oil", "Brush the eggplant with oil and grill until creamy"],
  ];
  for (const [ingredients, step] of cases) assertEquals(problems(ingredients, [step], NO_DAIRY), [], step);
  // Butter beans and butter lettuce have no butter. They aren't in our foods, so cover them with a bean and a lettuce
  assertEquals(problems("canned kidney beans, tomato", ["Drain the butter beans"], NO_DAIRY), []);
  assertEquals(problems("cos lettuce, tomato", ["Tear the butter lettuce"], NO_DAIRY), []);
});

Deno.test("no false alarms: short names, plurals, group words and kitchen words", () => {
  const cases: [string, string][] = [
    ["chicken breast, cherry tomatoes", "Slice the chicken and halve the tomatoes"],
    ["beef rump steak, olive oil", "Rub the steak with oil and rest the beef"],
    ["salmon fillet", "Place the fish skin-side down"],
    ["feta, wholemeal bread", "Crumble the cheese over the bread"],
    ["almonds, natural yoghurt", "Chop the nuts and scatter over the yoghurt"],
    ["white rice", "Season with salt and pepper, and boil in plenty of water"],
    ["potato", "Mash with a potato masher until smooth"],
    ["eggs", "Flip with an egg slice"],
    ["lean beef mince, garlic", "Mince the garlic, then brown the mince"],
    ["prawns", "Cook until the prawns turn orange"],
    ["tinned tomatoes, dry pasta", "Simmer the tomato sauce, then add the pasta with some pasta water"],
    ["lemon juice, canned chickpeas", "Squeeze over the lemon"],
    ["mustard, vinegar", "Whisk the mustard and vinegar into a dressing"],
    ["pork fillet, white rice", "Rest the meat, then serve with the rice"],
    ["dry soba noodles", "Rinse the noodles"],
    ["almonds, ground cumin", "Toast the almonds, then toast the cumin"],
    ["wraps", "Warm the tortillas and wrap tightly"],
  ];
  for (const [ingredients, step] of cases) {
    const found = problems(ingredients, [step]).filter((p) => p.startsWith("the steps"));
    assertEquals(found, [], step);
  }
});

Deno.test("amounts are taken out of the steps, because the app changes them", () => {
  const cases: [string, string][] = [
    ["Add 150 g chicken and 80g of rice", "Add chicken and rice"],
    ["Pour in 250 ml of the milk", "Pour in the milk"],
    ["Pour in 1.5 cups water (375 mL)", "Pour in water"],
    ["Heat a tablespoon of oil", "Heat oil"],
    ["Heat 1/2 tbsp olive oil", "Heat olive oil"],
    ["Heat ½ tbsp olive oil", "Heat olive oil"],
    ["Stir in 1-2 teaspoons of soy sauce", "Stir in soy sauce"],
    ["Whisk 2 large eggs with the milk", "Whisk the eggs with the milk"],
    ["150 g rice goes in the pot", "Rice goes in the pot"],
    ["Add the chicken (150 g) and stir", "Add the chicken and stir"],
    ["Add the chicken (150 g), then stir", "Add the chicken, then stir"],
  ];
  for (const [before, after] of cases) assertEquals(withoutAmounts(before), after);
});

Deno.test("times, temperatures and sizes stay in the steps", () => {
  for (
    const step of [
      "Bake at 200°C for 25 minutes",
      "Cut into 2 cm pieces",
      "Simmer for 10-12 minutes, stirring twice",
      "Add the eggs one at a time",
      "Divide between 2 bowls",
      "Add a pinch of salt",
      "Scoop out with a teaspoon",
      "Turn the grill to 180 C and cook 4 minutes a side",
    ]
  ) assertEquals(withoutAmounts(step), step);
});
