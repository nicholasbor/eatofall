import { assert, assertEquals } from "@std/assert";
import { exclusionReason } from "../../_shared/exclusion.ts";
import { buildOffer } from "../pantry.ts";
import { fakeMatch, FOODS, NO_PREFS } from "./fixtures.ts";

Deno.test("exclusionReason: excluded food groups", () => {
  const prefs = { ...NO_PREFS, exclude_group: ["lactose"] };
  assertEquals(exclusionReason("greek yoghurt", FOODS["greek yoghurt"], prefs), "contains lactose");
  assertEquals(exclusionReason("banana", FOODS["banana"], prefs), null);
});

Deno.test("exclusionReason: excluded foods, by typed name or database name", () => {
  const prefs = { ...NO_PREFS, exclude_food: ["egg"] };
  assert(exclusionReason("eggs", FOODS["eggs"], prefs) !== null);
  // The user's own name for it has no "egg" in it, but the database knows it's an egg
  assert(exclusionReason("chook bombs", FOODS["eggs"], prefs) !== null);
  assertEquals(exclusionReason("eggplant", null, prefs), null);
});

Deno.test("exclusionReason: packaged products are checked by their ingredient list", () => {
  const bar = (ingredients_text: string | null, food_groups: string[] = []) => ({
    ...FOODS["almonds"],
    food_name: "Snack Bar (Testbrand)",
    food_groups,
    packaged: true,
    ingredients_text,
  });
  const reason = (food: ReturnType<typeof bar>, change: Partial<typeof NO_PREFS>) =>
    exclusionReason("Snack Bar (Testbrand)", food, { ...NO_PREFS, ...change });

  assertEquals(reason(bar("dates, kiwi fruit"), { exclude_food: ["kiwi"] }), 'its ingredients include "kiwi"');
  assertEquals(reason(bar("dates, oats", ["gluten"]), { exclude_group: ["gluten"] }), "contains gluten");
  assertEquals(reason(bar("dates"), { exclude_food: ["kiwi"], exclude_group: ["gluten"] }), null);
  // No ingredient list: blocked for anyone with an exclusion, fine for everyone else
  assert(reason(bar(null), { exclude_food: ["kiwi"] })?.startsWith("no ingredient list"));
  assert(reason(bar(null), { exclude_group: ["gluten"] })?.startsWith("no ingredient list"));
  assertEquals(reason(bar(null), { cuisine_dislike: ["French"] }), null);
});

Deno.test("tree_nut tag prints nicely", () => {
  const prefs = { ...NO_PREFS, exclude_group: ["tree_nut"] };
  assertEquals(exclusionReason("almonds", FOODS["almonds"], prefs), "contains tree nut");
});

Deno.test("buildOffer keeps matched items, flags unmatched and excluded ones, adds basics", async () => {
  const pantry = ["rolled oats", "Greek Yoghurt", "dragon fruit", "banana", "Rolled Oats"];
  const prefs = { ...NO_PREFS, exclude_group: ["lactose"] };
  const offer = buildOffer(pantry, await fakeMatch([...pantry, "water", "salt", "black pepper"]), prefs);

  assertEquals([...offer.allowed.keys()], ["rolled oats", "banana", "water", "salt", "black pepper"]);
  assertEquals(offer.allowed.get("water")?.basic, true);
  assertEquals(offer.flags, [
    { name: "Greek Yoghurt", reason: "excluded", detail: "contains lactose" },
    { name: "dragon fruit", reason: "no_match", detail: "Not found in the nutrition database" },
  ]);
});
