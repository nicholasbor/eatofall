// Can these ingredients reach the target at all? Checked before any AI call:
// no recipe can get enough protein out of rice and honey, so asking the AI
// would only waste a minute and one of the day's tries.
//
// It ignores recipes and asks a simpler question: is there ANY amount of each
// food, up to a big portion of it in every meal, that puts calories, protein,
// fat and carbs all within 5%? If even that fails, the pantry is short of
// something, and the check says which kind of food would fix it. It is meant
// to be generous: a day it refuses is truly impossible.

import { ZERO } from "./nutrition.ts";
import { exclusionReason } from "../_shared/exclusion.ts";
import { foodKind, portionLimits } from "./portions.ts";
import type { Food, Ingredient, Macros, Preferences } from "./types.ts";

const KEYS: (keyof Macros)[] = ["kcal", "protein_g", "fat_g", "carbs_g"];
const TOLERANCE = 0.05;
/** Only refuse when a number misses by clearly more than the tolerance (leaves room for the maths). */
const REFUSE_BEYOND = 0.07;
const ROUNDS = 6000;

/**
 * The closest any mix of `foods` gets to the target: how far the worst number
 * still is from it, as a fraction (0.2 = 20% off).
 *
 * The method is "projected gradient descent": start with half the maximum of
 * every food, look at which way each amount should move to shrink the misses,
 * take a small step that way, clamp to the limits, repeat. The problem is
 * bowl-shaped (convex), so walking downhill always ends at the best answer.
 * `kept` is what meals that can't change already add up to.
 */
export function closestMiss(foods: Food[], day: Macros, slots: number, kept: Macros = ZERO): number {
  const keys = KEYS.filter((k) => day[k] > 0);
  const mealKcal = Math.max(0, day.kcal - kept.kcal) / slots;
  // a[k][j]: how much of target k the biggest sensible day's amount of food j gives
  const a = keys.map((k) =>
    foods.map((f) => {
      const max_g = portionLimits(f, mealKcal).max_g * slots;
      const per100 = k === "kcal" ? f.kcal_per_100g : f[`${k}_per_100g`];
      return ((per100 / 100) * max_g) / day[k];
    })
  );
  const stepSize = 1 / Math.max(1e-9, a.flat().reduce((sum, x) => sum + x * x, 0));
  const start = keys.map((k) => kept[k] / day[k]);
  const reach = (x: number[]) => a.map((row, k) => row.reduce((sum, c, j) => sum + c * x[j], start[k]));
  const worst = (x: number[]) => Math.max(...reach(x).map((r) => Math.abs(r - 1)));

  let x = foods.map(() => 0.5);
  let ahead = x; // a running start in the direction it is already moving ("momentum") gets there faster
  let t = 1;
  for (let round = 0; round < ROUNDS; round++) {
    // How far each number is outside the ±5% band; inside it counts as zero
    const outside = reach(ahead).map((
      r,
    ) => (r > 1 + TOLERANCE ? r - 1 - TOLERANCE : r < 1 - TOLERANCE ? r - 1 + TOLERANCE : 0));
    if (outside.every((o) => o === 0)) return worst(ahead);
    const next = ahead.map((xj, j) => {
      const slope = a.reduce((sum, row, k) => sum + row[j] * outside[k], 0);
      return Math.min(1, Math.max(0, xj - stepSize * slope));
    });
    const t2 = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    ahead = next.map((n, j) => Math.min(1, Math.max(0, n + ((t - 1) / t2) * (n - x[j]))));
    x = next;
    t = t2;
  }
  return worst(x);
}

interface Kind {
  what: string;
  examples: Food[];
}

const food = (food_name: string, kcal: number, p: number, f: number, c: number, food_groups: string[] = []): Food => ({
  food_id: 0,
  food_name,
  kcal_per_100g: kcal,
  protein_g_per_100g: p,
  fat_g_per_100g: f,
  carbs_g_per_100g: c,
  food_groups,
  each_g: null,
  packaged: false,
  ingredients_text: null,
});

/** The kinds of food that can fill a gap, with everyday examples (values from FSANZ). */
const KINDS: Kind[] = [
  {
    what: "a lean source of protein",
    examples: [
      food("chicken breast", 98, 22.5, 0.8, 0, ["meat", "poultry"]),
      food("canned tuna", 129, 26.1, 2.6, 0, ["fish"]),
      food("egg whites", 47, 11.2, 0, 0.4, ["egg"]),
      food("tofu", 130, 12.8, 8.3, 0, ["soy"]),
      food("cooked lentils", 92, 7.3, 0.5, 11.9),
    ],
  },
  {
    what: "a source of healthy fat",
    examples: [
      food("olive oil", 883, 0, 99.9, 0),
      food("avocado", 156, 1.6, 14.6, 2.2),
      food("almonds", 570, 19.7, 50.5, 5.4, ["tree_nut"]),
    ],
  },
  {
    what: "a starchy food",
    examples: [
      food("rice", 340, 7, 0.9, 74),
      food("potatoes", 58, 2, 0, 11.5),
      food("oats", 374, 12.2, 9.5, 54.5, ["gluten"]),
      food("pasta", 348, 12.7, 1.4, 68.5, ["gluten"]),
    ],
  },
];

/** "a, b or c" */
export function listWith(word: "and" | "or", items: string[]): string {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
}

export type Feasibility = { ok: true } | {
  ok: false;
  /**
   * What to add, in plain words: "a lean source of protein, such as chicken
   * breast or tofu". Null when the kept meals are the problem, not the pantry.
   */
  add: string | null;
};

/** Checks the ingredients the AI would be offered, and says what's missing when they can't work. */
export function checkFeasible(
  ingredients: Ingredient[],
  day: Macros,
  slots: number,
  prefs: Preferences,
  kept: Macros = ZERO,
): Feasibility {
  const foods = ingredients.filter((i) => !i.basic && foodKind(i.food) !== "seasoning").map((i) => i.food);
  const works = (extra: Food[]) => closestMiss([...foods, ...extra], day, slots, kept) <= REFUSE_BEYOND;
  if (works([])) return { ok: true };

  const kinds = KINDS.map((k) => ({
    ...k,
    examples: k.examples.filter((f) => !exclusionReason(f.food_name, f, prefs)),
  }))
    .filter((k) => k.examples.length > 0);
  if (kept.kcal > 0 && !works(kinds.flatMap((k) => k.examples))) return { ok: false, add: null };
  // Try one kind, then two, then everything: suggest the shortest list that works
  const pairs = kinds.flatMap((a, i) => kinds.slice(i + 1).map((b) => [a, b]));
  const fix = [...kinds.map((k) => [k]), ...pairs].find((ks) => works(ks.map((k) => k.examples[0]))) ?? kinds;
  const describe = (k: Kind) => `${k.what}, such as ${listWith("or", k.examples.slice(0, 3).map((f) => f.food_name))}`;
  return { ok: false, add: fix.map(describe).join("; and ") };
}
