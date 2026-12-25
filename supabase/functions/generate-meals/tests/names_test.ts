import { assertEquals } from "@std/assert";
import { containsPhrase, containsTerm, nameWords, normaliseName } from "../../_shared/names.ts";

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

Deno.test("containsPhrase needs the words side by side", () => {
  assertEquals(containsPhrase("Oats with milk and banana", "oat milk"), false);
  assertEquals(containsPhrase("Oat milk porridge", "oat milk"), true);
  assertEquals(containsPhrase("Tinned tomato soup", "tinned tomatoes"), true);
  assertEquals(containsPhrase("Eggplant bake", "egg"), false);
});
