// Splits the day's target into a target for each meal and snack.

import type { Macros, Slot, SlotTarget } from "./types.ts";

/**
 * How big each slot is compared with the others. They are shares, not
 * percentages: with 3 meals and 1 snack the day splits 25/30/35/10.
 */
export const SLOT_WEIGHTS: Record<Slot, number> = {
  breakfast: 25,
  lunch: 30,
  dinner: 35,
  snack: 10,
};

/** Which meals a day has: 1 meal = dinner, 2 = lunch and dinner, 3 = all three. */
export function mealSlots(mealsPerDay: number): Slot[] {
  if (mealsPerDay <= 1) return ["dinner"];
  if (mealsPerDay === 2) return ["lunch", "dinner"];
  return ["breakfast", "lunch", "dinner"];
}

/** A target for every slot of the day. The slot targets add up to the day's target. */
export function slotTargets(day: Macros, mealsPerDay: number, snacksPerDay: number): SlotTarget[] {
  const slots: { slot: Slot; position: number }[] = [
    ...mealSlots(mealsPerDay).map((slot) => ({ slot, position: 1 })),
    // Array.from({ length: n }, fn) builds [fn(0), fn(1), ...]: one entry per snack
    ...Array.from({ length: snacksPerDay }, (_, i) => ({ slot: "snack" as Slot, position: i + 1 })),
  ];
  const totalWeight = slots.reduce((sum, s) => sum + SLOT_WEIGHTS[s.slot], 0);

  return slots.map((s) => {
    const share = SLOT_WEIGHTS[s.slot] / totalWeight;
    return {
      ...s,
      kcal: day.kcal * share,
      protein_g: day.protein_g * share,
      fat_g: day.fat_g * share,
      carbs_g: day.carbs_g * share,
    };
  });
}
