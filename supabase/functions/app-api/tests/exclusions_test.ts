import { assertEquals } from "@std/assert";
import { checkExclusion } from "../exclusions.ts";

const foods = (...names: string[]) => names.map((food_name) => ({ name: food_name, food_name }));

Deno.test("a food we have matches, singular or plural", () => {
  const found = foods("Mushroom, common, fresh, raw");
  assertEquals(checkExclusion("mushrooms", found), { matches: true, suggestions: [] });
  assertEquals(checkExclusion("Mushroom", found).matches, true);
});

Deno.test("a typo matches nothing and suggests the right word", () => {
  assertEquals(checkExclusion("mushrom", foods("Mushroom, common, fresh, raw")), {
    matches: false,
    suggestions: ["mushroom"],
  });
  const coconut = [
    { name: "coconut oil", food_name: "Oil, coconut" },
    { name: "coconut milk", food_name: "Coconut, milk, canned" },
  ];
  assertEquals(checkExclusion("cocnut", coconut).suggestions, ["coconut"]);
  const dragon = [{ name: "dragon fruit", food_name: "Dragon fruit, peeled, raw" }];
  assertEquals(checkExclusion("dragn fruit", dragon).suggestions, ["dragon fruit"]);
});

Deno.test("foods that only look vaguely similar aren't suggested", () => {
  assertEquals(checkExclusion("carrageenan", foods("Carrot, fresh, raw")), { matches: false, suggestions: [] });
  assertEquals(checkExclusion("seafood", []), { matches: false, suggestions: [] });
});
