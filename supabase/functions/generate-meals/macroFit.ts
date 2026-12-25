// Macro fitting: nudges each ingredient's amount so the day's calories,
// protein, fat and carbs land close to target.
//
// Scaling a whole meal (scaling.ts) fixes calories but can't change the mix:
// a carb-heavy breakfast stays carb-heavy. Here every ingredient gets its own
// amount, kept inside the limits in portions.ts so a recipe still looks like
// itself. Salt, pepper and water are left alone.
//
// Two steps:
// 1. fitMacros finds the best exact amounts. It wants these numbers as close
//    to 1 as possible: the day's kcal, protein, fat and carbs ÷ their targets,
//    and (counting much less) each meal's kcal ÷ its slot's kcal. That's a
//    "least squares" problem (minimise the sum of squared misses), solved by
//    coordinate descent: take one ingredient at a time, find its best amount
//    with the others held still (a one-line formula, because the misses are
//    straight-line functions of it), clamp it to its limits, and sweep again
//    until nothing moves.
// 2. roundDay rounds to amounts you'd measure (5 g steps, whole eggs), then
//    moves one or two ingredients at a time by one step while that brings the
//    day closer. Rounding alone could push a good day outside ±5%.
//
// Plain arithmetic: the same input always gives the same answer.

import { addMacros, nutritionOf, ZERO } from "./nutrition.ts";
import { foodKind, portionLimits } from "./portions.ts";
import { KCAL_TOLERANCE, roundGrams } from "./scaling.ts";
import type { Food, Macros } from "./types.ts";

/** How much each meal's size matters compared with one of the day's numbers. */
const MEAL_KCAL_WEIGHT = 0.1;
/** The pull towards leaving an ingredient unchanged. */
const STAY_WEIGHT = 0.001;
const SWEEPS = 200;
/** The most one-step moves roundDay makes; days settle after a handful. */
const MAX_MOVES = 60;

const DAY_KEYS: (keyof Macros)[] = ["kcal", "protein_g", "fat_g", "carbs_g"];

/**
 * The calories to aim for. Usually the target itself; when the user's safe
 * minimum is close to it, the middle of what's left between that and +5%, so
 * the day doesn't end up just under the minimum.
 */
function kcalAim(day: Macros, min_kcal: number): number {
  return Math.max(day.kcal, (min_kcal + day.kcal * (1 + KCAL_TOLERANCE)) / 2);
}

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

/** One ingredient the fit may change, with the limits on its amount. */
interface Free {
  meal: number;
  item: number;
  food: Food;
  servings: number;
  start_g: number;
  min_g: number;
  max_g: number;
}

/** Every ingredient the fit may change, across the whole day. */
function freeItems<T extends FitItem>(meals: FitMeal<T>[]): Free[] {
  return meals.flatMap((m, meal) =>
    m.items.flatMap((it, item) => {
      if (m.fixed(it)) return [];
      const limits = portionLimits(it.food, m.kcal);
      const cap = limits.max_g * m.servings;
      const max_g = Math.min(it.grams * limits.max_factor, cap);
      const min_g = Math.min(it.grams * limits.min_factor, cap);
      return [{ meal, item, food: it.food, servings: m.servings, start_g: it.grams, min_g, max_g }];
    })
  );
}

/** The day's nutrition per person, and each meal's calories. */
function dayOf<T extends FitItem>(meals: FitMeal<T>[]): { total: Macros; mealKcal: number[] } {
  let total = ZERO;
  const mealKcal = meals.map((m) => {
    const sum = m.items.reduce((s, i) => addMacros(s, nutritionOf(i.food, i.grams / m.servings)), ZERO);
    total = addMacros(total, sum);
    return sum.kcal;
  });
  return { total, mealKcal };
}

/** Too much salt or pepper is the one thing changed about a fixed ingredient. */
function capSeasoning<T extends FitItem>(m: FitMeal<T>, item: T): T {
  if (!m.fixed(item) || foodKind(item.food) !== "seasoning") return { ...item };
  return { ...item, grams: Math.min(item.grams, portionLimits(item.food, m.kcal).max_g * m.servings) };
}

/**
 * Returns the meals with new gram amounts (not yet rounded).
 * Days with a macro target of 0 ignore that macro. `min_kcal` is the least
 * the user can safely eat in a day.
 */
export function fitMacros<T extends FitItem>(input: FitMeal<T>[], target: Macros, min_kcal = 0): T[][] {
  const day = { ...target, kcal: kcalAim(target, min_kcal) };
  const meals = input.map((m) => ({ ...m, items: m.items.map((i) => capSeasoning(m, i)) }));
  const free = freeItems(meals);
  if (free.length === 0) return meals.map((m) => m.items);

  // Each row is one number we want to equal 1. `coef[j]` is what 1 g of
  // ingredient j adds to it, and `value` is where the row stands now.
  const now = dayOf(meals);
  const perGram = free.map((f) => nutritionOf(f.food, 1 / f.servings));
  const rows = [
    ...DAY_KEYS.filter((key) => day[key] > 0).map((key) => ({
      weight: 1,
      coef: perGram.map((n) => n[key] / day[key]),
      value: now.total[key] / day[key],
    })),
    ...meals.flatMap((m, mi) =>
      m.kcal <= 0 ? [] : [{
        weight: MEAL_KCAL_WEIGHT,
        coef: perGram.map((n, j) => (free[j].meal === mi ? n.kcal / m.kcal : 0)),
        value: now.mealKcal[mi] / m.kcal,
      }]
    ),
  ];

  const grams = free.map((f) => f.start_g);
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    let moved = 0;
    free.forEach((f, j) => {
      const stay = STAY_WEIGHT / (f.start_g * f.start_g);
      let num = stay * f.start_g; // the pull towards the recipe's own amount
      let den = stay;
      for (const r of rows) {
        const c = r.coef[j];
        if (c === 0) continue;
        const others = r.value - c * grams[j]; // this row without ingredient j
        num += r.weight * c * (1 - others);
        den += r.weight * c * c;
      }
      const best = Math.min(f.max_g, Math.max(f.min_g, num / den));
      const delta = best - grams[j];
      if (delta === 0) return;
      for (const r of rows) r.value += r.coef[j] * delta;
      grams[j] = best;
      moved = Math.max(moved, Math.abs(delta) / f.start_g);
    });
    if (moved < 1e-6) break;
  }

  const result = meals.map((m) => m.items.map((i) => ({ ...i })));
  free.forEach((f, j) => (result[f.meal][f.item].grams = grams[j]));
  return result;
}

/** The next measurable amount up or down: 5 g, 1 g under 10 g, or one egg. */
function step(food: Food, grams: number, up: boolean): number {
  if (food.each_g && food.food_groups.includes("egg")) return grams + (up ? food.each_g : -food.each_g);
  if (up) return grams < 10 ? grams + 1 : grams + 5;
  return grams <= 10 ? grams - 1 : grams - 5;
}

/**
 * Rounds a fitted day, then improves it one step at a time. `original` holds
 * the meals before the fit: the limits are measured from the recipe's amounts.
 */
export function roundDay<T extends FitItem>(
  fitted: T[][],
  original: FitMeal<T>[],
  day: Macros,
  min_kcal = 0,
): T[][] {
  const items = fitted.map((meal) => meal.map((i) => ({ ...i, grams: roundGrams(i.food, i.grams) })));
  const free = freeItems(original);
  const { total, mealKcal } = dayOf(original.map((m, mi) => ({ ...m, items: items[mi] })));

  const aim = { ...day, kcal: kcalAim(day, min_kcal) };
  /** Lower is better: squared misses, with anything near the 5% limit or under the minimum counting far more. */
  const badness = (t: Macros, kcals: number[]) => {
    let sum = t.kcal < min_kcal + 1 ? 10 * (min_kcal + 1 - t.kcal) / day.kcal : 0;
    for (const key of DAY_KEYS) {
      if (day[key] <= 0) continue;
      const toAim = t[key] / aim[key] - 1;
      const miss = Math.abs(t[key] / day[key] - 1);
      sum += toAim * toAim + (miss > 0.045 ? 10 * (miss - 0.045) : 0);
    }
    original.forEach((m, i) => (sum += m.kcal > 0 ? 0.01 * (kcals[i] / m.kcal - 1) ** 2 : 0));
    return sum;
  };

  // Every single step that stays inside the limits
  const moves = () =>
    free.flatMap((f) =>
      [true, false].flatMap((up) => {
        const from = items[f.meal][f.item].grams;
        const to = step(f.food, from, up);
        // Rounding may sit half a step outside the limits, as it does everywhere else
        const slack = Math.abs(to - from) / 2;
        if (to <= 0 || (up ? to > f.max_g + slack : to < f.min_g - slack)) return [];
        return [{ f, to, change: nutritionOf(f.food, (to - from) / f.servings) }];
      })
    );

  let current = badness(total, mealKcal);
  for (let n = 0; n < MAX_MOVES; n++) {
    const options = moves();
    let best = { score: current - 1e-9, picks: [] as typeof options };
    const consider = (picks: typeof options) => {
      const t = picks.reduce((sum, p) => addMacros(sum, p.change), total);
      const kcals = [...mealKcal];
      for (const p of picks) kcals[p.f.meal] += p.change.kcal;
      const score = badness(t, kcals);
      if (score < best.score) best = { score, picks };
    };
    options.forEach((a) => consider([a]));
    // A swap (one up, one down) only when no single step helps
    if (best.picks.length === 0) {
      options.forEach((a, i) => options.slice(i + 1).forEach((b) => a.f !== b.f && consider([a, b])));
    }
    if (best.picks.length === 0) break;
    for (const p of best.picks) {
      items[p.f.meal][p.f.item].grams = p.to;
      Object.assign(total, addMacros(total, p.change));
      mealKcal[p.f.meal] += p.change.kcal;
    }
    current = best.score;
  }
  return items;
}
