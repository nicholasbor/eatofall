// Macro fitting: nudges each ingredient's amount so the day's protein, fat and
// carbs land closer to target, while every meal keeps its calorie share.
//
// Scaling a whole meal (scaling.ts) fixes calories but can't change the mix:
// a carb-heavy breakfast stays carb-heavy. Here every ingredient gets its own
// multiplier m (1 = unchanged), kept between MIN_FACTOR and MAX_FACTOR so a
// recipe still looks like itself. Salt, pepper and water are left alone.
//
// Which multipliers? The ones that make these numbers as close to 1 as possible:
//   day protein / target protein, day fat / target fat, day carbs / target carbs,
//   each meal's kcal / its slot's kcal (so meals keep roughly their size)
// plus a very small pull towards m = 1, so nothing changes without a reason.
// The aim is as close to 0% off as the limits and 5 g rounding allow; plan.ts
// then refuses any day still more than 5% off.
// That's a "least squares" problem (minimise the sum of squared misses). It is
// solved by coordinate descent: take one ingredient at a time, find its best
// multiplier with the others held still (a one-line formula, because the misses
// are straight-line functions of m), clamp it to the limits, and sweep again
// until nothing moves. Plain arithmetic, the same answer every time.

import { nutritionOf } from "./nutrition.ts";
import type { Food, Macros } from "./types.ts";

export const MIN_FACTOR = 0.5;
export const MAX_FACTOR = 1.5;
/** How much a meal's calories matter compared with one macro (fitDay fixes the day's calories after). */
const MEAL_KCAL_WEIGHT = 1;
/** The pull towards leaving an ingredient unchanged. */
const STAY_WEIGHT = 0.001;
const SWEEPS = 200;

export interface FitItem {
  food: Food;
  grams: number;
}

export interface FitMeal<T extends FitItem> {
  items: T[];
  servings: number;
  /** This meal's calorie target per serving. */
  kcal: number;
  /** Ingredients the fit must not change (basics like salt and water). */
  fixed: (item: T) => boolean;
}

/** One number we want to equal 1: a sum of (coefficient × multiplier) + a constant. */
interface Row {
  weight: number;
  /** coefficient for each free ingredient (by index), 0 when it doesn't count */
  coef: number[];
  /** the part that doesn't depend on any multiplier (fixed ingredients) */
  constant: number;
}

/**
 * Returns the meals with new gram amounts (not yet rounded).
 * Days with a macro target of 0 ignore that macro.
 */
export function fitMacros<T extends FitItem>(meals: FitMeal<T>[], day: Macros): T[][] {
  // Every free ingredient across the day gets an index
  const free: { meal: number; item: number }[] = [];
  meals.forEach((m, mi) => m.items.forEach((it, ii) => !m.fixed(it) && free.push({ meal: mi, item: ii })));
  if (free.length === 0) return meals.map((m) => m.items);

  // Nutrition per serving of each item at its current amount
  const per = meals.map((m) => m.items.map((it) => scaleBy(nutritionOf(it.food, it.grams), 1 / m.servings)));

  const rows: Row[] = [];
  const macroKeys: (keyof Macros)[] = ["protein_g", "fat_g", "carbs_g"];
  for (const key of macroKeys) {
    if (day[key] <= 0) continue;
    rows.push(buildRow(1, (mi, ii) => per[mi][ii][key] / day[key], meals, free));
  }
  meals.forEach((m, target) => {
    if (m.kcal <= 0) return;
    rows.push(buildRow(MEAL_KCAL_WEIGHT, (mi, ii) => (mi === target ? per[mi][ii].kcal / m.kcal : 0), meals, free));
  });

  // Coordinate descent on the weighted squared misses
  const m = free.map(() => 1);
  // Each row's current value, kept up to date as multipliers change
  const value = rows.map((r) => r.constant + r.coef.reduce((s, c, j) => s + c * m[j], 0));
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    let moved = 0;
    for (let j = 0; j < free.length; j++) {
      let num = STAY_WEIGHT; // pull towards 1
      let den = STAY_WEIGHT;
      rows.forEach((r, k) => {
        const c = r.coef[j];
        if (c === 0) return;
        const others = value[k] - c * m[j]; // this row without ingredient j
        num += r.weight * c * (1 - others);
        den += r.weight * c * c;
      });
      const best = Math.min(MAX_FACTOR, Math.max(MIN_FACTOR, num / den));
      const delta = best - m[j];
      if (delta !== 0) {
        rows.forEach((r, k) => (value[k] += r.coef[j] * delta));
        m[j] = best;
        moved = Math.max(moved, Math.abs(delta));
      }
    }
    if (moved < 1e-6) break;
  }

  // Apply the multipliers
  const result = meals.map((meal) => meal.items.map((it) => ({ ...it })));
  free.forEach((f, j) => (result[f.meal][f.item].grams = meals[f.meal].items[f.item].grams * m[j]));
  return result;
}

function scaleBy(n: Macros, f: number): Macros {
  return { kcal: n.kcal * f, protein_g: n.protein_g * f, fat_g: n.fat_g * f, carbs_g: n.carbs_g * f };
}

/** Builds one row: free ingredients get coefficients, fixed ones go into the constant. */
function buildRow<T extends FitItem>(
  weight: number,
  share: (meal: number, item: number) => number,
  meals: FitMeal<T>[],
  free: { meal: number; item: number }[],
): Row {
  const coef = free.map((f) => share(f.meal, f.item));
  let constant = 0;
  meals.forEach((m, mi) =>
    m.items.forEach((it, ii) => {
      if (m.fixed(it)) constant += share(mi, ii);
    })
  );
  return { weight, coef, constant };
}
