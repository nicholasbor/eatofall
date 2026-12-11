// Database calls for generate-meals. They go through Postgres functions
// (supabase/migrations/20261211120000_meal_generation.sql) using supabase-js's
// .rpc(), which is how a client runs a stored function by name.

import type { SupabaseContext } from "@supabase/server";
import type { PlanResult } from "./plan.ts";
import type { Food } from "./types.ts";

/** A supabase-js client, as withSupabase hands it to index.ts. */
type SupabaseClient = SupabaseContext["supabase"];

/** Postgres returns numeric columns as numbers or strings; make them numbers. */
const num = (v: unknown): number => (typeof v === "number" ? v : Number(v));

interface MatchRow {
  name: string;
  food_id: number | null;
  food_name: string | null;
  kcal_per_100g: number | string | null;
  protein_g_per_100g: number | string | null;
  fat_g_per_100g: number | string | null;
  carbs_g_per_100g: number | string | null;
  food_groups: string[] | null;
  each_g: number | string | null;
}

/**
 * Looks up every name in one call to match_ingredients().
 * `admin` must be the service-role client: the nutrition tables are backend-only.
 */
export async function matchFoods(admin: SupabaseClient, names: string[]): Promise<Map<string, Food | null>> {
  const { data, error } = await admin.rpc("match_ingredients", { p_names: names });
  if (error) throw new Error(`match_ingredients failed: ${error.message}`);

  const result = new Map<string, Food | null>();
  for (const row of (data ?? []) as MatchRow[]) {
    result.set(
      row.name,
      row.food_id === null ? null : {
        food_id: row.food_id,
        food_name: row.food_name ?? row.name,
        kcal_per_100g: num(row.kcal_per_100g),
        protein_g_per_100g: num(row.protein_g_per_100g),
        fat_g_per_100g: num(row.fat_g_per_100g),
        carbs_g_per_100g: num(row.carbs_g_per_100g),
        food_groups: row.food_groups ?? [],
        each_g: row.each_g === null ? null : num(row.each_g),
      },
    );
  }
  return result;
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

/** Saves a successful plan (recipes, plan, entries) in one transaction; returns the plan_id. */
export async function savePlan(
  db: SupabaseClient,
  generationId: number,
  planDate: string,
  plan: Extract<PlanResult, { ok: true }>,
  model: string,
): Promise<number> {
  const payload = {
    plan_date: planDate,
    target: plan.target,
    totals: plan.totals,
    ai_calls: plan.ai_calls,
    meals: plan.meals.map((m) => ({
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
      },
    })),
  };
  const { data, error } = await db.rpc("save_meal_plan", { p_generation_id: generationId, p_plan: payload });
  if (error) throw new Error(`save_meal_plan failed: ${error.message}`);
  return num(data);
}
