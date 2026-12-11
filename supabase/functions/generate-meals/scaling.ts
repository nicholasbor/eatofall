// Portion scaling (docs/recipe-generation.md, "Portion scaling"):
// scale each meal by target ÷ calculated calories, round to sensible amounts,
// and recalculate. A meal that would need more than 0.5×–1.5× is regenerated.

import { totalOf } from "./nutrition.ts";
import type { Food, Macros } from "./types.ts";

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 1.5;
/** The day's calories must land within ±5% of the target (hard rule). */
export const KCAL_TOLERANCE = 0.05;
/** Protein, fat and carbs must each land within ±5% (hard: Nick's decision, 11 Dec 2026). */
export const MACRO_TOLERANCE = 0.05;

export interface ScaledItem {
  food: Food;
  grams: number;
}

/**
 * Rounds grams to an amount you'd actually measure:
 * - whole items where weighing makes no sense (eggs): 1, 2, 3 eggs
 * - under 10 g (salt, spices, a splash of oil): whole grams, at least 1 g
 * - everything else: 5 g steps, at least 5 g
 */
export function roundGrams(food: Food, grams: number): number {
  if (food.each_g && food.food_groups.includes("egg")) {
    const count = Math.max(1, Math.round(grams / food.each_g));
    return count * food.each_g;
  }
  if (grams < 10) return Math.max(1, Math.round(grams));
  return Math.max(5, Math.round(grams / 5) * 5);
}

/** Multiplies every ingredient by `factor`, then rounds each one. */
export function scaleItems<T extends ScaledItem>(items: T[], factor: number): T[] {
  return items.map((i) => ({ ...i, grams: roundGrams(i.food, i.grams * factor) }));
}

export type ScaleResult<T> =
  | { ok: true; items: T[]; factor: number }
  | { ok: false; factor: number; reason: string };

/**
 * Scales one recipe so a serving lands on `targetKcal`.
 * `servings` is how many servings the recipe's grams make.
 * The "| { ok: false ... }" in the return type is a union: the caller must
 * check `ok` before it can read `items`, so a failed scale can't slip through.
 */
export function scaleMeal<T extends ScaledItem>(items: T[], servings: number, targetKcal: number): ScaleResult<T> {
  const perServing = totalOf(items).kcal / servings;
  if (perServing <= 0) return { ok: false, factor: 0, reason: "the recipe has no calories" };
  const factor = targetKcal / perServing;
  if (factor < MIN_SCALE || factor > MAX_SCALE) {
    return {
      ok: false,
      factor,
      reason: `it is ${Math.round(perServing)} kcal per serving but should be about ${Math.round(targetKcal)}`,
    };
  }
  return { ok: true, items: scaleItems(items, factor), factor };
}

/** True when the day's calories are within ±5% of the target. */
export function kcalOnTarget(actual: Macros, target: Macros): boolean {
  return Math.abs(actual.kcal - target.kcal) <= KCAL_TOLERANCE * target.kcal;
}

/**
 * Fine-tunes a whole day after rounding. Rounding every ingredient can push
 * the day slightly off; this rescales all meals together a few times until
 * the day is within ±5%. Returns null if it can't get there.
 */
export function fitDay<T extends ScaledItem>(
  meals: { items: T[]; servings: number }[],
  dayTarget: Macros,
  maxRounds = 3,
): { items: T[]; servings: number }[] | null {
  const dayTotal = (ms: { items: T[]; servings: number }[]) =>
    ms.reduce((sum, m) => sum + totalOf(m.items).kcal / m.servings, 0);

  let current = meals;
  for (let round = 0; round <= maxRounds; round++) {
    const total = dayTotal(current);
    if (Math.abs(total - dayTarget.kcal) <= KCAL_TOLERANCE * dayTarget.kcal) return current;
    if (total <= 0 || round === maxRounds) break;
    const factor = dayTarget.kcal / total;
    current = current.map((m) => ({ ...m, items: scaleItems(m.items, factor) }));
  }
  return null;
}
