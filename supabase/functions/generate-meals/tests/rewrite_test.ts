import { assertAlmostEquals, assertEquals } from "@std/assert";
import { chooseRewrites, guideFor } from "../rewrite.ts";
import { slotTargets } from "../slots.ts";

const DAY = { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 };
const [breakfast, lunch, dinner, snack] = slotTargets(DAY, 3, 1);

Deno.test("chooseRewrites picks the meals that pull the day the wrong way", () => {
  // The day is short of fat, mostly because lunch and dinner are very lean
  const lean = (t: typeof lunch) => ({ target: t, nutrition: { ...t, fat_g: 2, carbs_g: t.carbs_g + 30 } });
  const fine = (t: typeof lunch) => ({ target: t, nutrition: { ...t } });
  const picked = chooseRewrites([fine(breakfast), lean(lunch), lean(dinner), fine(snack)], DAY);
  assertEquals(picked.map((t) => t.slot), ["lunch", "dinner"]);
  // Together they must bring what breakfast and the snack leave open
  assertAlmostEquals(picked[0].fat_g + picked[1].fat_g, 60 - breakfast.fat_g - snack.fat_g, 0.01);
});

Deno.test("chooseRewrites never picks more than half the day, and always at least one", () => {
  const all = [breakfast, lunch, dinner].map((t) => ({ target: t, nutrition: { ...t, protein_g: 0 } }));
  assertEquals(chooseRewrites(all, DAY).length, 1);
  assertEquals(chooseRewrites(all.slice(0, 1), DAY).length, 1);
});

Deno.test("guideFor keeps a guide inside what a real meal can be", () => {
  // The rest of the day has no protein at all: a 200 kcal snack can't make up 150 g
  const [guide] = guideFor([snack], DAY, [{ kcal: 1800, protein_g: 0, fat_g: 80, carbs_g: 200 }]);
  assertAlmostEquals(guide.protein_g, (0.6 * snack.kcal) / 4, 0.01);
  assertEquals(guide.fat_g, 0);
});
