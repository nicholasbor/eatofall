// Which meals to write again when a day misses its target, and what the new
// ones should contain. The rest of the day stays, so the new meals must make
// up exactly what is missing.

import { addMacros, ZERO } from "./nutrition.ts";
import type { Macros, SlotTarget } from "./types.ts";

/** The most a meal's protein, fat and carbs can sensibly be, as a share of its calories. */
const MAX_SHARE = { protein_g: 0.6, fat_g: 0.6, carbs_g: 0.8 };
const KCAL_PER_G = { protein_g: 4, fat_g: 9, carbs_g: 4 };
const MACROS = ["protein_g", "fat_g", "carbs_g"] as const;

/**
 * New guides for the `open` slots: what's left of the day's protein, fat and
 * carbs after the `kept` meals, shared out by meal size. Kept inside what a
 * real meal can be; the fit makes up any difference in the other meals.
 */
export function guideFor(open: SlotTarget[], day: Macros, kept: Macros[]): SlotTarget[] {
  const used = kept.reduce(addMacros, ZERO);
  const openKcal = open.reduce((sum, t) => sum + t.kcal, 0);
  return open.map((t) => {
    const guide = { ...t };
    for (const key of MACROS) {
      const wanted = (day[key] - used[key]) * (t.kcal / openKcal);
      const most = (MAX_SHARE[key] * t.kcal) / KCAL_PER_G[key];
      guide[key] = Math.min(most, Math.max(0, wanted));
    }
    return guide;
  });
}

/**
 * Picks the meals to write again: up to half the day, those furthest from
 * their share in the direction the whole day is off. For a day short of fat,
 * that's the leanest meals for their size. They come back with new guides.
 */
export function chooseRewrites(meals: { target: SlotTarget; nutrition: Macros }[], day: Macros): SlotTarget[] {
  const total = meals.map((m) => m.nutrition).reduce(addMacros, ZERO);
  const harm = (m: { target: SlotTarget; nutrition: Macros }) =>
    MACROS.reduce((sum, key) => {
      if (day[key] <= 0) return sum;
      const dayMiss = (total[key] - day[key]) / day[key];
      const mealMiss = (m.nutrition[key] - m.target[key]) / day[key];
      return sum + dayMiss * mealMiss; // positive when this meal pulls the day the wrong way
    }, 0);

  const count = Math.max(1, Math.floor(meals.length / 2));
  const worst = [...meals].sort((a, b) => harm(b) - harm(a)).slice(0, count);
  const kept = meals.filter((m) => !worst.includes(m)).map((m) => m.nutrition);
  // Back in the day's order: breakfast, lunch, dinner, snacks
  const open = meals.filter((m) => worst.includes(m)).map((m) => m.target);
  return guideFor(open, day, kept);
}
