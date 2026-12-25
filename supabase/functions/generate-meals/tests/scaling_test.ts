import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { totalOf } from "../nutrition.ts";
import { kcalOnTarget, roundGrams, scaleMeal } from "../scaling.ts";
import { FOODS } from "./fixtures.ts";

Deno.test("roundGrams: 5 g steps for normal amounts", () => {
  assertEquals(roundGrams(FOODS["rolled oats"], 62), 60);
  assertEquals(roundGrams(FOODS["rolled oats"], 63), 65);
  assertEquals(roundGrams(FOODS["chicken breast"], 11), 10);
});

Deno.test("roundGrams: whole grams under 10 g, never zero", () => {
  assertEquals(roundGrams(FOODS["olive oil"], 7.4), 7);
  assertEquals(roundGrams(FOODS["salt"], 0.2), 1);
});

Deno.test("roundGrams: whole eggs", () => {
  assertEquals(roundGrams(FOODS["eggs"], 130), 150); // 2.6 eggs -> 3 eggs
  assertEquals(roundGrams(FOODS["eggs"], 20), 50); // at least 1 egg
});

Deno.test("scaleMeal scales a meal to its target", () => {
  // 50 g oats + 100 g banana = 280 kcal; target 350 -> factor 1.25
  const items = [{ food: FOODS["rolled oats"], grams: 50 }, { food: FOODS["banana"], grams: 100 }];
  const r = scaleMeal(items, 1, 350);
  assert(r.ok);
  assertAlmostEquals(r.factor, 1.25);
  assertEquals(r.items.map((i) => i.grams), [65, 125]); // 62.5 -> 65, 125
  assert(Math.abs(totalOf(r.items).kcal - 350) < 15);
});

Deno.test("scaleMeal uses calories per serving", () => {
  // Recipe for 2: 560 kcal in total, 280 per serving; target 280 -> factor 1
  const items = [{ food: FOODS["rolled oats"], grams: 100 }, { food: FOODS["banana"], grams: 200 }];
  const r = scaleMeal(items, 2, 280);
  assert(r.ok);
  assertAlmostEquals(r.factor, 1);
});

Deno.test("scaleMeal refuses to scale beyond 0.4x-2.5x", () => {
  const items = [{ food: FOODS["banana"], grams: 100 }]; // 90 kcal
  const big = scaleMeal(items, 1, 500);
  assertEquals(big.ok, false);
  const small = scaleMeal(items, 1, 30);
  assertEquals(small.ok, false);
  const none = scaleMeal([{ food: FOODS["water"], grams: 250 }], 1, 100);
  assertEquals(none.ok, false);
});

Deno.test("kcalOnTarget allows ±5%", () => {
  const t = { kcal: 2000, protein_g: 0, fat_g: 0, carbs_g: 0 };
  assert(kcalOnTarget({ ...t, kcal: 2100 }, t));
  assert(kcalOnTarget({ ...t, kcal: 1900 }, t));
  assert(!kcalOnTarget({ ...t, kcal: 2101 }, t));
});
