// Fills meal slots from the user's liked and saved recipes, with no AI call.

import { checkMeal } from "./checks.ts";
import type { Offer } from "./pantry.ts";
import type { DoneMeal } from "./plan.ts";
import type { AiMeal } from "./recipeSchema.ts";
import { scaleMeal } from "./scaling.ts";
import type { Preferences, SavedRecipe, SlotTarget } from "./types.ts";

/**
 * Picks a saved recipe for each slot that has one that fits: written for the
 * same kind of slot, every ingredient in the pantry now, nothing excluded, and
 * scalable to the slot's calories. `saved` is in the order to try them.
 * Each recipe goes through the same checks as one the AI has just written.
 */
export function pickReused(
  targets: SlotTarget[],
  saved: SavedRecipe[],
  offer: Offer,
  prefs: Preferences,
): DoneMeal[] {
  // The pantry name may have changed since the recipe was saved, so match on food
  const nameByFood = new Map([...offer.allowed.values()].map((i) => [i.food.food_id, i.name]));
  const unused = [...saved];
  const picked: DoneMeal[] = [];

  for (const target of targets) {
    for (const recipe of unused.filter((r) => r.slot === target.slot)) {
      const meal: AiMeal = {
        slot: target.slot,
        name: recipe.name,
        cuisine: recipe.cuisine ?? "",
        servings: recipe.servings,
        // An ingredient that's no longer available keeps its old name, and checkMeal rejects it
        ingredients: recipe.ingredients.map((i) => ({ name: nameByFood.get(i.food_id) ?? i.name, grams: i.grams })),
        steps: recipe.steps,
        prep_minutes: recipe.prep_minutes ?? 0,
      };
      const check = checkMeal(meal, offer, prefs);
      if (!check.ok) continue;
      const scaled = scaleMeal(check.items, meal.servings, target.kcal);
      if (!scaled.ok) continue;

      picked.push({ target, meal, items: scaled.items, origin_recipe_id: recipe.recipe_id });
      unused.splice(unused.indexOf(recipe), 1);
      break;
    }
  }
  return picked;
}
