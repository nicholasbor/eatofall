// Runs the made-up days in days.ts through the real generatePlan, with a
// scripted stand-in for the AI. No network, no API key, no cost.
//
// See the pass rate and every failure with, from the generate-meals folder:
//   deno run tests/data/runDays.ts

import { defaultMacros } from "../../../_shared/logic/macros.ts";
import { generatePlan, type PlanDeps, type PlanInput, type PlanResult } from "../../plan.ts";
import { BASICS } from "../../pantry.ts";
import type { AiMeal } from "../../recipeSchema.ts";
import type { Food } from "../../types.ts";
import { DAYS, type FakeDay } from "./days.ts";
import foods from "./foods.json" with { type: "json" };

export const FOODS = foods as Record<string, Food>;

/** "lunch | Tuna rice | white rice 75, tuna 100" as the JSON the AI would send. */
export function toMeal(line: string): AiMeal {
  const [slot, name, list] = line.split("|").map((s) => s.trim());
  const ingredients = list.split(",").map((part) => {
    const [, food, grams] = part.trim().match(/^(.+) (\d+)$/)!;
    return { name: food, grams: Number(grams) };
  });
  return {
    slot: slot as AiMeal["slot"],
    name,
    cuisine: "",
    servings: 1,
    ingredients,
    steps: [`Prepare the ${ingredients.map((i) => i.name).join(", ")}.`, "Cook until done and serve."],
    prep_minutes: 20,
  };
}

export function toRequest(day: FakeDay): PlanInput {
  const [protein_g, fat_g, carbs_g] = day.macros ?? Object.values(defaultMacros(day.kcal, day.kg, day.goal));
  const any = day.pantry === "any";
  return {
    plan_date: "2026-12-25",
    target: { kcal: day.kcal, protein_g, fat_g, carbs_g },
    meals_per_day: day.meals,
    snacks_per_day: day.snacks,
    source: any ? "any" : "pantry",
    pantry: any ? Object.keys(FOODS).filter((n) => !BASICS.includes(n)) : day.pantry.split(",").map((s) => s.trim()),
    preferences: {
      cuisine_like: [],
      cuisine_dislike: [],
      exclude_food: day.exclude_food ?? [],
      exclude_group: day.exclude_group ?? [],
    },
  };
}

/** Gives each line its slot's name, numbering the snacks: "snack 1", "snack 2". */
function bySlot(lines: string[]): Map<string, AiMeal> {
  let snacks = 0;
  return new Map(lines.map(toMeal).map((m) => [m.slot === "snack" ? `snack ${++snacks}` : m.slot, m]));
}

/**
 * Stands in for the AI. The first question gets the day's `first` answer. From
 * then on, each slot it is asked for gets that slot's `again` recipe.
 */
export function scriptedAi(day: FakeDay): PlanDeps {
  const first = bySlot(day.first);
  const again = bySlot(day.again);
  let calls = 0;
  return {
    matchFoods: (names) => Promise.resolve(new Map(names.map((n) => [n, FOODS[n] ?? null]))),
    writeMeals: (_system, user) => {
      const asked = [...user.matchAll(/^- (breakfast|lunch|dinner|snack \d) \(slot/gm)].map((m) => m[1]);
      const source = calls++ === 0 ? first : again;
      const meals = asked.map((slot) => source.get(slot)).filter((m) => m !== undefined);
      return Promise.resolve({ ok: true, plan: { meals } });
    },
  };
}

export interface DayRun {
  day: FakeDay;
  request: PlanInput;
  result: PlanResult;
}

/** `min_kcal` gives each day a safe minimum, worked out from its target. */
export function runDays(min_kcal: (day: FakeDay) => number = () => 0): Promise<DayRun[]> {
  return Promise.all(DAYS.map(async (day) => {
    const request = { ...toRequest(day), min_kcal: min_kcal(day) };
    return { day, request, result: await generatePlan(request, scriptedAi(day)) };
  }));
}

if (import.meta.main) {
  const runs = await runDays();
  for (const { day, result } of runs) {
    const outcome = result.ok
      ? `ok      ${Object.values(result.deviation).map((d) => `${(d * 100).toFixed(1)}%`).join(" ")}`
      : `FAILED  ${[result.message, ...result.problems].join(" | ")}`;
    console.log(
      `${day.reachable === false ? "(can't be reached) " : ""}${day.name}: ${result.ai_calls} AI calls, ${outcome}`,
    );
  }
  const can = runs.filter((r) => r.day.reachable !== false);
  const passed = can.filter((r) => r.result.ok).length;
  console.log(
    `\nPassed ${passed} of ${can.length} days that can reach the target (${Math.round((passed / can.length) * 100)}%)`,
  );
  const calls = runs.reduce((sum, r) => sum + r.result.ai_calls, 0);
  console.log(`AI calls: ${calls} for ${runs.length} days`);
  const refused = runs.filter((r) => r.day.reachable === false && !r.result.ok).length;
  console.log(`Refused ${refused} of ${runs.length - can.length} days that can't reach it`);
}
