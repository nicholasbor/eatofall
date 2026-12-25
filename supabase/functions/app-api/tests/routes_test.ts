import { assertEquals } from "@std/assert";
import { type ApiRequest, handle } from "../routes.ts";

const NOW = new Date("2026-12-22T01:00:00Z");
const PROFILE = {
  units: "metric",
  sex: "male",
  birth_date: "1990-01-01",
  height_cm: 180,
  weight_kg: 80,
  activity: "moderate",
  goal: { type: "maintenance" },
};

/** A fake database: records every call, and answers from `answers`. */
function fakeDeps(answers: Record<string, unknown> = {}) {
  const calls: { as: "user" | "backend"; name: string; args: unknown }[] = [];
  const caller = (as: "user" | "backend") => (name: string, args?: Record<string, unknown>) => {
    calls.push({ as, name, args });
    const answer = answers[name];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer ?? null);
  };
  return { calls, asUser: caller("user"), asBackend: caller("backend"), now: NOW };
}

/** "GET /foods?q=x" -> an ApiRequest */
function request(line: string, body: unknown = null): ApiRequest {
  const [method, target] = line.split(" ");
  const url = new URL(target, "http://test");
  return { method, path: url.pathname.split("/").filter((p) => p !== ""), query: url.searchParams, body };
}

Deno.test("each route runs its own database function", async () => {
  const cases: [string, unknown, string, unknown][] = [
    ["GET /account", null, "get_account", undefined],
    ["PUT /settings", { meals_per_day: 2 }, "save_settings", { p_settings: { meals_per_day: 2 } }],
    ["GET /pantry", null, "get_pantry", undefined],
    ["POST /pantry", { food_id: 5, name: " milk " }, "add_pantry_item", { p_food_id: 5, p_name: "milk" }],
    ["DELETE /pantry/12", null, "remove_pantry_item", { p_pantry_item_id: 12 }],
    ["GET /plans/2026-12-22", null, "get_meal_plan", { p_date: "2026-12-22" }],
    ["GET /weights", null, "get_weight_log", undefined],
    ["POST /weights", { today: "2026-12-22", weight_kg: 79.4 }, "log_weight", {
      p_weight_kg: 79.4,
      p_today: "2026-12-22",
    }],
    ["GET /batches?from=2026-12-22", null, "get_batches", { p_from: "2026-12-22" }],
    ["GET /recipes", null, "get_saved_recipes", undefined],
    ["GET /recipes/7", null, "get_recipe", { p_recipe_id: 7 }],
    ["PUT /recipes/7/marks", { liked: true, saved: false }, "mark_recipe", {
      p_recipe_id: 7,
      p_liked: true,
      p_saved: false,
    }],
  ];
  for (const [line, body, name, args] of cases) {
    const deps = fakeDeps({ [name]: { done: name } });
    const r = await handle(request(line, body), deps);
    assertEquals(r, { status: 200, body: { done: name } }, line);
    assertEquals(deps.calls, [{ as: "user", name, args }], line);
  }
});

Deno.test("only the food search uses the backend's key, and needs 2 letters", async () => {
  const deps = fakeDeps({ search_foods: [{ food_id: 1 }] });
  assertEquals((await handle(request("GET /foods?q=mi"), deps)).body, [{ food_id: 1 }]);
  assertEquals(deps.calls[0].as, "backend");
  assertEquals((await handle(request("GET /foods?q=m"), deps)).body, []);
  assertEquals(deps.calls.length, 1);
});

Deno.test("a barcode finds its product, whichever way the phone reads it", async () => {
  const deps = fakeDeps({ food_by_barcode: [{ food_id: 9 }] });
  assertEquals((await handle(request("GET /foods?barcode=9300652010374"), deps)).body, [{ food_id: 9 }]);
  await handle(request("GET /foods?barcode=012345678905"), deps);
  assertEquals(deps.calls, [
    { as: "backend", name: "food_by_barcode", args: { p_barcode: "9300652010374" } },
    { as: "backend", name: "food_by_barcode", args: { p_barcode: "0012345678905" } },
  ]);
  assertEquals((await handle(request("GET /foods?barcode=https://x.test"), deps)).body, []);
  assertEquals(deps.calls.length, 2);
});

Deno.test("a safe profile is saved", async () => {
  const deps = fakeDeps({ get_account: { profile: null }, save_profile: "saved" });
  const r = await handle(request("PUT /profile", { today: "2026-12-22", profile: PROFILE }), deps);
  assertEquals(r, { status: 200, body: "saved" });
});

Deno.test("unsafe profiles are never saved, whatever the app sends", async () => {
  const unsafe = [
    { ...PROFILE, birth_date: "2010-01-01" }, // under 18
    { ...PROFILE, goal: { type: "lose_fat", goal_weight_kg: 55, goal_date: "2028-01-01" } }, // BMI under 18.5
    { ...PROFILE, goal: { type: "lose_fat", goal_weight_kg: 70, goal_date: "2027-01-10" } }, // too fast
    { ...PROFILE, custom_macros: { protein_g: 50, fat_g: 20, carbs_g: 50 } }, // 580 kcal
  ];
  for (const profile of unsafe) {
    const deps = fakeDeps({ get_account: { profile: null } });
    const r = await handle(request("PUT /profile", { today: "2026-12-22", profile }), deps);
    assertEquals(r.status, 422);
    assertEquals(deps.calls.map((c) => c.name), ["get_account"]);
  }
});

Deno.test("a made-up date can't be used to get around the checks", async () => {
  const deps = fakeDeps();
  const r = await handle(request("PUT /profile", { today: "2030-01-01", profile: PROFILE }), deps);
  assertEquals(r.status, 400);
  assertEquals(deps.calls, []);
});

Deno.test("bad requests are refused before the database is touched", async () => {
  const bad: [string, unknown, number][] = [
    ["GET /nope", null, 404],
    ["DELETE /account", null, 404],
    ["DELETE /pantry/abc", null, 404],
    ["GET /plans/today", null, 404],
    ["GET /recipes/7/extra", null, 404],
    ["GET /pantry/1/2/3", null, 404],
    ["PUT /settings", { meals_per_day: 9 }, 400],
    ["POST /pantry", { name: "milk" }, 400],
    ["PUT /preferences", { exclude_group: ["chocolate"] }, 400],
  ];
  for (const [line, body, status] of bad) {
    const deps = fakeDeps();
    assertEquals((await handle(request(line, body), deps)).status, status, line);
    assertEquals(deps.calls, [], line);
  }
});

Deno.test("someone else's recipe and an unknown food are 'not found'", async () => {
  assertEquals((await handle(request("GET /recipes/7"), fakeDeps())).status, 404);
  const noFood = fakeDeps({ add_pantry_item: Object.assign(new Error("fk"), { code: "23503" }) });
  assertEquals((await handle(request("POST /pantry", { food_id: 1, name: "x" }), noFood)).status, 404);
});

Deno.test("checking a food to leave out searches for it and suggests a close spelling", async () => {
  const deps = fakeDeps({ search_foods: [{ name: "mushroom", food_name: "Mushroom, common, fresh, raw" }] });
  const r = await handle(request("GET /foods?exclude=mushrom"), deps);
  assertEquals(r.body, { matches: false, suggestions: ["mushroom"] });
  assertEquals(deps.calls, [{ as: "backend", name: "search_foods", args: { p_query: "mushrom", p_limit: 25 } }]);
});

Deno.test("a weigh-in is saved even when it makes the goal unsafe, but not with a wrong date or weight", async () => {
  // 80 kg to 75 kg in 10 days is far too fast, and saving the profile would be refused
  const goal = { type: "lose_fat", goal_weight_kg: 75, goal_date: "2027-01-01" };
  const deps = fakeDeps({ get_account: { profile: { ...PROFILE, goal } }, log_weight: { saved: true } });
  const r = await handle(request("POST /weights", { today: "2026-12-22", weight_kg: 82 }), deps);
  assertEquals(r, { status: 200, body: { saved: true } });
  for (const bad of [{ today: "2026-12-01", weight_kg: 80 }, { today: "2026-12-22", weight_kg: 8 }]) {
    assertEquals((await handle(request("POST /weights", bad), deps)).status, 400);
  }
  assertEquals(deps.calls.length, 1);
});

const BATCH = { recipe_id: 7, cooked_on: "2026-12-22", portions: [{ eat_on: "2026-12-23", slot: "lunch" }] };
const MILK = { food_id: 10, food_name: "Milk", food_groups: ["lactose"], packaged: false, ingredients_text: null };
const batchDeps = (exclude_group: string[], create_batch: unknown = 3) =>
  fakeDeps({
    get_recipe: { ingredients: [{ name: "milk", food_id: 10 }] },
    get_account: { preferences: { exclude_food: [], exclude_group } },
    foods_by_id: [MILK],
    create_batch,
    get_batches: [{ batch_id: 3 }],
  });

Deno.test("batch cooking a recipe saves its portions", async () => {
  const deps = batchDeps([]);
  const r = await handle(request("POST /batches", BATCH), deps);
  assertEquals(r, { status: 200, body: [{ batch_id: 3 }] });
  assertEquals(deps.calls.find((c) => c.name === "create_batch")?.args, {
    p_recipe_id: 7,
    p_cooked_on: "2026-12-22",
    p_portions: [{ eat_on: "2026-12-23", slot: "lunch", position: 1 }],
  });
});

Deno.test("a recipe with a food the user now leaves out can't be batch cooked", async () => {
  const deps = batchDeps(["lactose"]);
  const r = await handle(request("POST /batches", BATCH), deps);
  assertEquals(r.status, 422);
  assertEquals(r.body, {
    error: "excluded",
    message: "This recipe no longer fits your food preferences: milk (contains lactose).",
  });
  assertEquals(deps.calls.some((c) => c.name === "create_batch"), false);
});

Deno.test("a slot that already has a portion gives a clear answer", async () => {
  const taken = Object.assign(new Error("duplicate key"), { code: "23505" });
  const r = await handle(request("POST /batches", BATCH), batchDeps([], taken));
  assertEquals([r.status, (r.body as { error: string }).error], [409, "slot_taken"]);
});

Deno.test("impossible batches are refused, and only your own can be deleted", async () => {
  const bad = [
    { ...BATCH, portions: [] },
    { ...BATCH, portions: [{ eat_on: "2026-12-21", slot: "lunch" }] },
    { ...BATCH, cooked_on: "2026-12-10" },
    { ...BATCH, portions: Array(13).fill(BATCH.portions[0]) },
  ];
  for (const b of bad) assertEquals((await handle(request("POST /batches", b), batchDeps([]))).status, 400);
  assertEquals((await handle(request("GET /batches"), batchDeps([]))).status, 400);
  assertEquals((await handle(request("DELETE /batches/3"), fakeDeps({ delete_batch: true }))).status, 200);
  assertEquals((await handle(request("DELETE /batches/3"), fakeDeps({ delete_batch: false }))).status, 404);
});
