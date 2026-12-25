// Which request does what. No web or database code here, so the tests can run
// it with a fake database.
//
//   GET    /account                 profile, settings and preferences
//   PUT    /profile                 save the profile; unsafe goals are refused
//   GET    /weights                 weigh-ins, newest first
//   POST   /weights                 log today's weight; always saved, even if the goal is no longer safe
//   PUT    /settings                units, meals and snacks per day
//   PUT    /preferences             cuisines and exclusions
//   GET    /pantry                  the pantry
//   POST   /pantry                  add a food
//   DELETE /pantry/{id}             remove an item
//   GET    /foods?q=chick           food search for the autocomplete
//   GET    /foods?barcode=93...     the packaged product with that barcode, as a list of 0 or 1
//   GET    /foods?exclude=nuts      does a food to leave out match anything? If not, close spellings
//   GET    /plans/{YYYY-MM-DD}      that day's current plan, or null
//   GET    /batches?from=2026-12-25  batches with a portion on or after that day
//   POST   /batches                 batch cook a recipe; refused if it has an excluded food
//   DELETE /batches/{id}            remove a batch and its portions
//   GET    /recipes                 liked and saved recipes
//   GET    /recipes/{id}            one recipe
//   PUT    /recipes/{id}/marks      set liked and saved

import type { z } from "zod";
import { dailyTarget, type Profile, weighedOn } from "../_shared/logic/profile.ts";
import { isUsersToday } from "../_shared/today.ts";
import { exclusionReason, type Exclusions, type TaggedFood } from "../_shared/exclusion.ts";
import { cleanBarcode } from "./barcode.ts";
import { checkExclusion } from "./exclusions.ts";
import {
  BatchBody,
  IsoDate,
  MarkBody,
  PantryBody,
  PreferencesBody,
  ProfileBody,
  SettingsBody,
  WeightBody,
} from "./requests.ts";

export interface ApiRequest {
  method: string;
  /** The path after /app-api, split at the slashes. */
  path: string[];
  query: URLSearchParams;
  body: unknown;
}

/** Runs a database function by name and returns its result. */
type Call = (name: string, args?: Record<string, unknown>) => Promise<unknown>;

export interface ApiDeps {
  /** As the signed-in user: row-level security applies. */
  asUser: Call;
  /** With the backend's own key: only for the food tables. */
  asBackend: Call;
  now: Date;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

const ok = (body: unknown): ApiResponse => ({ status: 200, body });
const notFound: ApiResponse = { status: 404, body: { error: "not_found" } };

/** A database id from the path, or null if it isn't a positive whole number. */
function id(text: string | undefined): number | null {
  return text !== undefined && /^[1-9]\d{0,14}$/.test(text) ? Number(text) : null;
}

/**
 * Checks the body against a schema, then runs `next` with the checked data.
 * z.ZodType<T> means "a schema that produces a T", so `next` gets the right type.
 */
async function withBody<T>(schema: z.ZodType<T>, body: unknown, next: (data: T) => Promise<ApiResponse>) {
  const parsed = schema.safeParse(body);
  if (parsed.success) return await next(parsed.data);
  const issues = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
  return { status: 400, body: { error: "invalid_request", issues } };
}

export async function handle(req: ApiRequest, deps: ApiDeps): Promise<ApiResponse> {
  const { asUser, asBackend } = deps;
  const [resource, param, action] = req.path;
  const route = `${req.method} ${resource ?? ""}`;
  if (req.path.length > 3 || (action !== undefined && resource !== "recipes")) return notFound;

  // Routes without anything after the first part
  if (param === undefined) {
    switch (route) {
      case "GET account":
        return ok(await asUser("get_account"));

      case "PUT profile":
        return await withBody(ProfileBody, req.body, async ({ today, profile }) => {
          if (!isUsersToday(today, deps.now)) {
            return { status: 400, body: { error: "wrong_date", message: "Check the date on your phone." } };
          }
          // The app blocks unsafe goals too, but this is the check that counts
          // (CLAUDE.md rule 2): nothing unsafe can be saved, whatever is sent.
          const saved = (await asUser("get_account")) as { profile: Profile | null };
          const target = dailyTarget(
            { ...profile, weighed_on: weighedOn(profile.weight_kg, saved.profile, today) },
            today,
          );
          if (!target.ok) return { status: 422, body: { error: "target_blocked", errors: target.errors } };
          return ok(await asUser("save_profile", { p_profile: profile, p_today: today }));
        });

      case "GET weights":
        return ok(await asUser("get_weight_log"));

      case "POST weights":
        // No goal check here, on purpose: generate-meals and the app both work the
        // target out again each time, so an unsafe goal blocks meals, not the weigh-in
        return await withBody(WeightBody, req.body, async ({ today, weight_kg }) => {
          if (!isUsersToday(today, deps.now)) {
            return { status: 400, body: { error: "wrong_date", message: "Check the date on your phone." } };
          }
          return ok(await asUser("log_weight", { p_weight_kg: weight_kg, p_today: today }));
        });

      case "PUT settings":
        return await withBody(
          SettingsBody,
          req.body,
          async (settings) => ok(await asUser("save_settings", { p_settings: settings })),
        );

      case "PUT preferences":
        return await withBody(
          PreferencesBody,
          req.body,
          async (preferences) => ok(await asUser("save_preferences", { p_preferences: preferences })),
        );

      case "GET pantry":
        return ok(await asUser("get_pantry"));

      case "POST pantry":
        return await withBody(PantryBody, req.body, async ({ food_id, name }) => {
          try {
            return ok(await asUser("add_pantry_item", { p_food_id: food_id, p_name: name }));
          } catch (err) {
            const code = (err as { code?: string }).code;
            if (code === "P0422") {
              return { status: 422, body: { error: "pantry_full", message: "Your pantry is full (150 items)." } };
            }
            if (code === "23503") return notFound; // foreign key: no such food
            throw err;
          }
        });

      case "GET foods": {
        const scanned = req.query.get("barcode");
        if (scanned !== null) {
          const barcode = cleanBarcode(scanned);
          return ok(barcode ? await asBackend("food_by_barcode", { p_barcode: barcode }) : []);
        }
        const excluded = req.query.get("exclude")?.trim().slice(0, 100);
        if (excluded) {
          const search = async (p_query: string, p_limit: number) =>
            ((await asBackend("search_foods", { p_query, p_limit })) ?? []) as { name: string; food_name: string }[];
          const check = checkExclusion(excluded, await search(excluded, 25));
          if (check.matches || check.suggestions.length > 0) return ok(check);
          // The search misses some typos ("avacado"), so look for close spellings among foods that start the same way
          return ok(checkExclusion(excluded, await search(excluded.slice(0, 2), 200)));
        }
        const q = (req.query.get("q") ?? "").trim().slice(0, 100);
        return ok(q.length < 2 ? [] : await asBackend("search_foods", { p_query: q, p_limit: 10 }));
      }

      case "GET batches": {
        const from = IsoDate.safeParse(req.query.get("from"));
        if (!from.success) return { status: 400, body: { error: "invalid_request" } };
        return ok(await asUser("get_batches", { p_from: from.data }));
      }

      case "POST batches":
        return await withBody(BatchBody, req.body, (batch) => createBatch(batch, deps));

      case "GET recipes":
        return ok(await asUser("get_saved_recipes"));
    }
    return notFound;
  }

  if (route === "GET plans" && IsoDate.safeParse(param).success) {
    return ok(await asUser("get_meal_plan", { p_date: param }));
  }

  const rowId = id(param);
  if (rowId === null) return notFound;

  if (route === "DELETE pantry") return ok(await asUser("remove_pantry_item", { p_pantry_item_id: rowId }));

  if (route === "DELETE batches") return (await asUser("delete_batch", { p_batch_id: rowId })) ? ok(null) : notFound;

  if (route === "GET recipes" && action === undefined) {
    const recipe = await asUser("get_recipe", { p_recipe_id: rowId });
    return recipe ? ok(recipe) : notFound;
  }

  if (route === "PUT recipes" && action === "marks") {
    return await withBody(MarkBody, req.body, async ({ liked, saved }) => {
      const recipe = await asUser("mark_recipe", { p_recipe_id: rowId, p_liked: liked, p_saved: saved });
      return recipe ? ok(recipe) : notFound;
    });
  }

  return notFound;
}

/** Saves a batch, unless the recipe has a food the user leaves out (CLAUDE.md rule 8). */
async function createBatch(
  { recipe_id, cooked_on, portions }: z.infer<typeof BatchBody>,
  { asUser, asBackend, now }: ApiDeps,
): Promise<ApiResponse> {
  if (!isUsersToday(cooked_on, now)) {
    return { status: 400, body: { error: "wrong_date", message: "Check the date on your phone." } };
  }
  const recipe = (await asUser("get_recipe", { p_recipe_id: recipe_id })) as
    | { ingredients: { name: string; food_id: number }[] }
    | null;
  if (!recipe) return notFound;

  // The recipe may be older than the user's latest food preferences
  const { preferences } = (await asUser("get_account")) as { preferences: Exclusions };
  const foods =
    (await asBackend("foods_by_id", { p_food_ids: recipe.ingredients.map((i) => i.food_id) })) as (TaggedFood & {
      food_id: number;
    })[];
  for (const { name, food_id } of recipe.ingredients) {
    const reason = exclusionReason(name, foods.find((f) => f.food_id === food_id) ?? null, preferences);
    if (reason) {
      const message = `This recipe no longer fits your food preferences: ${name} (${reason}).`;
      return { status: 422, body: { error: "excluded", message } };
    }
  }

  try {
    const batchId = await asUser("create_batch", {
      p_recipe_id: recipe_id,
      p_cooked_on: cooked_on,
      p_portions: portions,
    });
    return batchId ? ok(await asUser("get_batches", { p_from: cooked_on })) : notFound;
  } catch (err) {
    if ((err as { code?: string }).code !== "23505") throw err; // unique_violation: the slot has a portion
    const message = "One of those meals already has a batch portion. Pick another, or remove the other batch.";
    return { status: 409, body: { error: "slot_taken", message } };
  }
}
