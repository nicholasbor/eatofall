import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { fitMacros, MAX_FACTOR, MIN_FACTOR } from "../macroFit.ts";
import { totalOf } from "../nutrition.ts";
import { FOODS } from "./fixtures.ts";

type Item = { food: (typeof FOODS)[string]; grams: number; name: string };
const item = (name: string, grams: number): Item => ({ food: FOODS[name], grams, name });
const notFixed = () => false;

Deno.test("a day already on target is left (almost) alone", () => {
  // One meal: 100 g oats = 380 kcal, 11 P, 8 F, 57 C. Make that the target.
  const items = [item("rolled oats", 100)];
  const [out] = fitMacros([{ items, servings: 1, kcal: 380, fixed: notFixed }], {
    kcal: 380,
    protein_g: 11,
    fat_g: 8,
    carbs_g: 57,
  });
  assertAlmostEquals(out[0].grams, 100, 1e-6);
});

Deno.test("too much fat: the oil goes down, the protein goes up, calories hold", () => {
  const items = [item("chicken breast", 150), item("brown rice", 80), item("olive oil", 20)];
  const before = totalOf(items); // ~159 + 288 + 176 = 623 kcal, lots of fat
  // 4 × 50 + 9 × 15 + 4 × 72 = 623 kcal, the same calories with far less fat
  const target = { kcal: before.kcal, protein_g: 50, fat_g: 15, carbs_g: 72 };
  const [out] = fitMacros([{ items, servings: 1, kcal: before.kcal, fixed: notFixed }], target);
  const oil = out.find((i) => i.name === "olive oil")!;
  const chicken = out.find((i) => i.name === "chicken breast")!;
  assert(oil.grams < 20, `oil ${oil.grams}`);
  assert(chicken.grams > 150, `chicken ${chicken.grams}`);
  const after = totalOf(out);
  assert(Math.abs(after.fat_g - 15) < Math.abs(before.fat_g - 15));
  assert(Math.abs(after.kcal - before.kcal) / before.kcal < 0.1, `kcal ${after.kcal}`);
});

Deno.test("multipliers stay within 0.5x-1.5x even for an impossible target", () => {
  const items = [item("rolled oats", 100), item("banana", 100)];
  const [out] = fitMacros([{ items, servings: 1, kcal: 470, fixed: notFixed }], {
    kcal: 470,
    protein_g: 200, // impossible from oats and banana
    fat_g: 0,
    carbs_g: 0,
  });
  for (const [i, x] of out.entries()) {
    const factor = x.grams / items[i].grams;
    assert(factor >= MIN_FACTOR - 1e-9 && factor <= MAX_FACTOR + 1e-9, `${x.name} x${factor}`);
  }
});

Deno.test("fixed ingredients (salt, water) never change", () => {
  const items = [item("rolled oats", 80), item("water", 250), item("salt", 1)];
  const [out] = fitMacros(
    [{ items, servings: 1, kcal: 300, fixed: (i) => i.name === "water" || i.name === "salt" }],
    { kcal: 300, protein_g: 20, fat_g: 5, carbs_g: 40 },
  );
  assertEquals(out[1].grams, 250);
  assertEquals(out[2].grams, 1);
});

Deno.test("a meal with only fixed ingredients is returned unchanged", () => {
  const items = [item("water", 250)];
  const out = fitMacros([{ items, servings: 1, kcal: 0, fixed: () => true }], {
    kcal: 2000,
    protein_g: 150,
    fat_g: 60,
    carbs_g: 215,
  });
  assertEquals(out[0][0].grams, 250);
});
