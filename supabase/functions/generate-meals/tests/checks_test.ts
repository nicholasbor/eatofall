import { assert, assertEquals } from "@std/assert";
import { assignMeals, checkMeal, slotKey } from "../checks.ts";
import { buildOffer } from "../pantry.ts";
import type { AiMeal } from "../recipeSchema.ts";
import { slotTargets } from "../slots.ts";
import { fakeMatch, NO_PREFS } from "./fixtures.ts";

const PANTRY = ["rolled oats", "banana", "greek yoghurt", "eggs"];
const offerFor = async (prefs = NO_PREFS) =>
  buildOffer(PANTRY, await fakeMatch([...PANTRY, "water", "salt", "black pepper"]), prefs);

const meal = (over: Partial<AiMeal> = {}): AiMeal => ({
  slot: "breakfast",
  name: "Oats with banana",
  cuisine: "Australian",
  servings: 1,
  ingredients: [{ name: "Rolled Oats", grams: 60 }, { name: "banana", grams: 100 }, { name: "water", grams: 200 }],
  steps: ["Cook the oats in the water", "Top with banana"],
  prep_minutes: 5,
  ...over,
});

Deno.test("a good meal passes, linked to its foods", async () => {
  const r = checkMeal(meal(), await offerFor(), NO_PREFS);
  assert(r.ok);
  assertEquals(r.items.map((i) => [i.name, i.food_id, i.grams]), [["rolled oats", 1, 60], ["banana", 3, 100], [
    "water",
    11,
    200,
  ]]);
});

Deno.test("ingredients outside the pantry are rejected", async () => {
  const r = checkMeal(
    meal({ name: "Oats with honey", ingredients: [{ name: "rolled oats", grams: 60 }, { name: "honey", grams: 20 }] }),
    await offerFor(),
    NO_PREFS,
  );
  assert(!r.ok);
  assertEquals(r.problems, ['"honey" is not one of the allowed ingredients']);
});

Deno.test("excluded ingredients are rejected even if the AI uses them", async () => {
  // The offer was built without exclusions, then the user excludes lactose:
  // checkMeal must still catch it (rule 8: enforced in code, whatever happened before)
  const offer = await offerFor();
  const prefs = { ...NO_PREFS, exclude_group: ["lactose"] };
  const r = checkMeal(
    meal({ ingredients: [{ name: "greek yoghurt", grams: 150 }, { name: "banana", grams: 100 }] }),
    offer,
    prefs,
  );
  assert(!r.ok);
  assertEquals(r.problems, ['"greek yoghurt" is excluded (contains lactose)']);
});

Deno.test("excluded items never reach the allowed list", async () => {
  const prefs = { ...NO_PREFS, exclude_food: ["egg"] };
  const offer = await offerFor(prefs);
  const r = checkMeal(meal({ name: "Scrambled eggs", ingredients: [{ name: "eggs", grams: 100 }] }), offer, prefs);
  assert(!r.ok);
  assertEquals(r.problems, ['"eggs" is not one of the allowed ingredients']);
});

Deno.test("impossible amounts, duplicates, missing steps and bad servings are rejected", async () => {
  const offer = await offerFor();
  const cases: [Partial<AiMeal>, string][] = [
    [{ ingredients: [{ name: "banana", grams: 0 }] }, '"banana" has an impossible amount (0 g)'],
    [{ ingredients: [{ name: "banana", grams: 5000 }] }, '"banana" has an impossible amount (5000 g)'],
    [{ ingredients: [{ name: "banana", grams: 100 }, { name: "Banana", grams: 50 }] }, '"Banana" is listed twice'],
    [{ steps: [] }, "the meal has no steps"],
    [{ servings: 0 }, "servings must be a whole number from 1 to 12"],
    [{ ingredients: [] }, "the meal has no ingredients"],
    [
      { ingredients: [{ name: "water", grams: 300 }, { name: "salt", grams: 1 }] },
      "the meal only uses basics like salt and water",
    ],
  ];
  for (const [over, problem] of cases) {
    const r = checkMeal(meal(over), offer, NO_PREFS);
    assert(!r.ok, problem);
    assert(r.problems.includes(problem), `${problem} not in ${JSON.stringify(r.problems)}`);
  }
});

Deno.test("assignMeals pairs meals with slots and reports missing ones", () => {
  const targets = slotTargets({ kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 }, 3, 2);
  const meals = [
    meal({ slot: "snack", name: "A" }),
    meal({ slot: "breakfast" }),
    meal({ slot: "dinner" }),
    meal({ slot: "dinner", name: "extra" }),
  ];
  const { assigned, missing } = assignMeals(meals, targets);
  assertEquals(assigned.map((a) => [slotKey(a.target), a.meal.name]), [
    ["breakfast", "Oats with banana"],
    ["dinner", "Oats with banana"],
    ["snack 1", "A"],
  ]);
  assertEquals(missing.map(slotKey), ["lunch", "snack 2"]);
});

Deno.test("a name that promises a food the meal doesn't use is rejected", async () => {
  const r = checkMeal(meal({ name: "Greek yoghurt and banana oats" }), await offerFor(), NO_PREFS);
  assert(!r.ok);
  assertEquals(r.problems, [`the meal's name mentions "greek yoghurt" but the ingredients don't include it`]);
});

Deno.test("name check: plurals, partial names and non-pantry words are fine", async () => {
  // "Bananas" matches "banana"; "oat" matches the ingredient "Rolled Oats";
  // "porridge" isn't a pantry item, so it isn't checked
  const r = checkMeal(meal({ name: "Banana oat porridge" }), await offerFor(), NO_PREFS);
  assert(r.ok);
});

Deno.test("name check covers pantry items that were left out", async () => {
  const prefs = { ...NO_PREFS, exclude_food: ["egg"] };
  const r = checkMeal(meal({ name: "Eggs with banana oats" }), await offerFor(prefs), prefs);
  assert(!r.ok);
  assertEquals(r.problems, [`the meal's name mentions "eggs" but the ingredients don't include it`]);
});
