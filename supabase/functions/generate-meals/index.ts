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
import { failGeneration, matchFoods, savePlan, startGeneration } from "./db.ts";
import { generatePlan } from "./plan.ts";
import { GenerateMealsRequest } from "./request.ts";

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
    const parsed = GenerateMealsRequest.safeParse(body);
    if (!parsed.success) {
      return json({
        error: "invalid_request",
        issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      }, 400);
    }
    const request = parsed.data;

    // 2. Daily limit (10 per rolling 24 hours), counted in the database
    const start = await startGeneration(ctx.supabase);
    if (!start.ok) return json({ error: "rate_limited", message: start.message }, 429);

    // 3. Generate, check and scale the meals
    let plan;
    try {
      plan = await generatePlan(request, {
        matchFoods: (names) => matchFoods(ctx.supabaseAdmin, names),
        writeMeals: claudeWriter(apiKey),
      });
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

    // 4. Save the day and return it
    try {
      const planId = await savePlan(ctx.supabase, start.generationId, request.plan_date, plan, MODEL);
      return json({ plan_id: planId, plan_date: request.plan_date, ...plan });
    } catch (err) {
      console.error(err);
      await failGeneration(ctx.supabase, start.generationId, String(err), plan.ai_calls);
      return json({ error: "server_error" }, 500);
    }
  }),
);
