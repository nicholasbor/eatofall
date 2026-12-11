import { assertAlmostEquals, assertEquals } from "@std/assert";
import { mealSlots, slotTargets } from "../slots.ts";

const DAY = { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 };

Deno.test("mealSlots picks which meals a day has", () => {
  assertEquals(mealSlots(1), ["dinner"]);
  assertEquals(mealSlots(2), ["lunch", "dinner"]);
  assertEquals(mealSlots(3), ["breakfast", "lunch", "dinner"]);
});

Deno.test("3 meals + 1 snack split 25/30/35/10", () => {
  const t = slotTargets(DAY, 3, 1);
  assertEquals(t.map((s) => [s.slot, s.position]), [["breakfast", 1], ["lunch", 1], ["dinner", 1], ["snack", 1]]);
  assertAlmostEquals(t[0].kcal, 500);
  assertAlmostEquals(t[2].kcal, 700);
  assertAlmostEquals(t[3].protein_g, 15);
});

Deno.test("slot targets always add up to the day", () => {
  for (const [meals, snacks] of [[1, 0], [2, 3], [3, 2]]) {
    const t = slotTargets(DAY, meals, snacks);
    assertEquals(t.length, meals + snacks);
    assertAlmostEquals(t.reduce((s, x) => s + x.kcal, 0), 2000, 1e-9);
    assertAlmostEquals(t.reduce((s, x) => s + x.carbs_g, 0), 215, 1e-9);
  }
});

Deno.test("snacks are numbered", () => {
  const t = slotTargets(DAY, 2, 2);
  assertEquals(t.filter((s) => s.slot === "snack").map((s) => s.position), [1, 2]);
});
