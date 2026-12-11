import { assertEquals } from "@std/assert";
import { containsTerm, nameWords, normaliseName } from "../names.ts";

Deno.test("normaliseName: lower case, no punctuation or accents", () => {
  assertEquals(normaliseName("  Greek Yoghurt, PLAIN!  "), "greek yoghurt plain");
  assertEquals(normaliseName("Jalapeño"), "jalapeno");
});

Deno.test("nameWords makes words singular", () => {
  assertEquals(nameWords("Eggs, berries, tomatoes, peaches, glass"), ["egg", "berry", "tomato", "peach", "glass"]);
});

Deno.test("containsTerm matches whole words in any order", () => {
  assertEquals(containsTerm("Egg, chicken, whole, raw", "eggs"), true);
  assertEquals(containsTerm("eggplant", "egg"), false);
  assertEquals(containsTerm("Peanut butter, smooth", "butter peanut"), true);
  assertEquals(containsTerm("anything", ""), false);
});
