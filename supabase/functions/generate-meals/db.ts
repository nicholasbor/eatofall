// Database calls for generate-meals. They go through Postgres functions
// (supabase/migrations/20261211120000_meal_generation.sql) using supabase-js's
// .rpc(), which is how a client runs a stored function by name.

import type { SupabaseContext } from "@supabase/server";
import type { BatchPortion, KeptMeal, SavedPlan } from "./kept.ts";
import type { PlanResult } from "./plan.ts";
import type { Account, PantryItem } from "./input.ts";
import type { Source } from "./request.ts";
import type { Food, SavedRecipe } from "./types.ts";

/** A supabase-js client, as withSupabase hands it to index.ts. */
type SupabaseClient = SupabaseContext["supabase"];

/** Postgres returns numeric columns as numbers or strings; make them numbers. */
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v));

interface FoodRow {
  food_id: number | null;
  food_name: string | null;
  kcal_per_100g: number | string | null;
  protein_g_per_100g: number | string | null;
  fat_g_per_100g: number | string | null;
  carbs_g_per_100g: number | string | null;
  food_groups: string[] | null;
  each_g: number | string | null;
  /** Only foods_by_id returns these two: the name lookup never finds packaged products. */
  packaged?: boolean;
  ingredients_text?: string | null;
}

/** A database row as a Food, or null when the name had no match. */
function toFood(row: FoodRow): Food | null {
  if (row.food_id === null) return null;
  return {
    food_id: row.food_id,
    food_name: row.food_name ?? "",
    kcal_per_100g: num(row.kcal_per_100g),
    protein_g_per_100g: num(row.protein_g_per_100g),
    fat_g_per_100g: num(row.fat_g_per_100g),
    carbs_g_per_100g: num(row.carbs_g_per_100g),
    food_groups: row.food_groups ?? [],
    each_g: row.each_g === null ? null : num(row.each_g),
    packaged: row.packaged ?? false,
    ingredients_text: row.ingredients_text ?? null,
  };
}

/** Runs a database function and returns its result, or throws. */
async function call<T>(db: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name} failed: ${error.message}`);
  return data as T;
}

/** The user's profile, settings and preferences. `db` is the signed-in user's client. */
export function loadAccount(db: SupabaseClient): Promise<Account> {
  return call<Account>(db, "get_account");
}

/** The foods to cook with: the user's pantry, or the list of common supermarket foods (backend-only). */
export function loadFoods(db: SupabaseClient, admin: SupabaseClient, source: Source): Promise<PantryItem[]> {
  return source === "any" ? call<PantryItem[]>(admin, "common_ingredients") : call<PantryItem[]>(db, "get_pantry");
}

export function loadReusable(db: SupabaseClient, planDate: string): Promise<SavedRecipe[]> {
  return call<SavedRecipe[]>(db, "reusable_recipes", { p_date: planDate });
}

/** The day's current plan, or null. */
export function loadPlan(db: SupabaseClient, planDate: string): Promise<SavedPlan | null> {
  return call<SavedPlan | null>(db, "get_meal_plan", { p_date: planDate });
}

/** The batch portions set aside for a day. */
export function loadBatchPortions(db: SupabaseClient, planDate: string): Promise<BatchPortion[]> {
  return call<BatchPortion[]>(db, "batch_portions_on", { p_date: planDate });
}

/** Foods by id. `admin` must be the service-role client. */
export async function loadFoodsById(admin: SupabaseClient, ids: number[]): Promise<Map<number, Food>> {
  const rows = await call<FoodRow[]>(admin, "foods_by_id", { p_food_ids: ids });
  return new Map(rows.flatMap((row) => {
    const food = toFood(row);
    return food ? [[food.food_id, food] as const] : [];
  }));
}

/** Names of the meals planned for this day and the 2 days before, newest first. */
export function loadRecentMeals(db: SupabaseClient, planDate: string): Promise<string[]> {
  return call<string[]>(db, "recent_meal_names", { p_date: planDate });
}

/**
 * Finds the food for every name. Pantry items already know their food (the
 * user picked it), so only the basics are looked up by name.
 * `admin` must be the service-role client: the nutrition tables are backend-only.
 */
export async function matchFoods(
  admin: SupabaseClient,
  names: string[],
  pantry: PantryItem[],
): Promise<Map<string, Food | null>> {
  const idByName = new Map(pantry.map((i) => [i.name, i.food_id]));
  const [byId, byName] = await Promise.all([
    call<FoodRow[]>(admin, "foods_by_id", { p_food_ids: [...idByName.values()] }),
    call<(FoodRow & { name: string })[]>(admin, "match_ingredients", {
      p_names: names.filter((n) => !idByName.has(n)),
    }),
  ]);
  const foods = new Map(byId.map((row) => [row.food_id, toFood(row)]));
  const matched = new Map(byName.map((row) => [row.name, toFood(row)]));
  return new Map(names.map((name) => {
    const id = idByName.get(name);
    return [name, (id === undefined ? matched.get(name) : foods.get(id)) ?? null];
  }));
}

/** Result of trying to start a generation: an id, or "over the daily limit". */
export type StartResult = { ok: true; generationId: number } | { ok: false; limited: true; message: string };

/** Checks the daily limit and logs the attempt. `db` is the signed-in user's client. */
export async function startGeneration(db: SupabaseClient): Promise<StartResult> {
  const { data, error } = await db.rpc("start_meal_generation", { p_daily_limit: 10 });
  if (error) {
    if (error.code === "P0429") return { ok: false, limited: true, message: error.message };
    throw new Error(`start_meal_generation failed: ${error.message}`);
  }
  return { ok: true, generationId: num(data) };
}

export async function failGeneration(db: SupabaseClient, generationId: number, reason: string, aiCalls: number) {
  const { error } = await db.rpc("fail_meal_generation", {
    p_generation_id: generationId,
    p_error: reason,
    p_ai_calls: aiCalls,
  });
  if (error) console.error(`fail_meal_generation failed: ${error.message}`);
}

/**
 * Saves a successful plan (recipes, plan, entries) in one transaction; returns
 * the plan_id. `kept` meals point at the recipes they already have.
 */
export async function savePlan(
  db: SupabaseClient,
  generationId: number,
  planDate: string,
  plan: Extract<PlanResult, { ok: true }>,
  model: string,
  kept: KeptMeal[] = [],
): Promise<number> {
  const payload = {
    plan_date: planDate,
    target: plan.target,
    totals: plan.totals,
    ai_calls: plan.ai_calls,
    meals: [
      ...kept.map(({ slot, position, recipe_id, batch_id }) => ({ slot, position, servings: 1, recipe_id, batch_id })),
      ...plan.meals.map((m) => ({
        slot: m.slot,
        position: m.position,
        servings: 1, // the day's plan counts one serving per person
        recipe: {
          name: m.name,
          cuisine: m.cuisine,
          servings: m.servings,
          ingredients: m.ingredients,
          steps: m.steps,
          prep_minutes: m.prep_minutes,
          kcal_per_serving: m.nutrition.kcal,
          protein_g: m.nutrition.protein_g,
          fat_g: m.nutrition.fat_g,
          carbs_g: m.nutrition.carbs_g,
          model,
          origin_recipe_id: m.origin_recipe_id,
        },
      })),
    ],
  };
  const { data, error } = await db.rpc("save_meal_plan", { p_generation_id: generationId, p_plan: payload });
  if (error) throw new Error(`save_meal_plan failed: ${error.message}`);
  return num(data);
}
