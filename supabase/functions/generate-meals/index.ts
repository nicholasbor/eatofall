// POST /generate-meals: the Edge Function's entry point. This file is the
// "framework" layer: it reads the HTTP request, checks who is calling, and
// wires the real database and AI into plan.ts, where the logic lives.
//
// withSupabase({ auth: "user" }) only lets signed-in users through (it checks
// the JWT the app sends) and hands us two database clients:
//   ctx.supabase       acts as the signed-in user, so row-level security applies
//   ctx.supabaseAdmin  the backend's own key, for the backend-only food tables

import { withSupabase } from "@supabase/server";
import { claudeWriter, MODEL } from "./claude.ts";
import { isUsersToday } from "../_shared/today.ts";
import {
  failGeneration,
  loadAccount,
  loadBatchPortions,
  loadFoods,
  loadFoodsById,
  loadPlan,
  loadRecentMeals,
  loadReusable,
  matchFoods,
  savePlan,
  startGeneration,
} from "./db.ts";
import { buildInput, type PantryItem } from "./input.ts";
import { fromBatches, keptExclusion, type KeptMeal, splitForSwap } from "./kept.ts";
import { planDay, prepareDay } from "./plan.ts";
import { GenerateMealsBody } from "./request.ts";

const json = (body: unknown, status = 200) => Response.json(body, { status });

Deno.serve(
  withSupabase({ auth: "user" }, async (req, ctx) => {
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      console.error("ANTHROPIC_API_KEY is not set in the Edge Function secrets");
      return json({ error: "server_not_configured" }, 500);
    }

    // 1. Check the request body against the schema in request.ts
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ error: "invalid_json", message: "The request body must be JSON" }, 400);
    }
    const parsed = GenerateMealsBody.safeParse(body);
    if (!parsed.success) {
      return json({
        error: "invalid_request",
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      }, 400);
    }
    const { plan_date, source, ideas, swap, batch_friendly } = parsed.data;
    if (!isUsersToday(plan_date)) {
      return json({ error: "wrong_date", message: "Check the date on your phone, then try again." }, 400);
    }

    // 2. Load the user's profile, preferences and the foods to cook with, and work out a safe target
    let prepared, saved;
    let kept: KeptMeal[] = [];
    try {
      let account;
      let pantry: PantryItem[] = [];
      [account, pantry] = await Promise.all([
        loadAccount(ctx.supabase),
        loadFoods(ctx.supabase, ctx.supabaseAdmin, source),
      ]);
      const input = buildInput(account, pantry, plan_date, { source, ideas });
      if (!input.ok) return json({ error: input.error, message: input.message }, 422);
      let only;
      if (swap) {
        const split = splitForSwap(await loadPlan(ctx.supabase, plan_date), swap);
        if (!split.ok) return json({ error: split.error, message: split.message }, 409);
        ({ kept, only } = split);
      } else {
        kept = fromBatches(await loadBatchPortions(ctx.supabase, plan_date));
      }
      if (kept.length > 0) {
        const ids = kept.flatMap((m) => m.ingredients.map((i) => i.food_id));
        const bad = keptExclusion(kept, await loadFoodsById(ctx.supabaseAdmin, ids), input.request.preferences);
        if (bad) {
          const next = bad.meal.batch_id ? "Remove that batch in Settings first." : "Plan different meals instead.";
          const message = `“${bad.meal.name}” no longer fits your food preferences (${bad.reason}). ${next}`;
          return json({ error: "kept_meal_excluded", message }, 422);
        }
      }
      // Ingredients that can't reach the target stop here: no AI call, and no try used up
      prepared = await prepareDay(
        { ...input.request, kept, only, batch_friendly },
        (names) => matchFoods(ctx.supabaseAdmin, names, pantry),
      );
      if (!prepared.ok) return json(prepared, 422);
      let recent_meals: string[];
      [saved, recent_meals] = await Promise.all([
        loadReusable(ctx.supabase, plan_date),
        loadRecentMeals(ctx.supabase, plan_date),
      ]);
      prepared.ctx = { ...prepared.ctx, req: { ...prepared.ctx.req, recent_meals } };
    } catch (err) {
      console.error(err);
      return json({ error: "server_error" }, 500);
    }

    // 3. Daily limit (10 per rolling 24 hours), counted in the database
    const start = await startGeneration(ctx.supabase);
    if (!start.ok) return json({ error: "rate_limited", message: start.message }, 429);

    // 4. Generate, check and scale the meals
    let plan;
    try {
      plan = await planDay(prepared.ctx, claudeWriter(apiKey), saved);
    } catch (err) {
      console.error(err);
      await failGeneration(ctx.supabase, start.generationId, String(err), 0);
      return json({ error: "server_error" }, 500);
    }

    if (!plan.ok) {
      await failGeneration(
        ctx.supabase,
        start.generationId,
        `${plan.error}: ${plan.problems.join(" | ")}`,
        plan.ai_calls,
      );
      return json(plan, 422);
    }

    // 5. Save the day and return it
    try {
      const planId = await savePlan(ctx.supabase, start.generationId, plan_date, plan, MODEL, kept);
      return json({ plan_id: planId, plan_date, ...plan });
    } catch (err) {
      console.error(err);
      await failGeneration(ctx.supabase, start.generationId, String(err), plan.ai_calls);
      return json({ error: "server_error" }, 500);
    }
  }),
);
