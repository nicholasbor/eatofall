import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { checkFeasible } from "../feasibility.ts";
import type { Ingredient, Preferences } from "../types.ts";
import { FOODS } from "./data/runDays.ts";
import { NO_PREFS } from "./fixtures.ts";

const TARGET = { kcal: 2000, protein_g: 150, fat_g: 60, carbs_g: 215 };
const pantry = (...names: string[]): Ingredient[] => names.map((name) => ({ name, food: FOODS[name], basic: false }));
const add = (names: string[], prefs: Preferences = NO_PREFS): string => {
  const r = checkFeasible(pantry(...names), TARGET, 3, prefs);
  return r.ok ? "" : r.add ?? "";
};

Deno.test("a pantry with protein, fat and carbs can work", () => {
  assertEquals(add(["chicken breast", "white rice", "olive oil"]), "");
});

Deno.test("names the one kind of food that is missing", () => {
  assertStringIncludes(add(["white rice", "olive oil"]), "a lean source of protein, such as chicken breast");
  assertStringIncludes(add(["chicken breast", "white rice"]), "a source of healthy fat, such as olive oil");
  assertStringIncludes(add(["chicken breast", "olive oil"]), "a starchy food, such as rice");
});

Deno.test("names two kinds when one isn't enough", () => {
  const text = add(["white rice"]);
  assertStringIncludes(text, "protein");
  assertStringIncludes(text, "fat");
  assert(!text.includes("starchy"));
});

Deno.test("never suggests a food the user excludes", () => {
  const vegan = { ...NO_PREFS, exclude_group: ["meat", "fish", "egg", "gluten"] };
  const text = add(["white rice", "olive oil"], vegan);
  assertStringIncludes(text, "tofu or cooked lentils");
  assert(!/chicken|tuna|egg/.test(text), text);
  assertStringIncludes(
    add(["white rice", "olive oil"], { ...NO_PREFS, exclude_food: ["chicken"] }),
    "such as canned tuna",
  );
});

Deno.test("a spoonful of a spice doesn't count as a source of anything", () => {
  assertStringIncludes(add(["chicken breast", "white rice", "curry powder"]), "healthy fat");
});
