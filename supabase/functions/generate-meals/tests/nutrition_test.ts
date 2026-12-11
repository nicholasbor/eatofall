import { assertAlmostEquals, assertEquals } from "@std/assert";
import { deviation, nutritionOf, roundMacros, totalOf } from "../nutrition.ts";
import { FOODS } from "./fixtures.ts";

Deno.test("nutritionOf scales the per-100 g values", () => {
  const n = nutritionOf(FOODS["rolled oats"], 50);
  assertAlmostEquals(n.kcal, 190);
  assertAlmostEquals(n.protein_g, 5.5);
  assertAlmostEquals(n.carbs_g, 28.5);
});

Deno.test("totalOf adds ingredients up", () => {
  const t = totalOf([
    { food: FOODS["rolled oats"], grams: 50 }, // 190 kcal
    { food: FOODS["banana"], grams: 100 }, // 90 kcal
  ]);
  assertAlmostEquals(t.kcal, 280);
  assertAlmostEquals(t.fat_g, 4.3);
});

Deno.test("roundMacros: whole kcal, grams to 1 decimal", () => {
  assertEquals(roundMacros({ kcal: 499.6, protein_g: 20.04, fat_g: 9.96, carbs_g: 0.05 }), {
    kcal: 500,
    protein_g: 20,
    fat_g: 10,
    carbs_g: 0.1,
  });
});

Deno.test("deviation is a signed fraction of the target", () => {
  const d = deviation({ kcal: 2100, protein_g: 135, fat_g: 60, carbs_g: 5 }, {
    kcal: 2000,
    protein_g: 150,
    fat_g: 60,
    carbs_g: 0,
  });
  assertAlmostEquals(d.kcal, 0.05);
  assertAlmostEquals(d.protein_g, -0.1);
  assertEquals(d.fat_g, 0);
  assertEquals(d.carbs_g, 0); // a zero target counts as on target
});
