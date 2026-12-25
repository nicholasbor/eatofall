// Meals that are already decided when a day is planned, so the new meals have to
// make up what's left. There are two kinds:
// - when the user swaps one meal, all the others stay exactly as they are,
//   amounts included: they may already have been eaten;
// - portions from batch cooking, which are locked to their day and slot.

import { addMacros, ZERO } from "./nutrition.ts";
import { exclusionReason } from "../_shared/exclusion.ts";
import { guideFor } from "./rewrite.ts";
import { SLOT_WEIGHTS, slotTargets } from "./slots.ts";
import type { Food, Macros, Preferences, RecipeIngredient, Slot, SlotTarget } from "./types.ts";

export interface KeptMeal {
  slot: Slot;
  position: number;
  recipe_id: number;
  name: string;
  ingredients: RecipeIngredient[];
  /** Per serving, as saved with the recipe. */
  nutrition: Macros;
  /** Set when it is a portion of a batch, which locks it. */
  batch_id?: number;
}

type KeptRecipe = Omit<KeptMeal, "slot" | "position" | "batch_id">;

/** A day's plan as get_meal_plan() returns it; only what a swap needs. */
export interface SavedPlan {
  plan_id: number;
  meals: { slot: Slot; position: number; recipe: KeptRecipe; batch?: { batch_id: number } | null }[];
}

/** A portion set aside for the day, as batch_portions_on() returns it. */
export interface BatchPortion {
  slot: Slot;
  position: number;
  batch_id: number;
  recipe: KeptRecipe;
}

/** Which meal to swap, from the request body. */
export interface Swap {
  /** The plan the user was looking at. */
  plan_id: number;
  slot: Slot;
  position: number;
}

export type SwapResult =
  | { ok: true; kept: KeptMeal[]; only: { slot: Slot; position: number } }
  | { ok: false; error: "plan_changed" | "locked"; message: string };

/** Splits the day's plan into the meal to replace and the ones that stay. */
export function splitForSwap(plan: SavedPlan | null, swap: Swap): SwapResult {
  const isSwapped = (m: { slot: Slot; position: number }) => m.slot === swap.slot && m.position === swap.position;
  // A different plan (made on another phone, say) may have other meals in it
  if (!plan || plan.plan_id !== swap.plan_id || !plan.meals.some(isSwapped)) {
    return {
      ok: false,
      error: "plan_changed",
      message: "Today’s meals have changed. Pull down to refresh, then swap the meal again.",
    };
  }
  if (plan.meals.find(isSwapped)?.batch) {
    return {
      ok: false,
      error: "locked",
      message: "This meal is a batch portion. Remove the batch in Settings, then swap the meal.",
    };
  }
  const kept = plan.meals.filter((m) => !isSwapped(m)).map((m) => keptMeal(m, m.recipe, m.batch?.batch_id));
  return { ok: true, kept, only: { slot: swap.slot, position: swap.position } };
}

function keptMeal({ slot, position }: { slot: Slot; position: number }, r: KeptRecipe, batch_id?: number): KeptMeal {
  const { recipe_id, name, ingredients, nutrition } = r;
  return { slot, position, recipe_id, name, ingredients, nutrition, batch_id };
}

/** The day's batch portions as meals to plan around. */
export const fromBatches = (portions: BatchPortion[]): KeptMeal[] =>
  portions.map((p) => keptMeal(p, p.recipe, p.batch_id));

/** What the kept meals come to. */
export const keptTotal = (kept: KeptMeal[]): Macros => kept.map((m) => m.nutrition).reduce(addMacros, ZERO);

/** What is left of the day's target after the kept meals; never below zero. */
export function leftOver(day: Macros, kept: KeptMeal[]): Macros {
  const used = keptTotal(kept);
  const left = (key: keyof Macros) => Math.max(0, day[key] - used[key]);
  return { kcal: left("kcal"), protein_g: left("protein_g"), fat_g: left("fat_g"), carbs_g: left("carbs_g") };
}

/**
 * The slots still to fill, with their share of what's left. Without kept
 * meals that's every slot of the day; `only` limits it to the swapped one.
 */
export function openSlots(
  day: Macros,
  meals_per_day: number,
  snacks_per_day: number,
  kept: KeptMeal[],
  only?: { slot: Slot; position: number },
): SlotTarget[] {
  const all = slotTargets(day, meals_per_day, snacks_per_day);
  if (kept.length === 0 && !only) return all;
  const isKept = (t: { slot: Slot; position: number }) =>
    kept.some((m) => m.slot === t.slot && m.position === t.position);
  const open = only ? [only] : all.filter((t) => !isKept(t));
  const left = leftOver(day, kept);
  const weight = open.reduce((sum, t) => sum + SLOT_WEIGHTS[t.slot], 0);
  const sized = open.map(({ slot, position }) => ({
    slot,
    position,
    ...left,
    kcal: left.kcal * SLOT_WEIGHTS[slot] / weight,
  }));
  return guideFor(sized, left, []);
}

/**
 * The kept meals as one "food" that can't be changed, so the macro fit counts
 * them without being able to touch them.
 */
export function keptAsFood(kept: KeptMeal[]): Food {
  const t = keptTotal(kept);
  return {
    food_id: 0,
    food_name: "Meals already planned",
    kcal_per_100g: t.kcal,
    protein_g_per_100g: t.protein_g,
    fat_g_per_100g: t.fat_g,
    carbs_g_per_100g: t.carbs_g,
    food_groups: [],
    each_g: null,
    packaged: false,
    ingredients_text: null,
  };
}

/**
 * The first kept meal that has something the user now leaves out, with the
 * reason, or null. A meal planned before an exclusion was added must not be
 * saved into a new plan (CLAUDE.md rule 8).
 */
export function keptExclusion(
  kept: KeptMeal[],
  foods: Map<number, Food>,
  prefs: Preferences,
): { meal: KeptMeal; reason: string } | null {
  for (const meal of kept) {
    for (const i of meal.ingredients) {
      const reason = exclusionReason(i.name, foods.get(i.food_id) ?? null, prefs);
      if (reason) return { meal, reason };
    }
  }
  return null;
}
