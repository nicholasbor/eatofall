// The meal generation flow, without any web or database code
// (CLAUDE.md rule 6). The two things it needs from outside, the food lookup
// and the AI call, are passed in as `deps`. The real Edge Function passes the
// real ones; the tests pass fakes, so the whole flow can be tested offline.

import { assignMeals, checkMeal, slotKey } from "./checks.ts";
import { addMacros, deviation, divideMacros, roundMacros, totalOf, ZERO } from "./nutrition.ts";
import { BASICS, buildOffer } from "./pantry.ts";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt.ts";
import type { AiMeal, AiPlan } from "./recipeSchema.ts";
import type { GenerateMealsRequest } from "./request.ts";
import { fitDay, kcalOnTarget, MACRO_TOLERANCE, roundGrams, scaleMeal } from "./scaling.ts";
import { fitMacros } from "./macroFit.ts";
import { normaliseName } from "./names.ts";
import { slotTargets } from "./slots.ts";
import type { CheckedItem } from "./checks.ts";
import type { Flag, Food, Macros, PlannedMeal, Preferences, SlotTarget } from "./types.ts";

/** The first try, plus one retry for whatever failed (docs/recipe-generation.md step 4). */
export const MAX_AI_CALLS = 2;

/**
 * What generatePlan needs: a checked request. Omit<...> & {...} means "the
 * request type, but with preferences as plain strings", so tests can build one easily.
 */
export type PlanInput = Omit<GenerateMealsRequest, "preferences"> & { preferences: Preferences };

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
    warnings: string[];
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

interface DoneMeal {
  target: SlotTarget;
  meal: AiMeal;
  items: CheckedItem[];
}

export async function generatePlan(req: PlanInput, deps: PlanDeps): Promise<PlanResult> {
  const prefs = req.preferences;

  // 1. Match the pantry (and basics) to foods, and drop anything excluded
  const matches = await deps.matchFoods([...req.pantry, ...BASICS]);
  const offer = buildOffer(req.pantry, matches, prefs);
  const ingredients = [...offer.allowed.values()];

  if (!ingredients.some((i) => !i.basic)) {
    return {
      ok: false,
      error: "empty_pantry",
      message: "None of the pantry items can be used. Check the flagged items.",
      problems: [],
      flags: offer.flags,
      ai_calls: 0,
    };
  }

  // 2. Ask the AI, check every meal, scale it, and retry only the ones that failed
  const targets = slotTargets(req.target, req.meals_per_day, req.snacks_per_day);
  const done = new Map<string, DoneMeal>();
  let todo = targets;
  let feedback: string[] = [];
  let aiCalls = 0;

  while (todo.length > 0 && aiCalls < MAX_AI_CALLS) {
    aiCalls++;
    const result = await deps.writeMeals(SYSTEM_PROMPT, buildUserMessage(todo, ingredients, prefs, feedback));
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
      error: "generation_failed",
      message: "Couldn't write meals that fit your pantry and target. Try again, or add more pantry items.",
      problems: feedback,
      flags: offer.flags,
      ai_calls: aiCalls,
    };
  }

  const ordered = targets.map((t) => done.get(slotKey(t))!);

  // 3a. Nudge ingredient amounts so protein, fat and carbs get closer to target
  //     (macroFit.ts), then round them again to sensible amounts
  const isBasic = (item: CheckedItem) => offer.allowed.get(normaliseName(item.name))?.basic ?? false;
  const macroFitted = fitMacros(
    ordered.map((d) => ({ items: d.items, servings: d.meal.servings, kcal: d.target.kcal, fixed: isBasic })),
    req.target,
  ).map((items) => items.map((i) => ({ ...i, grams: roundGrams(i.food, i.grams) })));

  // 3b. Then make sure rounding hasn't pushed the day's calories outside ±5%
  const fitted = fitDay(ordered.map((d, i) => ({ items: macroFitted[i], servings: d.meal.servings })), req.target);
  if (!fitted) {
    return {
      ok: false,
      error: "generation_failed",
      message: "Couldn't get the day within 5% of your calorie target. Try again.",
      problems: [],
      flags: offer.flags,
      ai_calls: aiCalls,
    };
  }

  // 4. Work out the real nutrition, per serving, from the foods table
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
    };
  });

  const totals = roundMacros(meals.reduce((sum, m) => addMacros(sum, m.nutrition), ZERO));
  const dev = deviation(totals, req.target);
  // The ±5% calorie rule is hard (CLAUDE.md conventions): check the final numbers once more
  if (!kcalOnTarget(totals, req.target)) {
    return {
      ok: false,
      error: "generation_failed",
      message: "Couldn't get the day within 5% of your calorie target. Try again.",
      problems: [],
      flags: offer.flags,
      ai_calls: aiCalls,
    };
  }
  const warnings: string[] = [];
  const macroNames: [keyof Macros, string][] = [["protein_g", "Protein"], ["fat_g", "Fat"], ["carbs_g", "Carbs"]];
  for (const [key, label] of macroNames) {
    if (Math.abs(dev[key]) > MACRO_TOLERANCE) {
      const pct = Math.round(Math.abs(dev[key]) * 100);
      warnings.push(`${label} is ${pct}% ${dev[key] > 0 ? "over" : "under"} target`);
    }
  }

  return {
    ok: true,
    meals,
    target: req.target,
    totals,
    deviation: dev,
    warnings,
    flags: offer.flags,
    ai_calls: aiCalls,
  };
}
