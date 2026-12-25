// The meal generation flow, without any web or database code
// (CLAUDE.md rule 6). The two things it needs from outside, the food lookup
// and the AI call, are passed in as `deps`. The real Edge Function passes the
// real ones; the tests pass fakes, so the whole flow can be tested offline.

import { assignMeals, checkMeal, slotKey } from "./checks.ts";
import { checkFeasible, listWith } from "./feasibility.ts";
import { fitMacros, type FitMeal, roundDay } from "./macroFit.ts";
import { addMacros, deviation, divideMacros, roundMacros, totalOf } from "./nutrition.ts";
import { BASICS, buildOffer } from "./pantry.ts";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt.ts";
import type { AiMeal, AiPlan } from "./recipeSchema.ts";
import type { GenerateMealsRequest, Source } from "./request.ts";
import { KCAL_TOLERANCE, MACRO_TOLERANCE, scaleMeal } from "./scaling.ts";
import { pickReused } from "./reuse.ts";
import { chooseRewrites, guideFor } from "./rewrite.ts";
import { normaliseName } from "../_shared/names.ts";
import { withoutAmounts } from "./steps.ts";
import { keptAsFood, type KeptMeal, keptTotal, leftOver, openSlots } from "./kept.ts";
import type { CheckedItem } from "./checks.ts";
import type {
  Flag,
  Food,
  Ingredient,
  Macros,
  PlannedMeal,
  Preferences,
  SavedRecipe,
  Slot,
  SlotTarget,
} from "./types.ts";

/** AI calls for one day, counting every retry. */
export const MAX_AI_CALLS = 3;

/**
 * What generatePlan needs: a checked request. Omit<...> & {...} means "the
 * request type, but with preferences as plain strings, and source, ideas and
 * min_kcal optional", so tests can build one easily. `recent_meals` are the
 * names of meals planned lately, for the AI to avoid. `kept` meals stay as
 * they are, and `only` is the one slot to fill when a meal is swapped.
 * `batch_friendly` asks for meals that store and reheat well.
 */
export type PlanInput =
  & Omit<GenerateMealsRequest, "preferences" | "source" | "ideas" | "min_kcal">
  & { preferences: Preferences; source?: Source; ideas?: string; min_kcal?: number; recent_meals?: string[] }
  & { kept?: KeptMeal[]; only?: { slot: Slot; position: number }; batch_friendly?: boolean };

/** A meal smaller than this isn't worth cooking. */
const MIN_SLOT_KCAL = 50;

/** The slots to fill, and the size of each. */
const targetsFor = (req: PlanInput): SlotTarget[] =>
  openSlots(req.target, req.meals_per_day, req.snacks_per_day, req.kept ?? [], req.only);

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
    error: "empty_pantry" | "pantry_short" | "no_room" | "generation_failed";
    /** For the user, in plain words. */
    message: string;
    /** The details, for the log. */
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

/** A checked request, ready to plan: the ingredients on offer and whether they can work. */
export interface DayContext {
  req: PlanInput;
  offer: ReturnType<typeof buildOffer>;
  ingredients: Ingredient[];
  flags: Flag[];
}

export type Prepared = { ok: true; ctx: DayContext } | Extract<PlanResult, { ok: false }>;

/**
 * Everything that can be checked without the AI: matches the ingredients to
 * foods, drops excluded ones, and stops if what's left can't reach the target.
 */
export async function prepareDay(req: PlanInput, matchFoods: PlanDeps["matchFoods"]): Promise<Prepared> {
  const prefs = req.preferences;
  const matches = await matchFoods([...req.pantry, ...BASICS]);
  const offer = buildOffer(req.pantry, matches, prefs);
  // Flags tell the user about their own pantry items. The common ingredients
  // aren't theirs, so there is nothing to tell.
  const flags = req.source === "any" ? [] : offer.flags;
  const ingredients = [...offer.allowed.values()];
  const stop = (error: "empty_pantry" | "pantry_short" | "no_room", message: string) => ({
    ok: false as const,
    error,
    message,
    problems: [],
    flags,
    ai_calls: 0,
  });

  if (!ingredients.some((i) => !i.basic)) {
    return stop(
      "empty_pantry",
      req.source === "any"
        ? "Your food preferences leave nothing to cook with."
        : "None of the pantry items can be used. Check the flagged items.",
    );
  }

  const kept = req.kept ?? [];
  const slots = targetsFor(req);
  const ctx = { req, offer, ingredients, flags };
  if (slots.length === 0) {
    // Batch portions fill the whole day, so there is nothing left to adjust
    return accepted(fitDay([], ctx)) ? { ok: true, ctx } : stop(
      "no_room",
      "Batch portions fill every meal today, but together they miss your targets. " +
        "Remove a batch in Settings, or add a meal or snack to your day.",
    );
  }
  const noRoom = slots.some((t) => t.kcal < MIN_SLOT_KCAL);
  const feasible = checkFeasible(ingredients, req.target, slots.length, prefs, keptTotal(kept));
  if (kept.length > 0 && (noRoom || (!feasible.ok && feasible.add === null))) {
    return stop(
      "no_room",
      req.only
        ? `Today’s other meals leave no room for a different ${req.only.slot} within your targets. Plan different meals instead.`
        : "Today’s batch portions leave no room for your other meals within your targets. Remove a batch in Settings.",
    );
  }
  if (!feasible.ok) {
    return stop(
      "pantry_short",
      req.source === "any"
        ? "The foods your preferences allow can’t reach your targets. Allow a few more foods, or change your macros."
        : `Your pantry can’t reach today’s targets, however the meals are put together. Add ${feasible.add}.`,
    );
  }
  return { ok: true, ctx };
}

/** `saved` holds the user's liked and saved recipes that may be used today. */
export async function generatePlan(req: PlanInput, deps: PlanDeps, saved: SavedRecipe[] = []): Promise<PlanResult> {
  const prepared = await prepareDay(req, deps.matchFoods);
  return prepared.ok ? planDay(prepared.ctx, deps.writeMeals, saved) : prepared;
}

/**
 * Plans the day, asking the AI as few times as possible.
 *
 * Every meal that passes its checks goes into a pool for its slot and stays
 * there. After each answer we look for the combination that hits the target.
 * If there isn't one, only the meals doing the most harm are written again,
 * and the old versions stay in the pool in case they fit better after all.
 */
export async function planDay(
  ctx: DayContext,
  writeMeals: PlanDeps["writeMeals"],
  saved: SavedRecipe[] = [],
): Promise<PlanResult> {
  const { req, offer, ingredients, flags } = ctx;
  const prefs = req.preferences;
  const targets = targetsFor(req);
  const left = leftOver(req.target, req.kept ?? []); // what these slots have to add up to
  const pool = new Map<string, DoneMeal[]>(targets.map((t) => [slotKey(t), []]));
  const mealsFor = (t: SlotTarget) => pool.get(slotKey(t))!;

  // Fill what we can from saved recipes; the AI writes only the rest. When the
  // user says what they feel like eating, or wants meals to batch cook, saved
  // recipes would ignore that.
  const reused = req.ideas || req.batch_friendly ? [] : pickReused(targets, saved, offer, prefs);
  for (const meal of reused) mealsFor(meal.target).push(meal);

  // What to ask for next, with the guide for each slot and what went wrong last time
  let ask = targets.filter((t) => mealsFor(t).length === 0);
  let feedback: string[] = [];
  let day: Day | null = null;
  let aiFailed = false;
  let aiCalls = 0;

  while (true) {
    if (ask.length > 0) {
      if (aiCalls >= MAX_AI_CALLS) break;
      aiCalls++;
      const result = await writeMeals(SYSTEM_PROMPT, buildUserMessage(ask, ingredients, prefs, feedback, req));
      aiFailed = !result.ok;
      if (!result.ok) {
        feedback = [result.error];
        continue;
      }
      feedback = addToPool(result.plan.meals, ask, targets, pool, ctx);
    }

    const open = targets.filter((t) => mealsFor(t).length === 0);
    if (open.length > 0) {
      // Aim the missing meals at what the rest of the day still needs
      const kept = targets.filter((t) => !open.includes(t)).map((t) => mealsFor(t)[0]);
      ask = guideFor(open, left, kept.map(perServing));
      continue;
    }

    day = bestDay(targets, pool, ctx);
    if (accepted(day)) return success(day, ctx, aiCalls);
    if (aiCalls >= MAX_AI_CALLS) break;

    // A day that saved recipes spoil starts again without them
    const spoiled = targets.filter((t) => mealsFor(t).some((m) => m.origin_recipe_id !== undefined));
    if (spoiled.length > 0) {
      for (const t of spoiled) pool.set(slotKey(t), mealsFor(t).filter((m) => m.origin_recipe_id === undefined));
      ask = targets.filter((t) => mealsFor(t).length === 0);
      feedback = [];
      continue;
    }

    const inDay = day.meals.map((m) => ({ target: m.target, nutrition: perServing(m) }));
    ask = chooseRewrites(inDay, left);
    feedback = [
      `The whole day came out ${
        day.misses.map((m) => m.text).join(", ")
      }. The other meals are staying, so match each ` +
      "guide above closely, with different main ingredients or amounts from these:",
      ...day.meals.filter((m) => ask.some((t) => slotKey(t) === slotKey(m.target))).map(describeMeal),
      ...feedback,
    ];
  }

  return failure(ctx, day, targets.filter((t) => mealsFor(t).length === 0), aiFailed, feedback, aiCalls);
}

/** A meal's calories and macros for one person. */
const perServing = (m: DoneMeal): Macros => divideMacros(totalOf(m.items), m.meal.servings);

/** `dinner "Chicken rice": 150 g chicken breast, 80 g white rice` */
function describeMeal(m: DoneMeal): string {
  const items = m.items.map((i) => `${i.grams} g ${i.name}`).join(", ");
  return `${slotKey(m.target)} "${m.meal.name}": ${items}`;
}

/**
 * Checks the AI's meals, scales each to its slot and adds the good ones to the
 * pool, newest first. Returns what was wrong with the others.
 */
function addToPool(
  meals: AiMeal[],
  asked: SlotTarget[],
  targets: SlotTarget[],
  pool: Map<string, DoneMeal[]>,
  { offer, req }: DayContext,
): string[] {
  const { assigned, missing } = assignMeals(meals, asked);
  const problems = missing.map((t) => `${slotKey(t)}: no meal was written for this slot`);
  for (const { target: guide, meal } of assigned) {
    const key = slotKey(guide);
    // The guide may have been moved to balance the day; the meal's size hasn't
    const target = targets.find((t) => slotKey(t) === key)!;
    const check = checkMeal(meal, offer, req.preferences);
    if (!check.ok) {
      problems.push(`${key} "${meal.name}": ${check.problems.join("; ")}`);
      continue;
    }
    const scaled = scaleMeal(check.items, meal.servings, target.kcal);
    if (!scaled.ok) {
      problems.push(`${key} "${meal.name}": ${scaled.reason}. Change the amounts or the recipe.`);
      continue;
    }
    pool.get(key)!.unshift({ target, meal, items: scaled.items });
  }
  return problems;
}

/** One of the day's numbers that is more than 5% off. */
interface Miss {
  key: keyof Macros;
  over: boolean;
  percent: number;
  /** "protein 28% over" */
  text: string;
}

interface Day {
  meals: DoneMeal[];
  totals: Macros;
  deviation: Macros;
  misses: Miss[];
  /** Under the user's safe minimum calories: never accepted, however close to the target. */
  belowMinimum: boolean;
}

const accepted = (day: Day) => day.misses.length === 0 && !day.belowMinimum;

const LABELS: [keyof Macros, string][] = [
  ["kcal", "calories"],
  ["protein_g", "protein"],
  ["fat_g", "fat"],
  ["carbs_g", "carbs"],
];

/** "protein 28% over, fat 54% under" */
const describeMisses = (day: Day): string =>
  [...day.misses.map((m) => m.text), ...(day.belowMinimum ? ["too low in calories"] : [])].join(", ");

/** Fits one combination of meals to the target and works out where it lands. */
function fitDay(meals: DoneMeal[], { offer, req }: DayContext): Day {
  const isBasic = (item: CheckedItem) => offer.allowed.get(normaliseName(item.name))?.basic ?? false;
  const input: FitMeal<CheckedItem>[] = meals.map((d) => ({
    items: d.items,
    servings: d.meal.servings,
    kcal: d.target.kcal,
    fixed: isBasic,
  }));
  const kept = req.kept ?? [];
  if (kept.length > 0) {
    const food = keptAsFood(kept);
    const item = { name: food.food_name, food_id: 0, food_name: food.food_name, food, grams: 100 };
    input.push({ items: [item], servings: 1, kcal: food.kcal_per_100g, fixed: () => true });
  }
  const minKcal = req.min_kcal ?? 0;
  const items = roundDay(fitMacros(input, req.target, minKcal), input, req.target, minKcal);
  const fitted = meals.map((d, i) => ({ ...d, items: items[i] }));

  // Added up from the rounded numbers, so the total always matches the meals shown
  const totals = roundMacros(fitted.reduce((sum, m) => addMacros(sum, roundMacros(perServing(m))), keptTotal(kept)));
  const dev = deviation(totals, req.target);
  // Calories and each macro must be within ±5% (hard: docs/calorie-logic.md, section 7)
  const misses = LABELS.flatMap(([key, label]) => {
    if (Math.abs(dev[key]) <= (key === "kcal" ? KCAL_TOLERANCE : MACRO_TOLERANCE)) return [];
    const over = dev[key] > 0;
    const percent = Math.round(Math.abs(dev[key]) * 100);
    return [{ key, over, percent, text: `${label} ${percent}% ${over ? "over" : "under"}` }];
  });
  // Within 5% isn't enough when that is below what the user can safely eat (docs/calorie-logic.md, section 5)
  const belowMinimum = totals.kcal < minKcal;
  return { meals: fitted, totals, deviation: dev, misses, belowMinimum };
}

/** Tries every combination of the meals in the pool and returns the closest day. */
function bestDay(targets: SlotTarget[], pool: Map<string, DoneMeal[]>, ctx: DayContext): Day {
  // [[a, b], [c]] -> [[a, c], [b, c]]; at most 3 versions of up to 6 meals
  const combinations = targets.reduce<DoneMeal[][]>(
    (days, t) => days.flatMap((day) => pool.get(slotKey(t))!.map((meal) => [...day, meal])),
    [[]],
  );
  const worst = (d: Day) => Math.max(...Object.values(d.deviation).map(Math.abs));
  let best: Day | null = null;
  for (const meals of combinations) {
    const day = fitDay(meals, ctx);
    // An accepted day always beats one that isn't; after that, the closest wins
    const better = !best || (accepted(day) === accepted(best) ? worst(day) < worst(best) : accepted(day));
    if (better) best = day;
  }
  return best!;
}

function success(day: Day, { req, flags }: DayContext, aiCalls: number): PlanResult {
  return {
    ok: true,
    meals: day.meals.map((d) => ({
      slot: d.target.slot,
      position: d.target.position,
      name: d.meal.name.trim(),
      cuisine: d.meal.cuisine.trim() || null,
      servings: d.meal.servings,
      ingredients: d.items.map(({ name, food_id, food_name, grams }) => ({ name, food_id, food_name, grams })),
      steps: d.meal.steps.map(withoutAmounts).filter((s) => s !== ""),
      prep_minutes: Math.max(0, Math.round(d.meal.prep_minutes)),
      nutrition: roundMacros(perServing(d)),
      origin_recipe_id: d.origin_recipe_id ?? null,
    })),
    target: req.target,
    totals: day.totals,
    deviation: day.deviation,
    flags,
    ai_calls: aiCalls,
  };
}

/** What the user can do when no day works out. */
function tryNext(req: PlanInput): string {
  const options = [
    ...(req.ideas ? ["change what you feel like eating"] : []),
    ...(req.source === "any" ? [] : ["add more pantry items"]),
  ];
  return options.length > 0 ? `Try again, or ${options.join(" or ")}.` : "Try again.";
}

/** Says what went wrong in plain words, with the details in `problems` for the log. */
function failure(
  { req, flags }: DayContext,
  day: Day | null,
  open: SlotTarget[],
  aiFailed: boolean,
  feedback: string[],
  aiCalls: number,
): PlanResult {
  let reason: string;
  let problems = feedback;
  if (open.length === 0 && day) {
    // "28% too much protein and 54% too little fat"
    const words = day.misses.map((m) => {
      const label = LABELS.find(([key]) => key === m.key)![1];
      const plural = label === "calories" || label === "carbs";
      return `${m.percent}% ${
        plural ? (m.over ? "too many" : "too few") : m.over ? "too much" : "too little"
      } ${label}`;
    });
    reason = `The closest day had ${listWith("and", words)}. It has to be within 5% of your targets.`;
    if (day.misses.length === 0) {
      const min = String(Math.ceil(req.min_kcal ?? 0)).replace(/\B(?=(\d{3})+$)/g, ",");
      reason = `The closest day was below your safe minimum of ${min} kcal.`;
    }
    problems = [`The day came out ${describeMisses(day)}`];
  } else if (aiFailed) {
    reason = "The recipe writer isn’t answering properly right now.";
  } else {
    const slots = listWith("and", [...new Set(open.map((t) => t.slot))]);
    reason = `Couldn’t write a ${slots} that fits your ${req.source === "any" ? "" : "pantry and "}target.`;
  }
  return {
    ok: false,
    error: "generation_failed",
    message: `${reason} ${tryNext(req)}`,
    problems,
    flags,
    ai_calls: aiCalls,
  };
}
