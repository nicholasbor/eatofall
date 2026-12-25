import { assertEquals } from "@std/assert";
import { type FoodKind, foodKind, portionLimits } from "../portions.ts";
import { FOODS } from "./data/runDays.ts";

Deno.test("foodKind sorts everyday foods", () => {
  const expected: Record<FoodKind, string[]> = {
    seasoning: ["salt", "black pepper", "garlic", "ground cumin", "fresh basil", "curry powder"],
    sauce: ["soy sauce", "fish sauce", "tomato paste", "green curry paste", "lemon juice"],
    fat: ["olive oil", "butter", "mayonnaise"],
    rich: ["almonds", "peanut butter", "cheddar cheese", "basil pesto", "whey protein powder"],
    sweet: ["honey", "white sugar", "dates", "cornflour"],
    creamy: ["avocado", "coconut milk", "ricotta"],
    dry: ["white rice", "dry pasta", "rolled oats", "white bread", "dried red lentils"],
    protein: ["chicken breast", "eggs", "egg whites", "salmon fillet", "firm tofu", "beef mince"],
    other: ["broccoli", "milk", "potato", "canned chickpeas", "cooked egg noodles", "tomato passata", "stock"],
  };
  for (const [kind, names] of Object.entries(expected)) {
    for (const name of names) assertEquals(foodKind(FOODS[name]), kind, name);
  }
});

Deno.test("limits: spices stay small, and bigger meals may have bigger portions", () => {
  assertEquals(portionLimits(FOODS["ground cumin"], 600).max_g, 6);
  assertEquals(portionLimits(FOODS["garlic"], 600).max_g, 15);
  assertEquals(portionLimits(FOODS["white rice"], 600).max_g, 150);
  assertEquals(portionLimits(FOODS["white rice"], 1800).max_g, 300);
});
