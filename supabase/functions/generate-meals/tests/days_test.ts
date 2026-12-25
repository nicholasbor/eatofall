// The pass rate on the made-up days in data/days.ts. To see each day, run
// data/runDays.ts. If this fails, fix the code: never edit the days to pass.

import { assert, assertEquals } from "@std/assert";
import { foodKind, portionLimits } from "../portions.ts";
import { slotTargets } from "../slots.ts";
import { FOODS, runDays } from "./data/runDays.ts";

const runs = await runDays();

Deno.test("at least 90% of the days that can reach their target do", () => {
  const can = runs.filter((r) => r.day.reachable !== false);
  const failed = can.filter((r) => !r.result.ok).map((r) => r.day.name);
  assert(can.length >= 40);
  assert(failed.length / can.length <= 0.1, `${failed.length} of ${can.length} failed: ${failed.join("; ")}`);
});

Deno.test("no planned day is more than 5% off on calories or any macro", () => {
  for (const { day, result } of runs) {
    if (!result.ok) continue;
    for (const [key, d] of Object.entries(result.deviation)) assert(Math.abs(d) <= 0.05, `${day.name}: ${key} ${d}`);
  }
});

Deno.test("days that can't work stop before any AI call and say what to add", () => {
  for (const { day, result } of runs.filter((r) => r.day.reachable === false)) {
    assert(!result.ok, day.name);
    assertEquals([result.error, result.ai_calls], ["pantry_short", 0], day.name);
    assert(result.message.includes("Add a"), result.message);
  }
});

Deno.test("never more than 3 AI calls", () => {
  for (const { result } of runs) assert(result.ai_calls <= 3);
});

Deno.test("portions stay sensible", () => {
  for (const { day, request, result } of runs) {
    if (!result.ok) continue;
    const targets = slotTargets(request.target, request.meals_per_day, request.snacks_per_day);
    result.meals.forEach((meal, i) => {
      const size = meal.nutrition.kcal / targets[i].kcal;
      assert(size > 0.7 && size < 1.35, `${day.name}: ${meal.name} is ${size.toFixed(2)} of its share`);
      for (const { name, grams } of meal.ingredients) {
        const { max_g } = portionLimits(FOODS[name], targets[i].kcal);
        // Amounts are rounded to 5 g (1 g for small ones)
        const slack = grams > 10 ? 2.5 : 0.5;
        assert(grams <= max_g + slack, `${day.name}: ${grams} g of ${name} (${foodKind(FOODS[name])}) in ${meal.name}`);
      }
    });
  }
});

Deno.test("a day never goes below the safe minimum, even when that is the target itself", async () => {
  // The strictest case: a goal at the earliest safe date, so there is no room below the target
  const strict = await runDays((day) => day.kcal);
  const can = strict.filter((r) => r.day.reachable !== false);
  for (const { day, result } of can) {
    if (result.ok) assert(result.totals.kcal >= day.kcal, `${day.name}: ${result.totals.kcal} kcal`);
  }
  const failed = can.filter((r) => !r.result.ok).map((r) => r.day.name);
  assert(failed.length / can.length <= 0.1, `${failed.length} of ${can.length} failed: ${failed.join("; ")}`);
});
