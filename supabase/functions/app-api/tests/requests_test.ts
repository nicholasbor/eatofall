// What the app may send: the limits on each request body, and barcodes.

import { assertEquals } from "@std/assert";
import { cleanBarcode } from "../barcode.ts";
import {
  BatchBody,
  MarkBody,
  PantryBody,
  PreferencesBody,
  ProfileBody,
  SettingsBody,
  WeightBody,
} from "../requests.ts";

/** Any of the zod schemas: we only need to know if it accepts a body. */
type Schema = { safeParse: (body: unknown) => { success: boolean } };

/** Checks that `schema` accepts `good`, and refuses it with any one of `bad` changed. */
function check(schema: Schema, good: Record<string, unknown>, bad: Record<string, unknown>[]) {
  assertEquals(schema.safeParse(good).success, true, `should accept ${JSON.stringify(good)}`);
  for (const change of bad) {
    assertEquals(schema.safeParse({ ...good, ...change }).success, false, `should refuse ${JSON.stringify(change)}`);
  }
}

Deno.test("a profile needs known choices and real dates", () => {
  const profile = {
    units: "metric",
    sex: "female",
    birth_date: "1990-02-28",
    height_cm: 165,
    weight_kg: 62.5,
    activity: "light",
    goal: { type: "lose_fat", goal_weight_kg: 58, goal_date: "2027-06-01" },
    custom_macros: { protein_g: 120, fat_g: 60, carbs_g: 200 },
  };
  const good = { today: "2026-12-25", profile };
  check(ProfileBody, good, [
    { today: "25/12/2026" },
    { profile: { ...profile, sex: "other" } },
    { profile: { ...profile, birth_date: "1990-02-30" } },
    { profile: { ...profile, height_cm: "165" } },
    { profile: { ...profile, activity: "extreme" } },
    { profile: { ...profile, goal: { type: "gain_muscle" } } },
    { profile: { ...profile, custom_macros: { protein_g: -1, fat_g: 60, carbs_g: 200 } } },
    { profile: { ...profile, custom_macros: { protein_g: 120, fat_g: 60 } } },
  ]);
  // null means "use the suggested macros"
  assertEquals(ProfileBody.safeParse({ ...good, profile: { ...profile, custom_macros: null } }).success, true);
});

Deno.test("a weigh-in must be between 30 and 300 kg", () => {
  const good = { today: "2026-12-25", weight_kg: 30 };
  check(WeightBody, good, [{ weight_kg: 29.9 }, { weight_kg: 300.1 }, { weight_kg: "80" }, { today: "" }]);
  assertEquals(WeightBody.safeParse({ ...good, weight_kg: 300 }).success, true);
});

Deno.test("a batch has 1 to 12 portions, none eaten before it is cooked", () => {
  const portion = { eat_on: "2026-12-25", slot: "dinner" };
  const good = { recipe_id: 7, cooked_on: "2026-12-25", portions: [portion] };
  check(BatchBody, good, [
    { recipe_id: 0 },
    { recipe_id: 1.5 },
    { portions: [] },
    { portions: Array(13).fill(portion) },
    { portions: [{ ...portion, eat_on: "2026-12-24" }] },
    { portions: [{ ...portion, slot: "supper" }] },
  ]);
  assertEquals(BatchBody.parse(good).portions[0].position, 1);
});

Deno.test("settings can be saved one at a time, within the limits", () => {
  check(SettingsBody, { meals_per_day: 3 }, [
    { meals_per_day: 0 },
    { meals_per_day: 4 },
    { snacks_per_day: -1 },
    { snacks_per_day: 4 },
    { units: "stone" },
  ]);
});

Deno.test("preferences only take known food groups and names that aren't blank", () => {
  const good = { cuisine_like: ["Thai"], cuisine_dislike: [], exclude_food: [" mushroom "], exclude_group: ["dairy"] };
  check(PreferencesBody, good, [
    { exclude_group: ["nuts"] },
    { exclude_food: ["  "] },
    { exclude_food: ["x".repeat(101)] },
    { exclude_food: Array(51).fill("egg") },
    { cuisine_like: Array(21).fill("Thai") },
  ]);
  assertEquals(PreferencesBody.parse(good).exclude_food, ["mushroom"]);
});

Deno.test("pantry items and recipe marks", () => {
  check(PantryBody, { food_id: 5, name: "milk" }, [{ food_id: -5 }, { food_id: "5" }, { name: " " }]);
  check(MarkBody, { liked: true, saved: false }, [{ liked: 1 }, { saved: null }]);
});

Deno.test("barcodes are 8 or 13 digits, and American ones get a 0 in front", () => {
  assertEquals(cleanBarcode("93112345"), "93112345");
  assertEquals(cleanBarcode(" 9311234567890 "), "9311234567890");
  assertEquals(cleanBarcode("012345678905"), "0012345678905");
  for (const bad of ["", "1234567", "123456789", "93112345678901", "9311-2345", "abcdefgh"]) {
    assertEquals(cleanBarcode(bad), null, bad);
  }
});
