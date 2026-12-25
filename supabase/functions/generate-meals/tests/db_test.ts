// How database answers become our types, with a fake database client.

import { assertEquals, assertRejects } from "@std/assert";
import { loadFoodsById, matchFoods, savePlan, startGeneration } from "../db.ts";

type Client = Parameters<typeof startGeneration>[0];
type Answer = { data?: unknown; error?: { code?: string; message: string } };

/** A fake client: answers from `answers`, and records the arguments of each call. */
function fakeClient(answers: Record<string, Answer>) {
  const calls: Record<string, unknown> = {};
  const rpc = (name: string, args: unknown) => {
    calls[name] = args;
    return Promise.resolve({ data: null, error: null, ...answers[name] });
  };
  return { calls, client: { rpc } as unknown as Client };
}

/** Postgres can send numeric columns as text. */
const row = (food_id: number | null, food_name: string | null) => ({
  food_id,
  food_name,
  kcal_per_100g: "106.5",
  protein_g_per_100g: "23",
  fat_g_per_100g: 1.2,
  carbs_g_per_100g: "0",
  food_groups: null,
  each_g: null,
});

Deno.test("numbers sent as text become numbers, and missing columns get safe values", async () => {
  const { client } = fakeClient({ foods_by_id: { data: [row(4, "Chicken, raw")] } });
  assertEquals((await loadFoodsById(client, [4])).get(4), {
    food_id: 4,
    food_name: "Chicken, raw",
    kcal_per_100g: 106.5,
    protein_g_per_100g: 23,
    fat_g_per_100g: 1.2,
    carbs_g_per_100g: 0,
    food_groups: [],
    each_g: null,
    packaged: false,
    ingredients_text: null,
  });
});

Deno.test("pantry foods are found by id; only other names are looked up", async () => {
  const { client, calls } = fakeClient({
    foods_by_id: { data: [row(4, "Chicken, raw")] },
    match_ingredients: {
      data: [{ ...row(12, "Salt, table"), name: "salt" }, { ...row(null, null), name: "moon dust" }],
    },
  });
  const pantry = [{ name: "chicken", food_id: 4 }] as Parameters<typeof matchFoods>[2];
  const found = await matchFoods(client, ["chicken", "salt", "moon dust"], pantry);
  assertEquals(calls.match_ingredients, { p_names: ["salt", "moon dust"] });
  assertEquals([...found].map(([name, food]) => [name, food?.food_id ?? null]), [
    ["chicken", 4],
    ["salt", 12],
    ["moon dust", null],
  ]);
});

Deno.test("the daily limit is its own answer; any other error is thrown", async () => {
  const limited = fakeClient({ start_meal_generation: { error: { code: "P0429", message: "limit reached" } } });
  assertEquals(await startGeneration(limited.client), { ok: false, limited: true, message: "limit reached" });

  const broken = fakeClient({ start_meal_generation: { error: { message: "no connection" } } });
  await assertRejects(() => startGeneration(broken.client), Error, "no connection");

  const fine = fakeClient({ start_meal_generation: { data: "31" } });
  assertEquals(await startGeneration(fine.client), { ok: true, generationId: 31 });
});

Deno.test("a saved plan points kept meals at their recipes and sends new ones whole", async () => {
  const { client, calls } = fakeClient({ save_meal_plan: { data: 9 } });
  const nutrition = { kcal: 600, protein_g: 40, fat_g: 20, carbs_g: 65 };
  const plan = {
    ok: true,
    ai_calls: 1,
    target: nutrition,
    totals: nutrition,
    meals: [{
      slot: "dinner",
      position: 1,
      name: "Stir-fry",
      cuisine: null,
      servings: 1,
      ingredients: [],
      steps: ["Fry."],
      prep_minutes: 15,
      nutrition,
      origin_recipe_id: null,
    }],
  } as unknown as Parameters<typeof savePlan>[3];
  const kept = [{ slot: "lunch", position: 1, recipe_id: 7, batch_id: 3 }] as Parameters<typeof savePlan>[5];

  assertEquals(await savePlan(client, 31, "2026-12-25", plan, "test-model", kept), 9);
  // deno-lint-ignore no-explicit-any
  const sent = calls.save_meal_plan as any;
  assertEquals(sent.p_generation_id, 31);
  assertEquals(sent.p_plan.meals[0], { slot: "lunch", position: 1, servings: 1, recipe_id: 7, batch_id: 3 });
  assertEquals(sent.p_plan.meals[1].recipe.kcal_per_serving, 600);
  assertEquals(sent.p_plan.meals[1].recipe.model, "test-model");
});
