// The meal generation flow, without any web or database code
// (CLAUDE.md rule 6). The two things it needs from outside, the food lookup
// and the AI call, are passed in as `deps`. The real Edge Function passes the
// real ones; the tests pass fakes, so the whole flow can be tested offline.

import { assignMeals, checkMeal, slotKey } from "./checks.ts";
import { addMacros, deviation, divideMacros, roundMacros, totalOf, ZERO } from "./nutrition.ts";
import { BASICS, buildOffer } from "./pantry.ts";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt.ts";
import type { AiMeal, AiPlan } from "./recipeSchema.ts";
import type { GenerateMealsRequest, Source } from "./request.ts";
import { fitDay, kcalOnTarget, MACRO_TOLERANCE, roundGrams, scaleMeal } from "./scaling.ts";
import { fitMacros } from "./macroFit.ts";
import { pickReused } from "./reuse.ts";
import { normaliseName } from "./names.ts";
import { slotTargets } from "./slots.ts";
import type { CheckedItem } from "./checks.ts";
import type { Flag, Food, Ingredient, Macros, PlannedMeal, Preferences, SavedRecipe, SlotTarget } from "./types.ts";

/** Per go at the day: the first try, plus one retry for meals that failed (docs/recipe-generation.md step 4). */
export const MEAL_AI_CALLS = 2;
/** In total: one more call is allowed when the day misses the ±5% macro limit. */
export const MAX_AI_CALLS = 3;

/**
 * What generatePlan needs: a checked request. Omit<...> & {...} means "the
 * request type, but with preferences as plain strings, and source and ideas
 * optional", so tests can build one easily.
 */
export type PlanInput =
  & Omit<GenerateMealsRequest, "preferences" | "source" | "ideas">
  & { preferences: Preferences; source?: Source; ideas?: string };

export type AiResult = { ok: true; plan: AiPlan } | { ok: false; error: string };

export interface PlanDeps {
  /** Looks up each name in the nutrition database; null = no confident match. */
  matchFoods(names: string[]): Promise<Map<string, Food | null>>;
  /** Asks the AI for recipes. */
  writeMeals(system: string, user: string): Promise<AiResult>;
}

export type PlanResult =
  | {
    ok: true;
    meals: PlannedMeal[];
    target: Macros;
    totals: Macros;
    /** How far the day is from the target, as fractions (0.03 = 3% over). */
    deviation: Macros;
    flags: Flag[];
    ai_calls: number;
  }
  | {
    ok: false;
    error: "empty_pantry" | "generation_failed";
    message: string;
    problems: string[];
    flags: Flag[];
    ai_calls: number;
  };

export interface DoneMeal {
  target: SlotTarget;
  meal: AiMeal;
  items: CheckedItem[];
  /** The saved recipe this meal came from; missing when the AI wrote it. */
  origin_recipe_id?: number;
}

/** `saved` holds the user's liked and saved recipes that may be used today. */
export async function generatePlan(req: PlanInput, deps: PlanDeps, saved: SavedRecipe[] = []): Promise<PlanResult> {
  const prefs = req.preferences;

  // 1. Match the pantry (and basics) to foods, and drop anything excluded
  const matches = await deps.matchFoods([...req.pantry, ...BASICS]);
  const offer = buildOffer(req.pantry, matches, prefs);
  // Flags tell the user about their own pantry items. The common ingredients
  // aren't theirs, so there is nothing to tell.
  const flags = req.source === "any" ? [] : offer.flags;
  const ingredients = [...offer.allowed.values()];

  if (!ingredients.some((i) => !i.basic)) {
    return {
      ok: false,
      error: "empty_pantry",
      message: req.source === "any"
        ? "Your food preferences leave nothing to cook with."
        : "None of the pantry items can be used. Check the flagged items.",
      problems: [],
      flags,
      ai_calls: 0,
    };
  }

  const ctx: DayContext = { req, deps, offer, ingredients };

  // 2. Fill what we can from saved recipes; the AI writes only the rest. If
  //    that day doesn't work out, start again without them. When the user says
  //    what they feel like eating, saved recipes would ignore that, so skip them.
  const targets = slotTargets(req.target, req.meals_per_day, req.snacks_per_day);
  const reused = req.ideas ? [] : pickReused(targets, saved, offer, prefs);
  let used = 0;
  if (reused.length > 0) {
    const day = await buildDay(ctx, [], MEAL_AI_CALLS, reused);
    if (day.ok && day.macroMisses.length === 0) return finish(day, flags, req);
    used = day.ai_calls;
  }

  // 3. Build the day with the AI. If it can't get protein, fat and carbs within 5%, try
  //    once more with the AI told which way the day was off.
  const attempt = await buildDay(ctx, [], Math.min(MEAL_AI_CALLS, MAX_AI_CALLS - used));
  const first = { ...attempt, ai_calls: used + attempt.ai_calls };
  if (!first.ok || first.macroMisses.length === 0 || first.ai_calls >= MAX_AI_CALLS) {
    return finish(first, flags, req);
  }

  const feedback = [
    `The whole day came out ${first.macroMisses.join(", ")}. ` +
    "Choose ingredients and amounts so each meal's protein, fat and carbs match its guide more closely.",
  ];
  const second = await buildDay(ctx, feedback, MAX_AI_CALLS - first.ai_calls);
  return finish({ ...second, ai_calls: first.ai_calls + second.ai_calls }, flags, req);
}

interface DayContext {
  req: PlanInput;
  deps: PlanDeps;
  offer: ReturnType<typeof buildOffer>;
  ingredients: Ingredient[];
}

type DayResult =
  | { ok: true; meals: PlannedMeal[]; totals: Macros; deviation: Macros; macroMisses: string[]; ai_calls: number }
  | { ok: false; message: string; problems: string[]; ai_calls: number };

/** What the user can do when no day works out. */
function tryNext(req: PlanInput): string {
  const options = [
    ...(req.ideas ? ["change what you feel like eating"] : []),
    ...(req.source === "any" ? [] : ["add more pantry items"]),
  ];
  return options.length > 0 ? `Try again, or ${options.join(" or ")}.` : "Try again.";
}

/** Turns a day into the final answer: a plan, or a failure if anything is still off. */
function finish(day: DayResult, flags: Flag[], req: PlanInput): PlanResult {
  if (!day.ok) {
    return {
      ok: false,
      error: "generation_failed",
      message: day.message,
      problems: day.problems,
      flags,
      ai_calls: day.ai_calls,
    };
  }
  if (day.macroMisses.length > 0) {
    return {
      ok: false,
      error: "generation_failed",
      message: `Couldn't get protein, fat and carbs within 5% of your targets. ${tryNext(req)}`,
      problems: [`The day came out ${day.macroMisses.join(", ")}`],
      flags,
      ai_calls: day.ai_calls,
    };
  }
  return {
    ok: true,
    meals: day.meals,
    target: req.target,
    totals: day.totals,
    deviation: day.deviation,
    flags,
    ai_calls: day.ai_calls,
  };
}

/**
 * One go at the whole day: ask the AI (retrying failed meals within `budget`
 * calls), check and scale every meal, fit the macros, fit the calories.
 * `dayFeedback` is added to the first AI call (used for the macro retry).
 * `reused` meals are already done, so the AI isn't asked for those slots.
 */
async function buildDay(
  ctx: DayContext,
  dayFeedback: string[],
  budget: number,
  reused: DoneMeal[] = [],
): Promise<DayResult> {
  const { req, deps, offer, ingredients } = ctx;
  const prefs = req.preferences;
  const targets = slotTargets(req.target, req.meals_per_day, req.snacks_per_day);
  const done = new Map<string, DoneMeal>(reused.map((d) => [slotKey(d.target), d]));
  let todo = targets.filter((t) => !done.has(slotKey(t)));
  let feedback: string[] = dayFeedback;
  let aiCalls = 0;

  while (todo.length > 0 && aiCalls < budget) {
    aiCalls++;
    const result = await deps.writeMeals(SYSTEM_PROMPT, buildUserMessage(todo, ingredients, prefs, feedback, req));
    if (!result.ok) {
      feedback = [result.error];
      continue;
    }

    const { assigned, missing } = assignMeals(result.plan.meals, todo);
    const retry: SlotTarget[] = [...missing];
    feedback = missing.map((t) => `${slotKey(t)}: no meal was written for this slot`);

    for (const { target, meal } of assigned) {
      const check = checkMeal(meal, offer, prefs);
      if (!check.ok) {
        retry.push(target);
        feedback.push(`${slotKey(target)} "${meal.name}": ${check.problems.join("; ")}`);
        continue;
      }
      const scaled = scaleMeal(check.items, meal.servings, target.kcal);
      if (!scaled.ok) {
        retry.push(target);
        feedback.push(`${slotKey(target)} "${meal.name}": ${scaled.reason}. Change the amounts or the recipe.`);
        continue;
      }
      done.set(slotKey(target), { target, meal, items: scaled.items });
    }
    // Keep the day's order (breakfast, lunch, dinner, snacks) for the retry
    todo = targets.filter((t) => retry.includes(t));
  }

  if (todo.length > 0) {
    return {
      ok: false,
      message: `Couldn't write meals that fit your ${req.source === "any" ? "" : "pantry and "}target. ${tryNext(req)}`,
      problems: feedback,
      ai_calls: aiCalls,
    };
  }

  const ordered = targets.map((t) => done.get(slotKey(t))!);

  // a. Nudge ingredient amounts so protein, fat and carbs get close to target
  //     (macroFit.ts), then round them again to sensible amounts
  const isBasic = (item: CheckedItem) => offer.allowed.get(normaliseName(item.name))?.basic ?? false;
  const macroFitted = fitMacros(
    ordered.map((d) => ({ items: d.items, servings: d.meal.servings, kcal: d.target.kcal, fixed: isBasic })),
    req.target,
  ).map((items) => items.map((i) => ({ ...i, grams: roundGrams(i.food, i.grams) })));

  // b. Then make sure rounding hasn't pushed the day's calories outside ±5%
  const fitted = fitDay(ordered.map((d, i) => ({ items: macroFitted[i], servings: d.meal.servings })), req.target);
  const calorieFail = {
    ok: false as const,
    message: "Couldn't get the day within 5% of your calorie target. Try again.",
    problems: [],
    ai_calls: aiCalls,
  };
  if (!fitted) return calorieFail;

  // c. Work out the real nutrition, per serving, from the foods table
  const meals: PlannedMeal[] = ordered.map((d, i) => {
    const items = fitted[i].items;
    return {
      slot: d.target.slot,
      position: d.target.position,
      name: d.meal.name.trim(),
      cuisine: d.meal.cuisine.trim() || null,
      servings: d.meal.servings,
      ingredients: items.map(({ name, food_id, food_name, grams }) => ({ name, food_id, food_name, grams })),
      steps: d.meal.steps.map((s) => s.trim()).filter((s) => s !== ""),
      prep_minutes: Math.max(0, Math.round(d.meal.prep_minutes)),
      nutrition: roundMacros(divideMacros(totalOf(items), d.meal.servings)),
      origin_recipe_id: d.origin_recipe_id ?? null,
    };
  });

  const totals = roundMacros(meals.reduce((sum, m) => addMacros(sum, m.nutrition), ZERO));
  const dev = deviation(totals, req.target);
  // The ±5% calorie rule is hard (CLAUDE.md conventions): check the final numbers once more
  if (!kcalOnTarget(totals, req.target)) return calorieFail;

  // d. Protein, fat and carbs must each be within ±5% too (hard, since 11 Dec 2026)
  const macroMisses: string[] = [];
  const macroNames: [keyof Macros, string][] = [["protein_g", "protein"], ["fat_g", "fat"], ["carbs_g", "carbs"]];
  for (const [key, label] of macroNames) {
    if (Math.abs(dev[key]) > MACRO_TOLERANCE) {
      const pct = Math.round(Math.abs(dev[key]) * 100);
      macroMisses.push(`${label} ${pct}% ${dev[key] > 0 ? "over" : "under"}`);
    }
  }

  return { ok: true, meals, totals, deviation: dev, macroMisses, ai_calls: aiCalls };
}
